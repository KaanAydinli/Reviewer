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
    UNKNOWN = "UNKNOWN"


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