from __future__ import annotations

import json
from collections import Counter

from ..git_loader.git_project_loader import GitProjectLoader
from ..llm_client import LLMClient, make_llm_client
from ..models.enums import ProjectFileType
from ..models.project import OverleafProject
from ..models.specs import FormatSpec
from ..parser.template_spec_extractor import TemplateSpecExtractor
from .constants import (
    ENHANCEMENT_MAX_ATTEMPTS,
    ENHANCEMENT_MAX_OUTPUT_TOKENS,
    ENHANCEMENT_REQUIRED_KEYS,
    MULTI_CANDIDATE_MAX,
    MULTI_CANDIDATE_SELECT,
    PROSE_ONLY_FIELDS,
    STRUCTURAL_FIELDS,
    STYLE_FILE_CHAR_LIMIT,
)
from .enhancer_prompts import build_enhancement_prompt
from .models import SpecDraft


class LLMTemplateEnhancer:
    """
    Enhances a deterministic SpecDraft with LLM-inferred venue constraints.

    Two entry points:
      enhance_from_url(overleaf_url, style_id)
          Full pipeline — clones the template, runs deterministic extraction,
          then LLM enhancement. Use this when starting from a raw URL.

      enhance(draft, project)
          LLM-only step — use this when the project has already been loaded
          and the deterministic draft already produced.

    Fields filled by the LLM are moved from unresolvable → llm_inferred
    so a human reviewer knows they need sign-off before persisting to the DB.
    Fields the LLM cannot determine with confidence stay in unresolvable.
    """

    def __init__(self, client: LLMClient | None = None) -> None:
        self._client = client or make_llm_client()

    def enhance_from_url(self, overleaf_url: str, style_id: str = "extracted", main_file: str | None = None) -> SpecDraft:
        """
        Full pipeline entry point.

        1. GitProjectLoader — clones the Overleaf template project (include_md=True)
        2. TemplateSpecExtractor — deterministic extraction (documentclass, packages,
                                   column count, font size, paper size)
        3. enhance()        — LLM fills in the unresolvable fields

        Parameters
        ----------
        overleaf_url:
            Any accepted Overleaf template URL or raw project ID.
        style_id:
            Short identifier written into FormatSpec.style_id.
        """
        project_id = GitProjectLoader.extract_project_id(overleaf_url)
        if project_id is None:
            raise ValueError(f"Could not extract a valid Overleaf project ID from: {overleaf_url!r}")

        load_result = GitProjectLoader().load(project_id, main_file=main_file, include_md=True)
        if not load_result.success:
            if load_result.candidates:
                return self._enhance_multi_candidate(project_id, load_result.candidates, style_id)
            messages = "; ".join(i.message for i in load_result.issues)
            raise RuntimeError(f"Failed to clone template project '{project_id}': {messages}")

        project = load_result.project
        extractor_draft = TemplateSpecExtractor().extract(
            project.main_tex_file.content, style_id=style_id
        )
        draft = SpecDraft(
            spec=extractor_draft.spec,
            unresolvable=extractor_draft.unresolvable,
            detected_bib_style=extractor_draft.detected_bib_style,
        )
        return self.enhance(draft, project)

    def enhance(self, draft: SpecDraft, project: OverleafProject) -> SpecDraft:
        """
        LLM enhancement step only.

        Builds the context string from the project files, calls the LLM,
        parses the JSON response, and returns an updated SpecDraft with
        filled fields moved from unresolvable to llm_inferred.

        Parameters
        ----------
        draft:
            Deterministic SpecDraft to enhance.
        project:
            The loaded OverleafProject whose files are used as LLM context.
        """
        context = self._collect_context(project)
        response = self._call_llm(context, draft)
        return self._apply_response(draft, response)

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _collect_context(self, project: OverleafProject) -> str:
        """
        Build the LLM context string from the template project files.

        Includes (in order):
          1. main.tex — full content
          2. .sty / .cls files — capped to STYLE_FILE_CHAR_LIMIT each
          3. README.md — full content if present

        Each file is preceded by a header:
          ### FILE: <filename> ###
        so the LLM can cite which file a constraint came from in its notes.
        """


        parts: list[str] = []

        parts.append(self._file_block(project.main_tex_file.name, project.main_tex_file.content))

        for f in project.project_files:
            if f.type == ProjectFileType.STYLE:
                parts.append(self._file_block(f.name, f.content[:STYLE_FILE_CHAR_LIMIT]))
            elif f.name.lower() in {"readme.md", "readme"}:
                parts.append(self._file_block(f.name, f.content))

        return "\n\n".join(parts)

    def _enhance_multi_candidate(
        self, project_id: str, candidates: list[str], style_id: str
    ) -> SpecDraft:
        """
        Run enhancement on each candidate main file and merge results by consensus.

        If ≤ MULTI_CANDIDATE_MAX candidates, runs all.
        If > MULTI_CANDIDATE_MAX, picks the first MULTI_CANDIDATE_SELECT in list order
        (as returned by the project loader) and records the truncation in llm_notes.
        """
        truncated = len(candidates) > MULTI_CANDIDATE_MAX
        selected = candidates[:MULTI_CANDIDATE_SELECT] if truncated else candidates

        pairs = GitProjectLoader().load_all_for_candidates(project_id, selected, include_md=True)

        drafts: list[tuple[str, SpecDraft]] = []
        skipped_errors: list[str] = []
        for candidate, load_result in pairs:
            if not load_result.success:
                skipped_errors.append(f"{candidate}: load failed")
                continue
            project = load_result.project
            extractor_draft = TemplateSpecExtractor().extract(
                project.main_tex_file.content, style_id=style_id
            )
            draft = SpecDraft(
                spec=extractor_draft.spec,
                unresolvable=extractor_draft.unresolvable,
            )
            try:
                drafts.append((candidate, self.enhance(draft, project)))
            except (ValueError, RuntimeError) as exc:
                skipped_errors.append(f"{candidate}: LLM failed ({exc})")

        if not drafts:
            raise RuntimeError(f"All candidate main files failed to load for project '{project_id}'.")

        merged = self._merge_drafts(drafts, style_id)

        if skipped_errors:
            merged.llm_notes.append(
                f"Skipped {len(skipped_errors)} candidate(s): " + "; ".join(skipped_errors)
            )

        if truncated:
            skipped = candidates[MULTI_CANDIDATE_SELECT:]
            merged.llm_notes.append(
                f"WARNING: {len(candidates)} main tex candidates found — only "
                f"{MULTI_CANDIDATE_SELECT} were processed ({', '.join(selected)}). "
                f"Skipped: {', '.join(skipped)}. Review skipped files manually."
            )

        return merged

    def _merge_drafts(self, drafts: list[tuple[str, SpecDraft]], style_id: str) -> SpecDraft:
        """
        Merge multiple SpecDrafts into one by unanimous consensus per field.

        For each field across STRUCTURAL_FIELDS ∪ PROSE_ONLY_FIELDS:
          - Collect all non-None/non-empty values from all drafts
          - If all non-empty values are identical → write to merged spec, add to llm_inferred
          - If any two drafts disagree → leave as None/default, add discrepancy note, add to unresolvable
          - If all drafts returned None/empty → add to unresolvable

        llm_notes from all drafts are aggregated into the merged draft.
        """
        all_fields = STRUCTURAL_FIELDS | PROSE_ONLY_FIELDS

        merged_spec = FormatSpec(id="draft", style_id=style_id)

        llm_inferred: list[str] = []
        unresolvable: list[str] = []
        llm_notes: list[str] = []

        for field in all_fields:
            values_by_candidate: list[tuple[str, object]] = []
            for candidate, draft in drafts:
                val = getattr(draft.spec, field)
                if val is not None and val != [] and val != "":
                    values_by_candidate.append((candidate, val))

            if not values_by_candidate:
                unresolvable.append(field)
                continue

            # Normalise lists to frozensets for comparison
            _order_sensitive: set[str] = {"section_order"}

            def _key(field_name: str, v: object) -> object:
                if not isinstance(v, list):
                    return v
                return tuple(v) if field_name in _order_sensitive else frozenset(v)

            keys = [_key(field, v) for _, v in values_by_candidate]
            _, count = Counter(keys).most_common(1)[0]

            if count == len(values_by_candidate):
                # All non-None values agree
                val_to_write = values_by_candidate[0][1]
                setattr(merged_spec, field, val_to_write)
                llm_inferred.append(field)
            else:
                # Disagreement — report each candidate's value
                details = "; ".join(
                    f"{c}: {v!r}" for c, v in values_by_candidate
                )
                llm_notes.append(
                    f"MULTI-CANDIDATE DISAGREEMENT in {field}: {details} — needs human review"
                )
                unresolvable.append(field)

        for candidate, draft in drafts:
            for note in draft.llm_notes:
                llm_notes.append(f"[{candidate}] {note}")

        return SpecDraft(
            spec=merged_spec,
            llm_inferred=llm_inferred,
            unresolvable=unresolvable,
            llm_notes=llm_notes,
        )

    @staticmethod
    def _file_block(name: str, content: str) -> str:
        return f"### FILE: {name} ###\n{content}"

    def _call_llm(self, context: str, draft: SpecDraft) -> dict:
        """
        Call the LLM with the enhancement prompt and parse the JSON response.

        Attempts up to 3 times. Returns the first valid JSON dict that contains
        all required keys. Raises ValueError if all attempts fail.
        """
        prompt = build_enhancement_prompt(context, draft)
        max_tokens = min(ENHANCEMENT_MAX_OUTPUT_TOKENS, self._client.max_output_tokens)
        last_error: Exception | None = None

        for _ in range(ENHANCEMENT_MAX_ATTEMPTS):
            try:
                raw = self._client.complete(prompt, max_tokens=max_tokens)
            except Exception as exc:
                last_error = exc
                continue

            if not raw or not raw.strip():
                last_error = ValueError("LLM returned empty response")
                continue

            try:
                cleaned = raw.strip()
                if cleaned.startswith("```"):
                    cleaned = cleaned.split("```", 2)[1]
                    if cleaned.startswith("json"):
                        cleaned = cleaned[4:]
                    cleaned = cleaned.strip()
                if not cleaned:
                    raise ValueError("LLM response was empty after stripping markdown fences")
                parsed = json.loads(cleaned)
                if not isinstance(parsed, dict):
                    raise ValueError(f"Response must be a JSON object, got {type(parsed).__name__}")
                if not ENHANCEMENT_REQUIRED_KEYS.issubset(parsed.keys()):
                    missing = ENHANCEMENT_REQUIRED_KEYS - parsed.keys()
                    raise ValueError(f"Response missing keys: {missing}")
                return parsed
            except (json.JSONDecodeError, ValueError) as exc:
                last_error = exc

        raise ValueError(f"LLM returned invalid JSON after {ENHANCEMENT_MAX_ATTEMPTS} attempts: {last_error}")

    def _apply_response(self, draft: SpecDraft, response: dict) -> SpecDraft:
        """
        Merge the LLM JSON response into the draft.

        Structural fields (already filled by deterministic extractor):
          - If LLM agrees → append a confirmation note, no change to spec
          - If LLM disagrees → append a discrepancy note for human review, no change to spec
          - If LLM returns null → skip silently

        Prose-only fields (LLM is primary source):
          - If non-null → write to draft.spec, move from unresolvable → llm_inferred
          - If null → leave in unresolvable unchanged

        Appends response["notes"] to draft.llm_notes.
        """
        for field in STRUCTURAL_FIELDS:
            llm_val = response.get(field)
            if llm_val is None:
                continue
            det_val = getattr(draft.spec, field)
            if det_val is None:
                # Deterministic extractor couldn't find it — trust the LLM
                setattr(draft.spec, field, llm_val)
                draft.llm_inferred.append(field)
                draft.llm_notes.append(f"LLM inferred {field} from class defaults: {llm_val!r}")
            elif self._values_agree(field, det_val, llm_val):
                draft.llm_notes.append(f"LLM confirmed {field}: {llm_val!r}")
            else:
                draft.llm_notes.append(
                    f"DISCREPANCY in {field}: "
                    f"deterministic={det_val!r}, LLM={llm_val!r} — needs human review"
                )

        for field in PROSE_ONLY_FIELDS:
            llm_val = response.get(field)
            if llm_val is None:
                continue
            setattr(draft.spec, field, llm_val)
            if field in draft.unresolvable:
                draft.unresolvable.remove(field)
            draft.llm_inferred.append(field)

        draft.llm_notes.extend(response.get("notes", []))
        return draft

    _ORDER_SENSITIVE_FIELDS: frozenset[str] = frozenset({"section_order"})

    @staticmethod
    def _values_agree(field: str, deterministic: object, llm: object) -> bool:
        if isinstance(deterministic, list) and isinstance(llm, list):
            if field in LLMTemplateEnhancer._ORDER_SENSITIVE_FIELDS:
                return deterministic == llm
            return set(deterministic) == set(llm)
        return deterministic == llm
