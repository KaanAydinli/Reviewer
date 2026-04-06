from ..models.enums import CommandType
from ..models.latex_object import LatexCommand, LatexEnvironment, LatexObject, LatexText
from .latex_commands import COMMAND_TYPE_MAP


class LatexParser:
    """
    Converts raw LaTeX source text into a nested LatexObject tree.
    Knows nothing about files or projects — takes a plain string, returns nodes.
    File resolution (\\input / \\include) is handled by the caller (PaperParser).

    Parsing strategy: recursive descent over a character-position cursor (pos).
    pos is an integer index into the content string — it advances as characters
    are consumed, regardless of line boundaries.
    """

    def parse(self, content: str) -> list[LatexObject]:
        """
        Entry point. Parses the full content string into a tree.
        Delegates to _parse_block at the top level (stop_env=None).
        """
        nodes, _ = self._parse_block(content, pos=0, stop_env=None)
        return nodes

    # ------------------------------------------------------------------
    # Core recursive parser
    # ------------------------------------------------------------------

    def _parse_block(
        self, content: str, pos: int, stop_env: str | None
    ) -> tuple[list[LatexObject], int]:
        """
        Reads from pos, collecting LatexObject nodes, until:
        - end of content            (when stop_env is None — top-level call)
        - \\end{stop_env} is found  (recursive call for environments)

        When it encounters \\begin{foo}, calls itself recursively with
        stop_env="foo" to collect that environment's children.

        Returns (nodes, new_pos).
        """
        nodes: list[LatexObject] = []

        while pos < len(content):
            ch = content[pos]

            if ch == "%":
                pos = self._skip_comment(content, pos)

            elif ch == "\\":
                start_line = self._current_line(content, pos)
                pos += 1  # skip '\'
                name, pos = self._read_command_name(content, pos)

                if name == "begin":
                    # skip whitespace before '{'
                    while pos < len(content) and content[pos] in " \t\n\r":
                        pos += 1
                    pos += 1  # skip '{'
                    env_name, pos = self._read_env_name(content, pos)

                    children, pos = self._parse_block(content, pos, stop_env=env_name)

                    nodes.append(LatexEnvironment(
                        start_line=start_line,
                        end_line=self._current_line(content, pos),
                        raw_text=f"\\begin{{{env_name}}}",
                        name=env_name,
                        children=children,
                    ))

                elif name == "end":
                    # skip whitespace before '{'
                    while pos < len(content) and content[pos] in " \t\n\r":
                        pos += 1
                    pos += 1  # skip '{'
                    env_name, pos = self._read_env_name(content, pos)

                    # return to the caller that opened this environment
                    return nodes, pos

                else:
                    # regular command — step back so _parse_command sees '\'
                    pos -= (len(name) + 1)
                    command, pos = self._parse_command(content, pos)
                    nodes.append(command)

            else:
                text, pos = self._parse_text(content, pos)
                if text.content:  # skip whitespace-only text nodes
                    nodes.append(text)

        return nodes, pos

    # ------------------------------------------------------------------
    # Single-construct parsers (advance pos, return object + new pos)
    # ------------------------------------------------------------------

    def _parse_command(
        self, content: str, pos: int
    ) -> tuple[LatexCommand, int]:
        """
        Called when content[pos] == '\\' and the name is NOT 'begin'/'end'.
        Reads the command name, then calls _extract_args to consume arguments.
        Looks up CommandType via _classify_command.
        Returns (LatexCommand, new_pos).
        """
        start_line = self._current_line(content, pos)
        pos += 1  # skip '\'

        name, pos = self._read_command_name(content, pos)
        optional_args, required_args, pos = self._extract_args(content, pos)

        end_line = self._current_line(content, pos)
        raw_text = f"\\{name}"

        return LatexCommand(
            start_line=start_line,
            end_line=end_line,
            raw_text=raw_text,
            name=name,
            type=self._classify_command(name),
            optional_args=optional_args,
            args=required_args,
        ), pos

    def _parse_text(
        self, content: str, pos: int
    ) -> tuple[LatexText, int]:
        """
        Called when content[pos] is not '\\' and not '%'.
        Reads plain text until the next '\\' or '%' or end of content.
        Returns (LatexText, new_pos).
        """
        start_line = self._current_line(content, pos)
        start = pos

        while pos < len(content) and content[pos] not in ("\\", "%"):
            pos += 1

        raw = content[start:pos]
        return LatexText(
            start_line=start_line,
            end_line=self._current_line(content, pos),
            raw_text=raw,
            content=raw.strip(),
        ), pos

    # ------------------------------------------------------------------
    # Argument extraction
    # ------------------------------------------------------------------

    def _extract_args(
        self, content: str, pos: int
    ) -> tuple[list[str], list[str], int]:
        """
        Called immediately after reading a command name.
        Consumes optional [...] and required {...} arguments, tracking brace/bracket
        depth so multi-line arguments are handled correctly.

        Two edge cases handled explicitly:
        - Escaped braces (\\{ \\}): included verbatim in the value, never counted
          for depth — without this, \\} would close the outer arg early.
        - % comments inside args: skipped to end of line and excluded from the
          value — without this, comment text would leak into extracted field values.

        Whitespace (including newlines) between a command and its arguments is
        skipped — this matches LaTeX's own behaviour.
        Returns (optional_args, required_args, new_pos).
        """
        optional_args: list[str] = []
        required_args: list[str] = []

        while pos < len(content):
            # skip whitespace between arguments
            while pos < len(content) and content[pos] in " \t\n\r":
                pos += 1

            if pos >= len(content):
                break

            if content[pos] == "[":
                pos += 1  # skip opening '['
                depth = 1
                chars: list[str] = []
                while pos < len(content) and depth > 0:
                    ch = content[pos]
                    if ch == "\\":
                        # escaped char — copy both, never count for depth
                        chars.append(ch)
                        pos += 1
                        if pos < len(content):
                            chars.append(content[pos])
                            pos += 1
                    elif ch == "%":
                        # comment — skip to end of line, exclude from value
                        while pos < len(content) and content[pos] != "\n":
                            pos += 1
                    elif ch == "[":
                        depth += 1
                        chars.append(ch)
                        pos += 1
                    elif ch == "]":
                        depth -= 1
                        if depth > 0:
                            chars.append(ch)
                        pos += 1
                    else:
                        chars.append(ch)
                        pos += 1
                optional_args.append("".join(chars))

            elif content[pos] == "{":
                pos += 1  # skip opening '{'
                depth = 1
                chars = []
                while pos < len(content) and depth > 0:
                    ch = content[pos]
                    if ch == "\\":
                        # escaped char — copy both, never count for depth
                        chars.append(ch)
                        pos += 1
                        if pos < len(content):
                            chars.append(content[pos])
                            pos += 1
                    elif ch == "%":
                        # comment — skip to end of line, exclude from value
                        while pos < len(content) and content[pos] != "\n":
                            pos += 1
                    elif ch == "{":
                        depth += 1
                        chars.append(ch)
                        pos += 1
                    elif ch == "}":
                        depth -= 1
                        if depth > 0:
                            chars.append(ch)
                        pos += 1
                    else:
                        chars.append(ch)
                        pos += 1
                required_args.append("".join(chars))

            else:
                break

        return optional_args, required_args, pos

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _read_command_name(self, content: str, pos: int) -> tuple[str, int]:
        """
        Starting at pos (the character after '\\'), reads the command name.
        Letter-based names (\section, \begin) consume all consecutive letters.
        Single non-letter names (\\, \{, \%) consume exactly one character.
        Starred variants (\section*) include the trailing '*'.
        Returns (name, new_pos).
        """
        if pos >= len(content):
            return "", pos

        if not content[pos].isalpha():
            # Single non-letter command: \\, \{, \}, \%, etc.
            return content[pos], pos + 1

        start = pos
        while pos < len(content) and content[pos].isalpha():
            pos += 1
        name = content[start:pos]

        # Absorb starred variant: \section* \subsection* etc.
        if pos < len(content) and content[pos] == "*":
            name += "*"
            pos += 1

        return name, pos

    def _read_env_name(self, content: str, pos: int) -> tuple[str, int]:
        """
        Starting just after '\\begin{' or '\\end{', reads until '}'.
        Returns (env_name, new_pos).
        """
        start = pos
        while pos < len(content) and content[pos] != "}":
            pos += 1
        name = content[start:pos]
        if pos < len(content):  # skip the closing '}'
            pos += 1
        return name.strip(), pos

    def _skip_comment(self, content: str, pos: int) -> int:
        """
        Called when content[pos] == '%'.
        Advances pos to the start of the next line (skips the rest of this line).
        Returns new_pos.
        """
        while pos < len(content) and content[pos] != "\n":
            pos += 1
        if pos < len(content):  # skip the '\n' itself
            pos += 1
        return pos

    def _current_line(self, content: str, pos: int) -> int:
        """
        Returns the 1-based line number at pos by counting '\\n' characters.
        Used to populate start_line / end_line on LatexObject nodes.
        """
        return content[:pos].count("\n") + 1

    def _classify_command(self, name: str) -> CommandType:
        """
        Looks up the command name in COMMAND_TYPE_MAP.
        Returns CommandType.OTHER for anything not in the map.
        """
        return COMMAND_TYPE_MAP.get(name, CommandType.OTHER)
