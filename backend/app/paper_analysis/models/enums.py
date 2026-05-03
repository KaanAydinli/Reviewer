from enum import Enum


class ReferenceType(str, Enum):
    JOURNAL = "JOURNAL"
    CONFERENCE = "CONFERENCE"
    BOOK = "BOOK"
    WEBSITE = "WEBSITE"
    THESIS = "THESIS"
    OTHER = "OTHER"
    UNKNOWN = "UNKNOWN"


class SectionType(str, Enum):
    ABSTRACT = "ABSTRACT"
    INTRODUCTION = "INTRODUCTION"
    REFERENCES = "REFERENCES"
    OTHER = "OTHER"


class ProjectFileType(str, Enum):
    MAIN_TEX = "MAIN_TEX"
    TEX = "TEX"
    BIB = "BIB"
    STYLE = "STYLE"
    OTHER = "OTHER"


class Severity(str, Enum):
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"


class RuleCategory(str, Enum):
    FORMAT = "FORMAT"
    REFERENCE = "REFERENCE"


class WordCountTarget(str, Enum):
    BODY = "BODY"
    BODY_PLUS_ABSTRACT = "BODY_PLUS_ABSTRACT"
    FULL_TEXT = "FULL_TEXT"


class ReferenceSource(str, Enum):
    BIB_FILE = "BIB_FILE"   # parsed from a .bib file
    BIBITEM  = "BIBITEM"    # parsed from \bibitem inside thebibliography


class CitationOrdering(str, Enum):
    NONE        = "NONE"         # skip ordering checks entirely
    NUMBERED    = "NUMBERED"     # citations in order of first appearance (IEEE, Vancouver)
    AUTHOR_YEAR = "AUTHOR_YEAR"  # reference list alphabetical by author surname (APA, ACM)


class PaperType(str, Enum):
    ACADEMIC_RESEARCH = "ACADEMIC_RESEARCH"
    SURVEY            = "SURVEY"
    CONFERENCE        = "CONFERENCE"
    WORKSHOP          = "WORKSHOP"
    THESIS            = "THESIS"


class CommandType(str, Enum):
    STRUCTURAL = "STRUCTURAL"   # \section, \subsection, \begin, \end
    METADATA = "METADATA"       # \title, \author, \maketitle, \documentclass
    CITATION = "CITATION"       # \cite, \bibliography, \printbibliography
    CROSS_REF = "CROSS_REF"     # \label, \ref, \pageref
    PACKAGE = "PACKAGE"         # \usepackage
    COMMENT = "COMMENT"         # % ...
    OTHER = "OTHER"


class PaperType(str, Enum):
    ACADEMIC_RESEARCH = "ACADEMIC_RESEARCH"
    SURVEY            = "SURVEY"
    CONFERENCE        = "CONFERENCE"
    WORKSHOP          = "WORKSHOP"
    THESIS            = "THESIS"
