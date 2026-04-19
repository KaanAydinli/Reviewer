from __future__ import annotations

from .models import ConversionAttempt


def build_conversion_prompt(
    combined_tex: str,
    target_template: str,
    previous_attempts: list[ConversionAttempt],
) -> str:
    """
    Full single-pass conversion prompt.

    Sections (in order):
      1. Instructions — role, output format, preservation rules
      2. Target venue template — raw .tex from DB
      3. Source paper — full combined_tex with all \\input files inlined
      4. Previous failed attempts — only present on retries; each shows the
         prior output and all errors (compilation + format + reference violations)
         so the LLM learns from its mistakes
    """
    parts: list[str] = []

    parts.append(
        "You are a LaTeX formatting expert. Convert the paper below from its current "
        "venue format to the target venue format.\n\n"
        "Rules:\n"
        "- Adapt documentclass, class options, and packages to match the target template\n"
        "- Update bibliography style and citation commands to match the target venue\n"
        "- Preserve ALL content exactly: text, equations, figures, tables, theorems\n"
        "- Preserve section structure and order\n"
        "- Preserve ALL \\cite{} citation keys exactly — never remove or drop citations\n"
        "- Do NOT add, remove, or paraphrase any content\n"
        "- The output must compile cleanly with Overleaf\n\n"
        "Output ONLY the converted .tex wrapped in a fenced code block:\n"
        "```latex\n"
        "<converted .tex here>\n"
        "```\n"
        "No explanation, no commentary outside the fence."
    )

    parts.append(
        "\n\n---\n"
        "## TARGET VENUE TEMPLATE\n\n"
        f"{target_template}"
    )

    parts.append(
        "\n\n---\n"
        "## SOURCE PAPER\n\n"
        f"{combined_tex}"
    )

    if previous_attempts:
        retry_section = "\n\n---\n## PREVIOUS FAILED ATTEMPTS\n"
        for attempt in previous_attempts:
            retry_section += (
                f"\n### Attempt {attempt.attempt_number}\n"
                f"**Your output:**\n```latex\n{attempt.output_tex}\n```\n\n"
                f"**Errors:**\n{attempt.error}\n"
            )
        retry_section += (
            "\nStudy these errors carefully and fix ALL of them in your next output."
        )
        parts.append(retry_section)

    return "".join(parts)


def build_chunk_prompt(
    section_title: str,
    section_body: str,
    skeleton: str,
    target_template: str,
    previous_attempts: list[ConversionAttempt],
) -> str:
    """
    Prompt for converting a single section in chunked mode.

    The skeleton gives the LLM lightweight context (title + first sentence of
    every other section) so it can maintain cross-references and consistent
    formatting without receiving the full document.
    """
    parts: list[str] = []

    parts.append(
        "You are a LaTeX formatting expert. Convert the section below from its current "
        "venue format to the target venue format.\n\n"
        "Rules:\n"
        "- Adapt any venue-specific commands, environments, or macros to the target\n"
        "- Preserve ALL content exactly: text, equations, figures, tables\n"
        "- Do NOT add, remove, or paraphrase any content\n"
        "- Output ONLY the converted section body (no \\begin{document} wrapper)\n\n"
        "Output ONLY the converted section wrapped in a fenced code block:\n"
        "```latex\n"
        "<converted section here>\n"
        "```\n"
        "No explanation, no commentary outside the fence."
    )

    parts.append(
        "\n\n---\n"
        "## TARGET VENUE TEMPLATE\n\n"
        f"{target_template}"
    )

    parts.append(
        "\n\n---\n"
        "## DOCUMENT SKELETON (other sections — for context only)\n\n"
        f"{skeleton}"
    )

    parts.append(
        "\n\n---\n"
        f"## SECTION TO CONVERT: {section_title}\n\n"
        f"{section_body}"
    )

    if previous_attempts:
        retry_section = "\n\n---\n## PREVIOUS FAILED ATTEMPTS\n"
        for attempt in previous_attempts:
            retry_section += (
                f"\n### Attempt {attempt.attempt_number}\n"
                f"**Your output:**\n```latex\n{attempt.output_tex}\n```\n\n"
                f"**Errors:**\n{attempt.error}\n"
            )
        retry_section += (
            "\nStudy these errors carefully and fix ALL of them in your next output."
        )
        parts.append(retry_section)

    return "".join(parts)


