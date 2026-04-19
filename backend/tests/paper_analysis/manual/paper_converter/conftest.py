"""
conftest.py for manual paper converter tests.

Run with:
    pytest backend/tests/paper_analysis/manual/ --manual -s

The --manual flag is required to prevent these tests from running in CI.
Each test makes real LLM API calls and may take 30-120 seconds.
"""
from __future__ import annotations

import pytest


def pytest_addoption(parser):
    parser.addoption(
        "--manual",
        action="store_true",
        default=False,
        help="Run manual end-to-end tests (makes real LLM API calls).",
    )


def pytest_collection_modifyitems(config, items):
    if not config.getoption("--manual"):
        skip = pytest.mark.skip(reason="Pass --manual to run end-to-end LLM tests.")
        for item in items:
            if "manual" in str(item.fspath):
                item.add_marker(skip)
