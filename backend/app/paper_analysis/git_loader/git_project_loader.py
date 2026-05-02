from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from ..models.enums import Severity
from ..models.issues import Issue
from ..models.project import ProjectLoadResult
from ..parser.project_loader import OverleafProjectLoader
from .constants import BUNDLE_CLONE_TIMEOUT_SECONDS, GIT_CLONE_TIMEOUT_SECONDS

class GitProjectLoader:
    """
    Clones an Overleaf project via Git using a shared bot account and hands
    the local clone to OverleafProjectLoader for file discovery.

    Prerequisites:
    - The bot account must have been invited as a collaborator on the project.
    - OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN must be set in the environment.
    """

    def load(
        self,
        project_id: str,
        main_file: str | None = None,
        include_md: bool = False,
        persist_to: Path | None = None,
        tex_only: bool = False,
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
        tex_only:
            When True, use ``--filter=blob:none`` so large binary blobs (figures,
            PDFs) are not fetched during the clone — fast, suited for parsing.
            When False (default), perform a full clone fetching all files — required
            when building download bundles that must include figures and other assets.
        """

        creds = self._read_credentials()
        if creds is None:
            return ProjectLoadResult(
                success=False,
                issues=[Issue(
                    message=(
                        "OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN must be set "
                        "in the environment before cloning a project."
                    ),
                    severity=Severity.ERROR,
                )],
            )

        temp_dir = tempfile.mkdtemp(prefix="overleaf_")
        try:
            clone_error = self._clone(project_id, creds, temp_dir, tex_only=tex_only)
            if clone_error is not None:
                return clone_error

            if persist_to is not None:
                persist_to = Path(persist_to)
                if persist_to.exists():
                    shutil.rmtree(persist_to)
                shutil.copytree(temp_dir, persist_to)

            extra = frozenset({".md"}) if include_md else frozenset()
            return OverleafProjectLoader().load(
                temp_dir,
                main_file=main_file,
                project_name=project_id,
                extra_extensions=extra,
            )
        finally:
            self._cleanup(temp_dir)

    def _read_credentials(self) -> tuple[str, str] | None:
        """
        Read bot credentials from environment variables.

        Returns (email, token) if both OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN
        are set and non-empty, or None if either is missing.
        """
        email = os.getenv("OVERLEAF_BOT_EMAIL", "").strip()
        token = os.getenv("OVERLEAF_BOT_GIT_TOKEN", "").strip()
        if not email or not token:
            return None
        return email, token

    def _clone(
        self,
        project_id: str,
        creds: tuple[str, str],
        target_dir: str,
        tex_only: bool = False,
    ) -> ProjectLoadResult | None:
        """
        Run git clone for the given project into target_dir.

        Builds the authenticated URL from credentials without exposing them in
        logs or error messages. Uses --depth 1 to avoid fetching full history.

        Returns None on success, or a failed ProjectLoadResult on:
        - git not installed
        - clone timeout
        - non-zero exit code (401/403 = not invited, not found = bad project id)
        """
        _, token = creds
        authenticated_url = f"https://git:{token}@git.overleaf.com/{project_id}"

        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"  # fail immediately instead of blocking on a credential prompt

        clone_cmd = [
            "git",
            "-c", "credential.helper=",       # disable all credential helpers
            "-c", "http.connectTimeout=30",   # fail if TCP connect takes >30s
            "-c", "http.lowSpeedLimit=1000",  # } fail if transfer drops below
            "-c", "http.lowSpeedTime=30",     # } 1KB/s for 30 consecutive seconds
            "clone", "--depth", "1",
        ]
        if tex_only:
            # Skip fetching large binary blobs (figures, PDFs) during initial clone.
            # Git will fetch them lazily only when the file content is accessed.
            # This makes parse-only clones much faster for projects with large assets.
            clone_cmd.append("--filter=blob:none")
        clone_cmd += [authenticated_url, target_dir]

        timeout = GIT_CLONE_TIMEOUT_SECONDS if tex_only else BUNDLE_CLONE_TIMEOUT_SECONDS

        try:
            result = subprocess.run(
                clone_cmd,
                capture_output=True,
                text=True,
                timeout=timeout,
                env=env,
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
                    message=f"git clone timed out after {timeout}s for project '{project_id}'.",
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

        bot_email = os.getenv("OVERLEAF_BOT_EMAIL", "the bot account")
        if "401" in lower or "403" in lower or "authentication" in lower:
            message = (
                f"Access denied for project '{project_id}'. "
                f"Please invite {bot_email} as a collaborator on your Overleaf project, then try again."
            )
        elif "repository not found" in lower or "not found" in lower:
            message = (
                f"Project '{project_id}' was not found on Overleaf. "
                "Check that the project ID is correct."
            )
        elif "could not resolve host" in lower or "unable to connect" in lower:
            message = "Could not reach Overleaf. Check your network connection."
        else:
            bot_email = os.getenv("OVERLEAF_BOT_EMAIL", "the bot account")
            message = (
                f"git clone failed for project '{project_id}'. "
                f"Check the project ID is correct and that {bot_email} has been invited as a collaborator."
            )

        return ProjectLoadResult(
            success=False,
            issues=[Issue(message=message, severity=Severity.ERROR)],
        )

    def load_or_pull(
        self,
        project_id: str,
        cached_path: Path,
        main_file: str | None = None,
        include_md: bool = False,
    ) -> ProjectLoadResult:
        """
        Load a project using a persistent local clone.

        If cached_path is an existing git repo, run ``git pull --rebase`` to
        update it. If the pull fails (force-push, corruption, etc.) the stale
        clone is deleted and a fresh ``--depth 1`` clone is made in its place.
        If cached_path does not exist, clone fresh into it.

        The directory at cached_path is never deleted on success so the next
        call can reuse it. On a hard failure the directory is cleaned up and
        the error is returned to the caller.
        """
        creds = self._read_credentials()
        if creds is None:
            return ProjectLoadResult(
                success=False,
                issues=[Issue(
                    message=(
                        "OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN must be set "
                        "in the environment before cloning a project."
                    ),
                    severity=Severity.ERROR,
                )],
            )

        cached_path = Path(cached_path)
        is_existing_repo = (cached_path / ".git").exists()

        if is_existing_repo:
            pull_ok = self._pull(cached_path, creds, project_id)
            if not pull_ok:
                # Stale or broken — wipe and re-clone
                shutil.rmtree(cached_path, ignore_errors=True)
                is_existing_repo = False

        if not is_existing_repo:
            cached_path.mkdir(parents=True, exist_ok=True)
            clone_error = self._clone(project_id, creds, str(cached_path), tex_only=True)
            if clone_error is not None:
                shutil.rmtree(cached_path, ignore_errors=True)
                return clone_error

        extra = frozenset({".md"}) if include_md else frozenset()
        return OverleafProjectLoader().load(
            str(cached_path),
            main_file=main_file,
            project_name=project_id,
            extra_extensions=extra,
        )

    def _pull(self, path: Path, creds: tuple[str, str], project_id: str) -> bool:
        """
        Run ``git pull --rebase`` in the existing clone at path.
        Updates the remote URL with fresh credentials before pulling.
        Returns True on success, False on any failure.
        """
        _, token = creds
        authenticated_url = f"https://git:{token}@git.overleaf.com/{project_id}"
        env = os.environ.copy()
        env["GIT_TERMINAL_PROMPT"] = "0"

        # Refresh remote URL (token may have rotated)
        subprocess.run(
            ["git", "-c", "credential.helper=", "remote", "set-url", "origin", authenticated_url],
            cwd=str(path), capture_output=True, env=env,
        )

        try:
            result = subprocess.run(
                ["git", "-c", "credential.helper=", "pull", "--rebase", "--depth", "1"],
                cwd=str(path),
                capture_output=True,
                text=True,
                timeout=GIT_CLONE_TIMEOUT_SECONDS,
                env=env,
            )
            return result.returncode == 0
        except (subprocess.TimeoutExpired, FileNotFoundError):
            return False

    def load_all_for_candidates(
        self,
        project_id: str,
        candidates: list[str],
        include_md: bool = False,
    ) -> list[tuple[str, ProjectLoadResult]]:
        """
        Clone the project once and load it with each candidate path as main file.

        Returns a list of (candidate_path, ProjectLoadResult) pairs.
        All results share a single clone — the temp directory is cleaned up after
        all candidates are loaded.
        """
        creds = self._read_credentials()
        if creds is None:
            err = ProjectLoadResult(
                success=False,
                issues=[Issue(
                    message="OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_GIT_TOKEN must be set.",
                    severity=Severity.ERROR,
                )],
            )
            return [(c, err) for c in candidates]

        temp_dir = tempfile.mkdtemp(prefix="overleaf_")
        try:
            clone_error = self._clone(project_id, creds, temp_dir, tex_only=True)
            if clone_error is not None:
                return [(c, clone_error) for c in candidates]

            extra = frozenset({".md"}) if include_md else frozenset()
            return [
                (candidate, OverleafProjectLoader().load(
                    temp_dir,
                    main_file=candidate,
                    project_name=project_id,
                    extra_extensions=extra,
                ))
                for candidate in candidates
            ]
        finally:
            self._cleanup(temp_dir)

    @staticmethod
    def extract_project_id(raw: str) -> str | None:
        """
        Extract the Overleaf project ID from a URL or git clone command.

        Accepts any of:
          - 000000000000000000000001
          - https://git.overleaf.com/000000000000000000000001
          - https://git@git.overleaf.com/000000000000000000000001
          - git clone https://git@git.overleaf.com/000000000000000000000001

        Returns the project ID string, or None if the input does not contain
        a recognised Overleaf project ID.
        """
        # Strip optional "git clone " prefix and whitespace
        url = raw.strip()
        if url.startswith("git clone "):
            url = url[len("git clone "):].strip()

        # If it looks like a plain hex ID already, return it directly
        if re.fullmatch(r"[0-9a-f]{24}", url):
            return url

        # git.overleaf.com/{id}
        match = re.search(r"git\.overleaf\.com/([0-9a-f]{24})", url)
        if match:
            return match.group(1)

        # overleaf.com/project/{id}
        match = re.search(r"overleaf\.com/project/([0-9a-f]{24})", url)
        if match:
            return match.group(1)

        return None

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
