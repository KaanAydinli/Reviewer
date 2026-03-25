from dataclasses import dataclass
from typing import Generic, Optional, TypeVar

T = TypeVar("T") ###Optional


@dataclass(slots=True)
class ParsedField(Generic[T]):
    value: Optional[T] 
    confidence: float
    raw_segment: Optional[str] = None