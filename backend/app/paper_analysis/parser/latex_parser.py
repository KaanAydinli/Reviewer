from ..models.enums import CommandType
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject, LatexText
from .latex_commands import COMMAND_TYPE_MAP


class LatexParser:
    """
    Converts raw LaTeX source text into a nested LatexObject tree.
    Knows nothing about files or projects — takes a plain string, returns nodes.
    File resolution (\input / \include) is handled by the caller (PaperParser).
    """

    def parse(self, content: str) -> list[LatexObject]:
        """
        Entry point. Parses the full content string into a tree.
        Uses a stack to handle nested \begin{...} / \end{...} environments.
        """
        ...

    # ------------------------------------------------------------------
    # Line-level parsing
    # ------------------------------------------------------------------

    def _parse_line(self, line: str, line_number: int) -> LatexObject | None:
        """
        Parses a single raw line into a LatexObject.
        Returns LatexCommand if the line starts with a known (or unknown) command,
        LatexText if it is plain text, or None if the line is empty/whitespace-only.
        Note: \begin and \end are NOT returned here — they are handled by parse()
        directly to manage the environment stack.
        """
        ...

    def _parse_command(self, line: str, line_number: int) -> LatexCommand:
        """
        Given a line that starts with a backslash, extracts name, optional args,
        and required args, then looks up the CommandType from COMMAND_TYPE_MAP.
        Falls back to CommandType.OTHER for unknown commands.
        """
        ...

    def _extract_args(self, text: str) -> tuple[list[str], list[str]]:
        """
        Extracts optional [...] and required {...} arguments from the text
        immediately following a command name.
        Handles one level of brace nesting (e.g. \author{Name {\small Uni}}).
        Returns (optional_args, required_args).
        """
        ...

    # ------------------------------------------------------------------
    # Environment helpers
    # ------------------------------------------------------------------

    def _read_env_name(self, line: str) -> str | None:
        """
        If the line contains \begin{name} or \end{name}, returns the environment
        name. Returns None otherwise.
        Used by parse() to decide when to push/pop the environment stack.
        """
        ...

    def _classify_command(self, name: str) -> CommandType:
        """
        Looks up the command name in COMMAND_TYPE_MAP.
        Returns CommandType.OTHER for anything not in the map.
        """
        return COMMAND_TYPE_MAP.get(name, CommandType.OTHER)
