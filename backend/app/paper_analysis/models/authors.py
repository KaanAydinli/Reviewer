from dataclasses import dataclass, field


@dataclass(slots=True)
class Author:
    names: list[str] = field(default_factory=list)
    surname: str = ""


@dataclass(slots=True)
class PaperAuthor(Author):
    affiliation: str = ""
    email: str = ""


@dataclass(slots=True)
class ReferenceAuthor(Author):
    pass