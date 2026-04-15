from __future__ import annotations

from ..models.project import ProjectLoadResult
from ..parser.project_loader import OverleafProjectLoader


class GitProjectLoader:

    def load(
        self,
        project_id: str,
        main_file: str | None = None,
    ) -> ProjectLoadResult:
        # 1. Read credentials — fail early if env vars are missing
        # 2. Create a temp directory
        # 3. Clone the project into the temp dir — return error if clone fails
        # 4. Hand the temp dir to OverleafProjectLoader and return its result
        # 5. Always clean up the temp dir (try/finally)
        raise NotImplementedError

    def _read_credentials(self) -> tuple[str, str] | None:
        # Read OVERLEAF_BOT_EMAIL and OVERLEAF_BOT_TOKEN from environment
        # Return (email, token) if both are set, None otherwise
        raise NotImplementedError

    def _clone(
        self,
        project_id: str,
        creds: tuple[str, str],
        target_dir: str,
    ) -> ProjectLoadResult | None:
        # Build authenticated URL: https://<email>:<token>@git.overleaf.com/<project_id>
        # Run: git clone --depth 1 <url> <target_dir>
        # Return None on success
        # Return a failed ProjectLoadResult on: timeout, git not found, non-zero exit
        # Classify the error message from stderr (401/403 = not invited, not found = bad id)
        # Never include credentials in returned error messages
        raise NotImplementedError

    def _cleanup(self, temp_dir: str) -> None:
        # Delete the temp directory — swallow all errors silently
        raise NotImplementedError