def build_anonymization_prompt(
    combined_tex: str,
    previous_attempts: list[ConversionAttempt],
) -> str:
    """
    Anonymization prompt: instructs the LLM to strip all author-identifying
    information while preserving every other part of the document verbatim.

    Targeted fields (structural):
      - \\author / \\IEEEauthorblockN / \\IEEEauthorblockA blocks — each author
        replaced with 'Anonymous' (count preserved, no numbering, identical labels)
      - \\affiliation / \\institution / \\department / \\city / \\country / \\orcid
      - \\email, \\thanks

    Targeted fields (non-standard — when \\author is absent):
      - Plain text or \\begin{center}...\\end{center} blocks near the title
        containing person names or institution names → replaced with Anonymous
      - \\begin{tabular} author/affiliation layouts near \\maketitle

    Targeted fields (implied — for papers that don't use standard blocks):
      - Named people/institutions in acknowledgements → replaced with [anonymized]
      - Running headers (\\markboth, \\rhead) containing author names
      - Preamble \\def / \\newcommand macros whose value is a person/institution name
      - Self-referencing phrases ("our previous work") → "prior work" (\\cite key preserved)
      - Author names in footnotes

    Never touched:
      - \\cite{} keys, title, abstract, keywords, sections, bibliography
    """
    parts: list[str] = []

    parts.append(
        "You are a LaTeX anonymization expert. Anonymize the paper below by removing "
        "ALL author-identifying information — both structural and implied.\n\n"
        "STRUCTURAL author fields to handle:\n"
        "- Preserve the number of authors exactly — do NOT collapse multiple authors into one\n"
        "- All author positions use the identical label 'Anonymous' — do NOT number them "
        "(not 'Anonymous 1', 'Anonymous 2') as ordering hints could reveal identity\n"
        "- For standard \\author{Name}: replace each name with 'Anonymous', "
        "keep \\and separators between authors\n"
        "- For IEEE blocks (\\IEEEauthorblockN / \\IEEEauthorblockA): replace each "
        "\\IEEEauthorblockN{Name} with \\IEEEauthorblockN{Anonymous} and replace "
        "the entire \\IEEEauthorblockA{...} content with "
        "\\IEEEauthorblockA{Anonymous Institution}\n"
        "- For ACM blocks (separate \\author / \\affiliation / \\email per author): "
        "replace each \\author{Name} with \\author{Anonymous}, "
        "replace \\institution with Anonymous Institution, "
        "remove \\department, \\city, \\country, \\email, \\orcid\n"
        "- Remove ALL standalone \\affiliation{...}, \\email{...}, \\thanks{...} blocks\n"
        "- Remove \\institution, \\department, \\city, \\country, \\orcid commands\n\n"
        "WHEN STANDARD AUTHOR COMMANDS ARE ABSENT:\n"
        "- Some papers embed author info as plain text or in custom environments "
        "(e.g. \\begin{center}John Doe \\\\ MIT\\end{center} near the title). "
        "Replace any such block that clearly contains a person's name or institution "
        "with \\begin{center}Anonymous\\end{center} (or equivalent)\n"
        "- If author names appear in a \\begin{tabular} or similar layout near \\maketitle, "
        "replace name/affiliation cells with 'Anonymous'\n\n"
        "IMPLIED author information to anonymize:\n"
        "- Acknowledgements: replace any named people or institutions with '[anonymized]' "
        "(e.g. 'We thank John Doe' → 'We thank [anonymized]', "
        "'supported by MIT' → 'supported by [anonymized]'). "
        "If the sentence also contains a \\cite{} command, keep the sentence and the "
        "\\cite{} — only replace the identifying name\n"
        "- Running headers (\\markboth, \\rhead, etc.) that contain author names or affiliations\n"
        "- Any \\def, \\newcommand, or \\renewcommand in the preamble whose value contains "
        "a real person's name or institution name\n"
        "- Self-citations or self-references in the text that reveal authorship "
        "(e.g. 'our previous work~\\cite{x}'): "
        "replace only the label — 'prior work~\\cite{x}'. "
        "NEVER remove the \\cite{} key itself\n"
        "- Author names or institutions mentioned in footnotes\n\n"
        "NEVER touch:\n"
        "- \\cite{} commands anywhere in the document — every citation key must be preserved exactly "
        "even when the surrounding text is anonymized\n"
        "- Paper title, abstract, keywords\n"
        "- All section content, equations, figures, tables, bibliography entries\n"
        "- Documentclass, packages, and all formatting commands\n\n"
        "Output ONLY the anonymized .tex wrapped in a fenced code block:\n"
        "```latex\n"
        "<anonymized .tex here>\n"
        "```\n"
        "No explanation, no commentary outside the fence."
    )

    parts.append(
        "\n\n---\n"
        "## SOURCE PAPER\n\n"
        f"{combined_tex}"
    )

    if previous_attempts:
        retry_section = "\n\n---\n## PREVIOUS FAILED ATTEMPTS\n"
        for attempt in previous_attempts:
            retry_section += (
                f"\n### Attempt {attempt.attempt_number}\n"
                f"**Your output:**\n```latex\n{attempt.output_tex}\n```\n\n"
                f"**Errors:**\n{attempt.error}\n"
            )
        retry_section += (
            "\nStudy these errors carefully and fix ALL of them in your next output."
        )
        parts.append(retry_section)

    return "".join(parts)


def build_preamble_prompt(
    preamble: str,
    target_template: str,
) -> str:
    """
    Focused prompt for converting only the preamble in chunked mode.

    The full target template is provided so the LLM can see exactly which
    documentclass, packages, and options the target venue requires.
    """
    parts: list[str] = []

    parts.append(
        "You are a LaTeX formatting expert. Convert the preamble below to match "
        "the target venue format.\n\n"
        "Rules:\n"
        "- Replace documentclass and class options with the target venue's\n"
        "- Replace or remove packages that conflict with the target venue\n"
        "- Add packages required by the target venue\n"
        "- Preserve author-defined macros, custom commands, and non-venue packages\n"
        "- Do NOT include \\begin{document} or any body content\n\n"
        "Output ONLY the converted preamble wrapped in a fenced code block:\n"
        "```latex\n"
        "<converted preamble here>\n"
        "```\n"
        "No explanation, no commentary outside the fence."
    )

    parts.append(
        "\n\n---\n"
        "## TARGET VENUE TEMPLATE\n\n"
        f"{target_template}"
    )

    parts.append(
        "\n\n---\n"
        "## SOURCE PREAMBLE\n\n"
        f"{preamble}"
    )

    return "".join(parts)
