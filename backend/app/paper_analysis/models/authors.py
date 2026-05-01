from abc import ABC
from dataclasses import dataclass, field


@dataclass(slots=True)
class Author(ABC):
    names: list[str] = field(default_factory=list)
    surname: str = ""

    def __post_init__(self) -> None:
        if type(self) is Author:
            raise TypeError("Author is abstract and must be subclassed")


@dataclass(slots=True)
class PaperAuthor(Author):
    affiliation: str = ""
    email: str = ""


@dataclass(slots=True)
class ReferenceAuthor(Author):
    pass
