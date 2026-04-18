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

    Targeted fields:
      - \\author / \\IEEEauthorblockN / \\IEEEauthorblockA blocks
      - \\affiliation / \\institution / \\department / \\city / \\country
      - \\email
      - \\thanks containing author/institution info
      - Any named acknowledgement of specific individuals or institutions

    Replacement rules:
      - Replace each \\author{...} block with \\author{Anonymous}
      - Remove \\affiliation, \\email, \\thanks blocks entirely
      - Keep \\title, all sections, equations, figures, tables, and bibliography
    """
    parts: list[str] = []

    parts.append(
        "You are a LaTeX anonymization expert. Anonymize the paper below by removing "
        "all author-identifying information.\n\n"
        "Rules:\n"
        "- Replace every \\author{...} block (including ACM/IEEE author block variants) "
        "with a single \\author{Anonymous}\n"
        "- Remove ALL \\affiliation{...}, \\email{...}, \\thanks{...}, "
        "\\IEEEauthorblockA{...}, \\IEEEauthorblockN{...} blocks entirely\n"
        "- Remove \\institution, \\department, \\city, \\country commands\n"
        "- Remove any named acknowledgements of specific people or institutions "
        "from the \\begin{acks}...\\end{acks} or acknowledgements section\n"
        "- Preserve EVERYTHING else exactly: documentclass, packages, title, abstract, "
        "keywords, all sections, equations, figures, tables, and bibliography\n"
        "- Do NOT paraphrase, add, or remove any content outside of author info\n"
        "- The output must compile cleanly with Overleaf\n\n"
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
