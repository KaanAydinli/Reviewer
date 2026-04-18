from __future__ import annotations

import re
import shutil
import subprocess
import tempfile

from ..models.project import ProjectLoadResult
from ..parser.project_loader import OverleafProjectLoader
from .constants import TEMPLATE_CLONE_TIMEOUT_SECONDS, TEMPLATE_RELEVANT_EXTENSIONS


class TemplateLoader:
    """
    Clones a public Overleaf template project via git and returns an OverleafProject.

    Unlike GitProjectLoader (which requires the bot to be invited as a collaborator),
    TemplateLoader is designed for publicly accessible Overleaf templates — it clones
    anonymously using only the user-provided URL.

    Accepted URL forms:
      - https://www.overleaf.com/latex/templates/<slug>/<project_id>
      - https://git.overleaf.com/<project_id>
      - <project_id>  (raw 24-char hex ID)

    The loaded project includes .md files (e.g. README) in addition to the standard
    .tex / .sty / .cls files, since READMEs often contain venue constraints
    (page limits, forbidden packages) not present in the LaTeX source itself.
    """

    def load(self, overleaf_url: str) -> ProjectLoadResult:
        """
        Full pipeline: normalise URL → clone → discover files → return ProjectLoadResult.

        Parameters
        ----------
        overleaf_url:
            Any Overleaf template URL or raw project ID.
        """
        raise NotImplementedError

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _extract_project_id(self, raw: str) -> str | None:
        """
        Extract the 24-char hex Overleaf project ID from any of the accepted
        URL forms. Returns None if no valid project ID can be found.
        """
        raise NotImplementedError

    def _clone(self, project_id: str, target_dir: str) -> ProjectLoadResult | None:
        """
        Run git clone for the given project ID into target_dir anonymously.

        Uses https://git.overleaf.com/<project_id> with no credentials.
        Returns None on success, or a failed ProjectLoadResult on error.
        """
        raise NotImplementedError

    def _load_project(self, clone_dir: str, project_id: str) -> ProjectLoadResult:
        """
        Delegate file discovery to OverleafProjectLoader, extended to also
        pick up .md files (README) alongside the standard LaTeX files.
        """
        raise NotImplementedError

    @staticmethod
    def _cleanup(temp_dir: str) -> None:
        """Delete the temporary clone directory, swallowing any errors."""
        raise NotImplementedError
