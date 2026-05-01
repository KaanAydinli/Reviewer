from dataclasses import dataclass



@dataclass(slots=True)
class Citation:
    key: str | None = None
    raw_text: str | None = None
    location: int | None = None   # 1-based line number in the document
    pre_text: str | None = None   # text node immediately before the citation command
    post_text: str | None = None  # text node immediately after the citation command