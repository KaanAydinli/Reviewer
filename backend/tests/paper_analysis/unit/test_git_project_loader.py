from __future__ import annotations

import subprocess
from unittest.mock import MagicMock, patch

import pytest

from backend.app.paper_analysis.git_loader.git_project_loader import GitProjectLoader
from backend.app.paper_analysis.models.enums import Severity
from backend.app.paper_analysis.models.issues import Issue
from backend.app.paper_analysis.models.project import OverleafProject, ProjectFile, ProjectLoadResult
from backend.app.paper_analysis.models.enums import ProjectFileType


# ------------------------------------------------------------------ helpers

def make_success_result() -> ProjectLoadResult:
    main = ProjectFile(name="main.tex", path="main.tex", content="\\documentclass{article}", type=ProjectFileType.MAIN_TEX)
    return ProjectLoadResult(
        success=True,
        project=OverleafProject(main_tex_file=main),
    )


def make_failed_result(message: str) -> ProjectLoadResult:
    return ProjectLoadResult(
        success=False,
        issues=[Issue(message=message, severity=Severity.ERROR)],
    )


BOT_ENV = {
    "OVERLEAF_BOT_EMAIL": "bot@example.com",
    "OVERLEAF_BOT_GIT_TOKEN": "secret-token",
}

# ================================================================== credentials

def test_missing_email_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OVERLEAF_BOT_EMAIL", raising=False)
    monkeypatch.delenv("OVERLEAF_BOT_GIT_TOKEN", raising=False)

    result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert any("OVERLEAF_BOT_EMAIL" in i.message for i in result.issues)


def test_missing_token_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OVERLEAF_BOT_EMAIL", "bot@example.com")
    monkeypatch.delenv("OVERLEAF_BOT_GIT_TOKEN", raising=False)

    result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert result.issues[0].severity == Severity.ERROR


def test_empty_token_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OVERLEAF_BOT_EMAIL", "bot@example.com")
    monkeypatch.setenv("OVERLEAF_BOT_GIT_TOKEN", "   ")

    result = GitProjectLoader().load("abc123")

    assert result.success is False


# ================================================================== git not installed

def test_git_not_installed_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    with patch("subprocess.run", side_effect=FileNotFoundError):
        result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert any("git is not installed" in i.message for i in result.issues)


# ================================================================== clone timeout

def test_clone_timeout_returns_error(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    with patch("subprocess.run", side_effect=subprocess.TimeoutExpired(cmd="git", timeout=60)):
        result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert any("timed out" in i.message for i in result.issues)


# ================================================================== clone error classification

@pytest.mark.parametrize(
    ("stderr", "expected_fragment"),
    [
        ("error: 401 unauthorized", "invited as a collaborator"),
        ("error: 403 forbidden", "invited as a collaborator"),
        ("authentication failed", "invited as a collaborator"),
        ("repository not found", "project ID is correct"),
        ("ERROR: repository 'x' not found", "project ID is correct"),
        ("could not resolve host: git.overleaf.com", "network connection"),
        ("something completely unexpected", "bot account has access"),
    ],
)
def test_clone_error_classification(
    monkeypatch: pytest.MonkeyPatch,
    stderr: str,
    expected_fragment: str,
) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    failed_run = MagicMock()
    failed_run.returncode = 1
    failed_run.stderr = stderr

    with patch("subprocess.run", return_value=failed_run):
        result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert any(expected_fragment in i.message for i in result.issues)
    assert result.issues[0].severity == Severity.ERROR


def test_clone_error_does_not_contain_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    failed_run = MagicMock()
    failed_run.returncode = 1
    failed_run.stderr = "401 unauthorized"

    with patch("subprocess.run", return_value=failed_run):
        result = GitProjectLoader().load("abc123")

    for issue in result.issues:
        assert "secret-token" not in issue.message
        assert "bot@example.com" not in issue.message


# ================================================================== successful clone

def test_successful_clone_delegates_to_project_loader(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    success_run = MagicMock()
    success_run.returncode = 0

    with patch("subprocess.run", return_value=success_run), \
         patch("backend.app.paper_analysis.git_loader.git_project_loader.OverleafProjectLoader.load",
               return_value=make_success_result()) as mock_loader:
        result = GitProjectLoader().load("abc123")

    assert result.success is True
    mock_loader.assert_called_once()


def test_main_file_forwarded_to_project_loader(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    success_run = MagicMock()
    success_run.returncode = 0

    with patch("subprocess.run", return_value=success_run), \
         patch("backend.app.paper_analysis.git_loader.git_project_loader.OverleafProjectLoader.load",
               return_value=make_success_result()) as mock_loader:
        GitProjectLoader().load("abc123", main_file="src/main.tex")

    _, kwargs = mock_loader.call_args
    assert kwargs.get("main_file") == "src/main.tex"


def test_loader_failure_is_propagated(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    success_run = MagicMock()
    success_run.returncode = 0

    with patch("subprocess.run", return_value=success_run), \
         patch("backend.app.paper_analysis.git_loader.git_project_loader.OverleafProjectLoader.load",
               return_value=make_failed_result("No main tex file found.")):
        result = GitProjectLoader().load("abc123")

    assert result.success is False
    assert any("No main tex file found" in i.message for i in result.issues)


# ================================================================== extract_project_id

@pytest.mark.parametrize("raw", [
    "000000000000000000000001",
    "https://git.overleaf.com/000000000000000000000001",
    "https://git@git.overleaf.com/000000000000000000000001",
    "git clone https://git@git.overleaf.com/000000000000000000000001",
    "  git clone https://git@git.overleaf.com/000000000000000000000001  ",
])
def test_extract_project_id_valid(raw: str) -> None:
    assert GitProjectLoader.extract_project_id(raw) == "000000000000000000000001"


@pytest.mark.parametrize("raw", [
    "",
    "not-a-url",
    "https://github.com/user/repo",
    "git clone https://github.com/user/repo.git",
    "0000000000000000000",  # too short
])
def test_extract_project_id_invalid(raw: str) -> None:
    assert GitProjectLoader.extract_project_id(raw) is None


# ================================================================== cleanup

def test_cleanup_runs_on_success(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    success_run = MagicMock()
    success_run.returncode = 0

    with patch("subprocess.run", return_value=success_run), \
         patch("backend.app.paper_analysis.git_loader.git_project_loader.OverleafProjectLoader.load",
               return_value=make_success_result()), \
         patch("shutil.rmtree") as mock_rmtree:
        GitProjectLoader().load("abc123")

    mock_rmtree.assert_called_once()


def test_cleanup_runs_on_clone_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    for k, v in BOT_ENV.items():
        monkeypatch.setenv(k, v)

    with patch("subprocess.run", side_effect=FileNotFoundError), \
         patch("shutil.rmtree") as mock_rmtree:
        GitProjectLoader().load("abc123")

    mock_rmtree.assert_called_once()
