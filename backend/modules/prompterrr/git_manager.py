"""Git Safety Net per Prompterrr (JLauncherOS): ispezione repo e branch isolati."""

import logging
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Optional


class GitSafetyError(Exception):
    """Sollevata quando il repository non è in stato valido o git fallisce."""


@dataclass
class GitSafetyManager:
    """Gestisce verifiche repo Git e creazione sicura di branch `agy-auto-*`."""

    repo_path: Path
    logger: Optional[logging.Logger] = None

    def __post_init__(self) -> None:
        if self.logger is None:
            self.logger = logging.getLogger("jlauncheros.prompterrr.git_safety")
        self.repo_path = Path(self.repo_path).resolve()

    def verify_git_repo(self) -> bool:
        try:
            res = subprocess.run(
                ["git", "rev-parse", "--is-inside-work-tree"],
                cwd=str(self.repo_path),
                check=True,
                text=True,
                capture_output=True,
                timeout=3.0,
            )
            return res.stdout.strip().lower() == "true"
        except Exception as exc:
            assert self.logger is not None
            self.logger.warning("Path '%s' non è un worktree Git: %s", self.repo_path, exc)
            return False

    def is_working_tree_clean(self) -> bool:
        if not self.verify_git_repo():
            raise GitSafetyError(f"'{self.repo_path}' non è un repository Git valido.")
        try:
            res = subprocess.run(
                ["git", "status", "--porcelain"],
                cwd=str(self.repo_path),
                check=True,
                text=True,
                capture_output=True,
                timeout=3.0,
            )
            return len(res.stdout.strip()) == 0
        except subprocess.CalledProcessError as exc:
            assert self.logger is not None
            self.logger.error("Errore git status in '%s': %s", self.repo_path, exc, exc_info=True)
            raise GitSafetyError(f"git status fallito: {exc.stderr or exc}") from exc

    @staticmethod
    def sanitize_branch_name(task_name: str) -> str:
        cleaned = re.sub(r"[^\w\s-]", "", task_name.strip().lower())
        slug = re.sub(r"-+", "-", re.sub(r"[\s_]+", "-", cleaned)).strip("-") or "unnamed-task"
        return slug if slug.startswith("agy-auto-") else f"agy-auto-{slug}"
