from __future__ import annotations

import os
import shutil
import subprocess

from ..models.enums import Severity
from ..models.issues import Issue
from .constants import GIT_CLONE_TIMEOUT_SECONDS

from ..models.project import ProjectLoadResult
from ..parser.project_loader import OverleafProjectLoader


class GitProjectLoader:
    """
    Clones an Overleaf project via Git using a shared bot account and hands
    the local clone to OverleafProjectLoader for file discovery.

    Prerequisites:
    - The bot account must have been invited as a collaborator on the project.
    - OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_TOKEN must be set in the environment.
    """

    def load(
        self,
        project_id: str,
        main_file: str | None = None,
    ) -> ProjectLoadResult:
        """
        Clone the Overleaf project identified by project_id and return a ProjectLoadResult.

        Reads bot credentials from environment, clones the project into a temporary
        directory, delegates file discovery to OverleafProjectLoader, then cleans up.
        The temporary directory is always deleted, even if parsing fails.

        Parameters
        ----------
        project_id:
            The Overleaf project ID — the hex string found in the project URL.
        main_file:
            Optional relative path to the main .tex file. Forwarded to
            OverleafProjectLoader when the main file cannot be auto-detected.
        """
        raise NotImplementedError

    def _read_credentials(self) -> tuple[str, str] | None:
        """
        Read bot credentials from environment variables.

        Returns (email, token) if both OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_TOKEN
        are set and non-empty, or None if either is missing.
        """
        email = os.getenv("OVERLEAF_BOT_EMAIL", "").strip()
        token = os.getenv("OVERLEAF_BOT_TOKEN", "").strip()
        if not email or not token:
            return None
        return email, token

    def _clone(
        self,
        project_id: str,
        creds: tuple[str, str],
        target_dir: str,
    ) -> ProjectLoadResult | None:
        """
        Run git clone for the given project into target_dir.

        Builds the authenticated URL from credentials without exposing them in
        logs or error messages. Uses --depth 1 to avoid fetching full history.

        Returns None on success, or a failed ProjectLoadResult on:
        - git not installed
        - clone timeout (60s)
        - non-zero exit code (401/403 = not invited, not found = bad project id)
        """
        email, token = creds
        authenticated_url = f"https://{email}:{token}@git.overleaf.com/{project_id}"

        try:
            result = subprocess.run(
                ["git", "clone", "--depth", "1", authenticated_url, target_dir],
                capture_output=True,
                text=True,
                timeout=GIT_CLONE_TIMEOUT_SECONDS,
            )
        except FileNotFoundError:
            return ProjectLoadResult(
                success=False,
                issues=[Issue(
                    message="git is not installed or not on PATH.",
                    severity=Severity.ERROR,
                )],
            )
        except subprocess.TimeoutExpired:
            return ProjectLoadResult(
                success=False,
                issues=[Issue(
                    message=f"git clone timed out after {GIT_CLONE_TIMEOUT_SECONDS}s for project '{project_id}'.",
                    severity=Severity.ERROR,
                )],
            )

        if result.returncode != 0:
            return self._classify_clone_error(project_id, result.stderr)

        return None

    @staticmethod
    def _classify_clone_error(project_id: str, stderr: str) -> ProjectLoadResult:
        """
        Translate a non-zero git clone exit into a user-readable error.
        Credentials are never included in the returned message.
        """
        lower = stderr.lower()

        if "401" in lower or "403" in lower or "authentication" in lower:
            message = (
                f"Access denied for project '{project_id}'. "
                "Make sure the bot account has been invited as a collaborator."
            )
        elif "repository not found" in lower or "not found" in lower:
            message = (
                f"Project '{project_id}' was not found on Overleaf. "
                "Check that the project ID is correct."
            )
        elif "could not resolve host" in lower or "unable to connect" in lower:
            message = "Could not reach Overleaf. Check your network connection."
        else:
            message = (
                f"git clone failed for project '{project_id}'. "
                "Check that the project ID is correct and the bot account has access."
            )

        return ProjectLoadResult(
            success=False,
            issues=[Issue(message=message, severity=Severity.ERROR)],
        )

    def _cleanup(self, temp_dir: str) -> None:
        """
        Delete the temporary directory created for the clone.

        All errors are swallowed silently — cleanup failure should never
        mask the actual parse result.
        """
        try:
            shutil.rmtree(temp_dir, ignore_errors=True)
        except Exception:
            pass
