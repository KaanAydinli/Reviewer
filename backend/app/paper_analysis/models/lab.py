from dataclasses import dataclass, field


@dataclass(slots=True)
class LabMember:
    # Primary matching key — surname is the most reliable signal across
    # all citation styles and author block formats.
    surname: str

    # First / middle names — used to disambiguate when surnames collide.
    names: list[str] = field(default_factory=list)

    # Email domain or full pattern (e.g. "@cs.university.edu") —
    # matched against \email{} or \affiliation{} content.
    email_pattern: str = ""

    # ORCID identifier — exact match, highest confidence when present.
    orcid: str = ""


@dataclass(slots=True)
class LabProfile:
    # Unique identifier — stored in the database like VenueProfile.
    id: str

    # Human-readable lab name (e.g. "NLP Lab @ University of Example").
    name: str

    # The known members to search for during author detection.
    members: list[LabMember] = field(default_factory=list)
