from __future__ import annotations

CLASS_IMPLIED_LAYOUT_DEFAULTS: dict[str, dict[str, int | str]] = {
    "IEEEtran": {
        "font_size_pt": 10,
        "column_count": 2,
        "paper_size": "letterpaper",
    },
    "llncs": {
        "font_size_pt": 10,
        "column_count": 1,
        "paper_size": "a4paper",
    },
    "aaai24": {
        "font_size_pt": 10,
        "column_count": 2,
        "paper_size": "letterpaper",
    },
    "acmart": {
        "font_size_pt": 10,
        "paper_size": "letterpaper",
    },
}
