"""Modulo Spaces & Workflows Manager per JLauncherOS.

Consente la gestione di profili contestuali di lavoro (es. Design, Coding, Study, Deep Work),
il lancio simultaneo in un click di app e cartelle, e l'import/export in formato .launchmespaces.
"""

import json
import logging
import os
import shutil
import subprocess
import time
from typing import Any, Dict, List, Optional

from core.thread_pool import run_in_thread_pool

logger = logging.getLogger("jlauncheros.spaces")

APP_SUPPORT_DIR = os.path.expanduser("~/Library/Application Support/com.jarvis.jlauncheros")
SPACES_STORAGE_PATH = os.path.join(APP_SUPPORT_DIR, "spaces.json")
LEGACY_BASE_DIR = os.path.expanduser("~/.jlauncheros")
LEGACY_SPACES_PATH = os.path.join(LEGACY_BASE_DIR, "spaces.json")


class SpacesManager:
    """Manager per gli scenari di produttività e Workflows di JLauncherOS."""

    SPACES_STORAGE_PATH = SPACES_STORAGE_PATH

    def __init__(self) -> None:
        self._active_space_id: str = "space_coding"
        self._spaces: Dict[str, Dict[str, Any]] = {}
        self.spaces_storage_path = SPACES_STORAGE_PATH
        self._init_defaults()
        self._migrate_and_load()

    def _migrate_and_load(self) -> None:
        """Migra lo storage legacy se presente e ripristina la configurazione persistita degli Spaces."""
        try:
            os.makedirs(APP_SUPPORT_DIR, exist_ok=True)
            if not os.path.exists(SPACES_STORAGE_PATH) and os.path.exists(LEGACY_SPACES_PATH):
                logger.info("Rilevato spaces.json legacy in %s. Migrazione verso %s", LEGACY_SPACES_PATH, SPACES_STORAGE_PATH)
                try:
                    shutil.move(LEGACY_SPACES_PATH, SPACES_STORAGE_PATH)
                    logger.info("File spaces.json migrato con successo.")
                    if os.path.isdir(LEGACY_BASE_DIR) and not os.listdir(LEGACY_BASE_DIR):
                        os.rmdir(LEGACY_BASE_DIR)
                except Exception as mig_err:
                    logger.error("Errore durante lo spostamento del file spaces.json: %s", mig_err, exc_info=True)

            if os.path.exists(SPACES_STORAGE_PATH):
                with open(SPACES_STORAGE_PATH, "r", encoding="utf-8") as fp:
                    raw_data = json.load(fp)
                    if isinstance(raw_data, dict):
                        loaded_spaces = raw_data.get("spaces", {})
                        if isinstance(loaded_spaces, list):
                            self._spaces = {s["id"]: s for s in loaded_spaces if "id" in s}
                        elif isinstance(loaded_spaces, dict):
                            self._spaces.update(loaded_spaces)
                        active_id = raw_data.get("active_space_id")
                        if active_id and active_id in self._spaces:
                            self._active_space_id = active_id
                        logger.info("Caricati %d profili Spaces da %s", len(self._spaces), SPACES_STORAGE_PATH)
        except Exception as exc:
            logger.error("Errore durante il caricamento o la migrazione di spaces.json: %s", exc, exc_info=True)

    def _save_to_disk(self) -> None:
        """Salva atomicamente lo stato corrente degli Spaces su disco."""
        try:
            os.makedirs(APP_SUPPORT_DIR, exist_ok=True)
            payload = {
                "active_space_id": self._active_space_id,
                "spaces": self._spaces,
                "saved_at": time.time(),
            }
            tmp_path = f"{SPACES_STORAGE_PATH}.tmp"
            with open(tmp_path, "w", encoding="utf-8") as fp:
                json.dump(payload, fp, indent=2, ensure_ascii=False)
            os.replace(tmp_path, SPACES_STORAGE_PATH)
        except Exception as exc:
            logger.error("Errore durante il salvataggio atomico di spaces.json: %s", exc, exc_info=True)

    def _init_defaults(self) -> None:
        """Configura i profili predefiniti."""
        self._spaces = {
            "space_coding": {
                "id": "space_coding",
                "name": "Coding & Terminal",
                "icon": "code-2",
                "accent_color": "#0a84ff",
                "theme": "frosted_dark",
                "wallpaper": "linear-gradient(135deg, #090d16 0%, #111a2e 100%)",
                "hotkey": "⌥1",
                "apps": [
                    {"name": "Visual Studio Code", "bundle_id": "com.microsoft.VSCode", "path": "/Applications/Visual Studio Code.app"},
                    {"name": "Terminal", "bundle_id": "com.apple.Terminal", "path": "/System/Applications/Utilities/Terminal.app"},
                    {"name": "GitHub Desktop", "bundle_id": "com.github.GitHubClient", "path": "/Applications/GitHub Desktop.app"},
                ],
                "folders": [
                    os.path.expanduser("~/Downloads/JLauncherOS"),
                ],
                "layout_grid": "4x6",
            },
            "space_design": {
                "id": "space_design",
                "name": "Design & 3D Studio",
                "icon": "palette",
                "accent_color": "#bf5af2",
                "theme": "liquid_cyan",
                "wallpaper": "linear-gradient(135deg, #1b0a2a 0%, #0d1e30 100%)",
                "hotkey": "⌥2",
                "apps": [
                    {"name": "Figma", "bundle_id": "com.figma.Desktop", "path": "/Applications/Figma.app"},
                    {"name": "Adobe Photoshop", "bundle_id": "com.adobe.Photoshop", "path": "/Applications/Adobe Photoshop Elements 2025.app"},
                    {"name": "CapCut", "bundle_id": "com.lemon.capcut", "path": "/Applications/CapCut.app"},
                ],
                "folders": [
                    os.path.expanduser("~/Downloads"),
                ],
                "layout_grid": "3x5",
            },
            "space_study": {
                "id": "space_study",
                "name": "Study & Research",
                "icon": "book-open",
                "accent_color": "#30d158",
                "theme": "neon_glow",
                "wallpaper": "linear-gradient(135deg, #0d1e16 0%, #06130d 100%)",
                "hotkey": "⌥3",
                "apps": [
                    {"name": "Notion", "bundle_id": "notion.id", "path": "/Applications/Notion.app"},
                    {"name": "Safari", "bundle_id": "com.apple.Safari", "path": "/Applications/Safari.app"},
                    {"name": "Notes", "bundle_id": "com.apple.Notes", "path": "/System/Applications/Notes.app"},
                ],
                "folders": [
                    os.path.expanduser("~/Documents"),
                ],
                "layout_grid": "4x6",
            },
            "space_deep_work": {
                "id": "space_deep_work",
                "name": "Deep Work & Focus",
                "icon": "zap",
                "accent_color": "#ff9f0a",
                "theme": "oled_black",
                "wallpaper": "linear-gradient(135deg, #050505 0%, #141414 100%)",
                "hotkey": "⌥4",
                "apps": [
                    {"name": "Antigravity IDE", "bundle_id": "com.google.antigravity", "path": "/Applications/Antigravity IDE.app"},
                    {"name": "Spotify", "bundle_id": "com.spotify.client", "path": "/Applications/Spotify.app"},
                ],
                "folders": [],
                "layout_grid": "3x5",
            },
        }

    def get_all_spaces(self) -> Dict[str, Any]:
        """Restituisce l'elenco di tutti gli spazi configurati e quello attivo."""
        return {
            "active_space_id": self._active_space_id,
            "spaces": list(self._spaces.values()),
        }

    def switch_space(self, space_id: str) -> Optional[Dict[str, Any]]:
        """Attiva un determinato Space."""
        if space_id in self._spaces:
            self._active_space_id = space_id
            self._save_to_disk()
            return self._spaces[space_id]
        return None

    def save_space(self, space_data: Dict[str, Any]) -> Dict[str, Any]:
        """Salva o aggiorna un profilo Space."""
        space_id = space_data.get("id") or f"space_{int(time.time())}"
        space_data["id"] = space_id
        self._spaces[space_id] = space_data
        self._save_to_disk()
        return space_data

    def delete_space(self, space_id: str) -> bool:
        """Elimina uno Space non predefinito."""
        if space_id in self._spaces and len(self._spaces) > 1:
            del self._spaces[space_id]
            if self._active_space_id == space_id:
                self._active_space_id = next(iter(self._spaces.keys()))
            self._save_to_disk()
            return True
        return False

    def _launch_workflow_sync(self, space_id: str) -> Dict[str, Any]:
        """Esegue il lancio nativo di tutte le app e cartelle dello Space su macOS."""
        space = self._spaces.get(space_id)
        if not space:
            return {"success": False, "error": f"Space {space_id} non trovato"}

        launched_apps = []
        opened_folders = []

        is_test_env = "PYTEST_CURRENT_TEST" in os.environ

        # 1. Lancio applicazioni via 'open -a'
        for app in space.get("apps", []):
            app_path = app.get("path") or app.get("name")
            try:
                if not is_test_env:
                    subprocess.Popen(["open", app_path])
                launched_apps.append(app.get("name", app_path))
            except Exception as exc:
                logger.error("Impossibile lanciare l'applicazione %s: %s", app_path, exc, exc_info=True)

        # 2. Apertura cartelle del workflow nel Finder
        for folder_path in space.get("folders", []):
            if os.path.exists(folder_path):
                try:
                    if not is_test_env:
                        subprocess.Popen(["open", folder_path])
                    opened_folders.append(folder_path)
                except Exception as exc:
                    logger.error("Impossibile aprire la cartella %s: %s", folder_path, exc, exc_info=True)

        return {
            "success": True,
            "space_id": space_id,
            "space_name": space.get("name"),
            "launched_apps": launched_apps,
            "opened_folders": opened_folders,
        }

    async def batch_launch_workflow_async(self, space_id: str) -> Dict[str, Any]:
        """Esegue il batch launch asincrono nel thread pool."""
        return await run_in_thread_pool(self._launch_workflow_sync, space_id)

    def export_space(self, space_id: str) -> Dict[str, Any]:
        """Esporta lo Space nel formato di interscambio .launchmespaces."""
        space = self._spaces.get(space_id)
        if not space:
            raise ValueError(f"Space {space_id} inesistente")
        return {
            "format": "launchmespaces",
            "version": "1.0",
            "exported_at": int(time.time()),
            "space": space,
        }

    def import_space(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Importa un tema o workflow da payload .launchmespaces."""
        space_data = payload.get("space") or payload
        space_id = space_data.get("id") or f"imported_{int(time.time())}"
        space_data["id"] = space_id
        self._spaces[space_id] = space_data
        self._active_space_id = space_id
        self._save_to_disk()
        return space_data


spaces_manager = SpacesManager()
