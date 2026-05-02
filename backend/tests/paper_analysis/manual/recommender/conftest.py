from __future__ import annotations

import pytest


def pytest_addoption(parser):
    try:
        parser.addoption(
            "--manual",
            action="store_true",
            default=False,
            help="Run manual end-to-end tests (makes real LLM API calls).",
        )
    except ValueError:
        pass  # already registered by another conftest


def pytest_collection_modifyitems(config, items):
    if not config.getoption("--manual"):
        skip = pytest.mark.skip(reason="Pass --manual to run end-to-end LLM tests.")
        for item in items:
            if "manual" in str(item.fspath):
                item.add_marker(skip)
