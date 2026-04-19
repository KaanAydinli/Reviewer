from dataclasses import dataclass



###TODO discuss whether to implement or not if so create another rule set not sure abt this
@dataclass(slots=True)
class Citation:
    key: str | None = None
    raw_text: str | None = None
    location: str | None = None