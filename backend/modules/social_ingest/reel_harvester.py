"""Reel & TikTok Harvester per estrazione idee e transcript M4.

Gestisce l'ingestione di video brevi da link web o da file di esportazione utente,
estraendo transcript, idee di UI e archiviando le schede nel vault locale persistente.
"""

import asyncio
import datetime
import hashlib
import json
import logging
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Union
from pydantic import BaseModel, Field

logger = logging.getLogger("jlauncheros.reel_harvester")


class IdeaCard(BaseModel):
    """Scheda strutturata di un'idea estratta da un Reel o TikTok."""

    id: str = Field(default_factory=lambda: hashlib.sha256(str(datetime.datetime.now().timestamp()).encode()).hexdigest()[:12])
    source_url: Optional[str] = None
    platform: Literal["tiktok", "instagram", "youtube_shorts", "local_file", "unknown"] = "unknown"
    title: str = "Nuova Idea Reel"
    author: Optional[str] = None
    description: Optional[str] = None
    transcript: Optional[str] = None
    extracted_ideas: List[str] = Field(default_factory=list)
    target_subsystem: Literal["JLauncherOS_Frontend", "JLauncherOS_Tauri", "JARVIS_Backend", "Notch_UI", "Prompterrr"] = "Notch_UI"
    complexity: Literal["S", "M", "L"] = "M"
    keyframe_paths: List[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat())


class ReelHarvester:
    """Motore di raccolta e analisi video brevi per Apple Silicon M4."""

    def __init__(self, vault_dir: Optional[Path] = None) -> None:
        if vault_dir:
            self.vault_dir = vault_dir
        else:
            app_support = Path.home() / "Library" / "Application Support" / "com.jarvis.jlauncheros" / "idea_vault"
            self.vault_dir = app_support
        self.vault_dir.mkdir(parents=True, exist_ok=True)
        self.index_file = self.vault_dir / "ideas_index.json"
        self._ensure_index()

    def _ensure_index(self) -> None:
        if not self.index_file.exists():
            try:
                with open(self.index_file, "w", encoding="utf-8") as f:
                    json.dump([], f)
            except Exception as e:
                logger.error(f"[reel_harvester] Impossibile inizializzare index_file: {e}", exc_info=True)

    def _detect_platform(self, url: str) -> Literal["tiktok", "instagram", "youtube_shorts", "local_file", "unknown"]:
        u = url.lower()
        if "tiktok.com" in u:
            return "tiktok"
        if "instagram.com" in u or "instagr.am" in u:
            return "instagram"
        if "youtube.com/shorts" in u or "youtu.be" in u:
            return "youtube_shorts"
        if os.path.exists(url):
            return "local_file"
        return "unknown"

    async def ingest_url(self, url: str, cookies_browser: Optional[str] = None) -> IdeaCard:
        """Scarica metadati e crea una scheda idea per un URL social."""
        platform = self._detect_platform(url)
        card_id = hashlib.sha256(url.encode()).hexdigest()[:12]
        title = f"Reel da {platform.capitalize()}"
        description = f"Video raccolto da {url}"
        author = "Autore sconosciuto"
        extracted_ideas: List[str] = []

        # Tentativo estrazione metadati leggeri tramite yt-dlp se presente
        ytdlp_bin = shutil.which("yt-dlp")
        if ytdlp_bin:
            cmd = [ytdlp_bin, "--dump-single-json", "--no-warnings", "--skip-download", url]
            if cookies_browser:
                cmd.extend(["--cookies-from-browser", cookies_browser])

            try:
                proc = await asyncio.create_subprocess_exec(
                    *cmd,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=12.0)
                if proc.returncode == 0 and stdout:
                    meta = json.loads(stdout.decode("utf-8", errors="ignore"))
                    title = meta.get("title") or title
                    description = meta.get("description") or description
                    author = meta.get("uploader") or meta.get("channel") or author
            except Exception as ex:
                logger.warning(f"[reel_harvester] yt-dlp fallito o timeout per {url}: {ex}")

        # Sintesi locale euristica per identificare il target
        text_lower = f"{title} {description}".lower()
        target: Literal["JLauncherOS_Frontend", "JLauncherOS_Tauri", "JARVIS_Backend", "Notch_UI", "Prompterrr"] = "Notch_UI"
        if any(k in text_lower for k in ["launcher", "grid", "icon", "widget", "dock"]):
            target = "JLauncherOS_Frontend"
        elif any(k in text_lower for k in ["backend", "python", "ai", "llm", "daemon", "server"]):
            target = "JARVIS_Backend"
        elif any(k in text_lower for k in ["prompt", "chat", "rag"]):
            target = "Prompterrr"

        extracted_ideas.append(f"Feature ispirata a {platform}: {title}")

        card = IdeaCard(
            id=card_id,
            source_url=url,
            platform=platform,
            title=title[:100],
            author=author,
            description=description[:300],
            extracted_ideas=extracted_ideas,
            target_subsystem=target,
            complexity="M",
        )

        self._save_card(card)
        return card

    def ingest_export_json(self, json_data: Union[str, dict, list]) -> List[IdeaCard]:
        """Importa una lista di video salvati da un export ufficiale TikTok/Instagram."""
        parsed_items: list = []
        if isinstance(json_data, str):
            try:
                loaded = json.loads(json_data)
                parsed_items = loaded if isinstance(loaded, list) else [loaded]
            except Exception as e:
                logger.error(f"[reel_harvester] Errore parsing JSON: {e}", exc_info=True)
                return []
        elif isinstance(json_data, list):
            parsed_items = json_data
        elif isinstance(json_data, dict):
            # Cerca array comuni come 'Favorite Videos', 'saved_posts', 'items'
            for key in ["Favorite Videos", "FavoriteVideoList", "saved_posts", "items"]:
                if key in json_data and isinstance(json_data[key], list):
                    parsed_items = json_data[key]
                    break
            if not parsed_items:
                parsed_items = [json_data]

        cards: List[IdeaCard] = []
        for item in parsed_items:
            if isinstance(item, str) and item.startswith("http"):
                url = item
                card = IdeaCard(
                    source_url=url,
                    platform=self._detect_platform(url),
                    title=f"Video Salvato {self._detect_platform(url)}",
                    extracted_ideas=["Idea estratta da export batch"],
                )
                self._save_card(card)
                cards.append(card)
            elif isinstance(item, dict):
                url = item.get("Link") or item.get("link") or item.get("url") or item.get("source_url")
                title = item.get("Title") or item.get("title") or item.get("caption") or "Video Salvato"
                author = item.get("Author") or item.get("author") or item.get("uploader")
                if url:
                    card = IdeaCard(
                        source_url=url,
                        platform=self._detect_platform(url),
                        title=str(title)[:100],
                        author=author,
                        extracted_ideas=["Idea estratta da archivio preferiti"],
                    )
                    self._save_card(card)
                    cards.append(card)

        logger.info(f"[reel_harvester] Importate con successo {len(cards)} schede idea da export batch.")
        return cards

    def ingest_raw_notes(self, raw_text: str) -> List[IdeaCard]:
        """Importa schede idea da testo libero di Note (URL + descrizione dell'utente)."""
        url_pattern = re.compile(r"https?://[^\s<>\"'()]+")
        lines = [line.strip() for line in raw_text.splitlines() if line.strip()]

        cards: List[IdeaCard] = []
        current_url: Optional[str] = None
        current_notes: List[str] = []

        def flush_entry(url: str, note_lines: List[str]) -> None:
            clean_url = url.rstrip(".,;:)")
            platform = self._detect_platform(clean_url)
            user_desc = " ".join(note_lines).strip()
            # Se l'utente ha scritto una nota, usala come titolo e descrizione primaria
            title = user_desc[:100] if user_desc else f"Reel salvato ({platform.capitalize()})"
            
            # Assegnazione euristica del sottosistema target
            text_eval = f"{title} {user_desc}".lower()
            target: Literal["JLauncherOS_Frontend", "JLauncherOS_Tauri", "JARVIS_Backend", "Notch_UI", "Prompterrr"] = "Notch_UI"
            if any(k in text_eval for k in ["launcher", "grid", "icona", "icone", "dock", "desktop", "squircle"]):
                target = "JLauncherOS_Frontend"
            elif any(k in text_eval for k in ["notch", "dynamic island", "isola", "vinile", "turntable", "timer"]):
                target = "Notch_UI"
            elif any(k in text_eval for k in ["backend", "jarvis", "voce", "audio", "whatsapp", "wz", "daemon"]):
                target = "JARVIS_Backend"
            elif any(k in text_eval for k in ["prompt", "llm", "ai", "rag", "critico"]):
                target = "Prompterrr"
            elif any(k in text_eval for k in ["rust", "tauri", "finestra", "window", "gestures", "hotkey"]):
                target = "JLauncherOS_Tauri"

            card_id = hashlib.sha256(clean_url.encode()).hexdigest()[:12]
            card = IdeaCard(
                id=card_id,
                source_url=clean_url,
                platform=platform,
                title=title,
                description=user_desc or "Nessuna nota aggiuntiva",
                extracted_ideas=[user_desc] if user_desc else [f"Idea da {platform}"],
                target_subsystem=target,
                complexity="M",
            )
            self._save_card(card)
            cards.append(card)

        for line in lines:
            matches = url_pattern.findall(line)
            if matches:
                # Se avevamo già un URL in sospeso, salvalo
                if current_url:
                    flush_entry(current_url, current_notes)
                    current_notes = []

                found_url = matches[0]
                current_url = found_url
                # Il resto della riga privo dell'URL è la descrizione
                remainder = line.replace(found_url, "").strip().lstrip("-:•—").strip()
                if remainder:
                    current_notes.append(remainder)
            else:
                if current_url:
                    current_notes.append(line.lstrip("-:•—").strip())

        # Salva l'ultimo se presente
        if current_url:
            flush_entry(current_url, current_notes)

        logger.info(f"[reel_harvester] Ingerite {len(cards)} idee dal testo delle note.")
        return cards

    def _save_card(self, card: IdeaCard) -> None:
        """Salva o aggiorna una scheda idea nel file JSON persistente."""
        try:
            cards = self.list_ideas()
            # Sostituisci se esistente o aggiungi
            existing_idx = next((i for i, c in enumerate(cards) if c.id == card.id), None)
            if existing_idx is not None:
                cards[existing_idx] = card
            else:
                cards.insert(0, card)

            with open(self.index_file, "w", encoding="utf-8") as f:
                json.dump([c.model_dump() for c in cards], f, indent=2, ensure_ascii=False)
        except Exception as e:
            logger.error(f"[reel_harvester] Errore salvataggio card {card.id}: {e}", exc_info=True)

    def list_ideas(self) -> List[IdeaCard]:
        """Restituisce tutte le idee salvate nel vault locale."""
        if not self.index_file.exists():
            return []
        try:
            with open(self.index_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            return [IdeaCard.model_validate(item) for item in data]
        except Exception as e:
            logger.error(f"[reel_harvester] Errore lettura index_file: {e}", exc_info=True)
            return []

    def export_markdown_report(self) -> str:
        """Genera un sommario Markdown leggibile delle idee catalogate."""
        ideas = self.list_ideas()
        lines = [
            "# 💡 Vault Idee Reel & TikTok per JLauncherOS e JARVIS",
            f"**Totale Idee Catalogate:** {len(ideas)} | **Aggiornamento:** {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}",
            "",
            "| ID | Piattaforma | Titolo / Concetto | Sottosistema Target | Complessità | Link Fonte |",
            "| :--- | :--- | :--- | :--- | :--- | :--- |",
        ]
        for idea in ideas:
            src = f"[Link]({idea.source_url})" if idea.source_url else "N.A."
            lines.append(f"| `{idea.id}` | **{idea.platform.upper()}** | {idea.title} | `{idea.target_subsystem}` | {idea.complexity} | {src} |")
        return "\n".join(lines)

    async def create_task_from_idea(
        self,
        idea_id: str,
        target_subagent: Optional[str] = None,
        custom_instructions: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Converte una IdeaCard in un TaskTicket operativo reale per l'agent orchestrator."""
        from core.agent_org import AgentRole, agent_orchestrator

        cards = self.list_ideas()
        card = next((c for c in cards if c.id == idea_id), None)
        if not card:
            raise ValueError(f"Idea con ID '{idea_id}' non trovata nel Vault")

        # Mappatura del ruolo target
        role: AgentRole
        if target_subagent:
            try:
                role = AgentRole(target_subagent)
            except ValueError:
                role = AgentRole.CODEDEV
        else:
            if card.target_subsystem in ("JLauncherOS_Frontend", "Notch_UI"):
                role = AgentRole.CODEDEV
            elif card.target_subsystem in ("JLauncherOS_Tauri", "JARVIS_Backend"):
                role = AgentRole.SYSADMIN
            else:
                role = AgentRole.CODEDEV

        prompt = (
            f"Implementa feature da Idea Vault '{card.title}' (ID: {card.id}).\n"
            f"Target: {card.target_subsystem} | Complessità: {card.complexity}\n"
            f"Specifiche estratte: {'; '.join(card.extracted_ideas)}"
        )
        if custom_instructions:
            prompt += f"\nIstruzioni aggiuntive: {custom_instructions}"

        payload = {
            "idea_id": card.id,
            "source_url": card.source_url,
            "title": card.title,
            "target_subsystem": card.target_subsystem,
            "extracted_ideas": card.extracted_ideas,
            "keyframe_paths": card.keyframe_paths,
            "transcript": card.transcript,
        }

        ticket = await agent_orchestrator.dispatch(
            prompt=prompt,
            target_role=role,
            payload=payload,
        )
        executed = await agent_orchestrator.execute_ticket(ticket.task_id)
        logger.info(f"[reel_harvester] Creata ed eseguita task {executed.task_id} per idea {card.id} -> {role.value}")
        return executed.model_dump()

    def extract_keyframes_local(self, idea_id: str, video_path: Optional[str] = None, count: int = 4) -> List[str]:
        """Estrae i keyframe salienti del video con ffmpeg o crea anteprime placeholder."""
        keyframes_dir = self.vault_dir / "keyframes" / idea_id
        keyframes_dir.mkdir(parents=True, exist_ok=True)
        extracted: List[str] = []

        if video_path and os.path.exists(video_path) and shutil.which("ffmpeg"):
            try:
                cmd = [
                    "ffmpeg", "-y", "-i", video_path,
                    "-vf", "fps=1/3,scale=480:-1",
                    "-vframes", str(count),
                    str(keyframes_dir / "frame_%02d.jpg"),
                ]
                subprocess.run(cmd, capture_output=True, timeout=15)
                for p in sorted(keyframes_dir.glob("frame_*.jpg")):
                    extracted.append(str(p))
            except Exception as e:
                logger.error(f"[reel_harvester] Errore estrazione ffmpeg per {idea_id}: {e}", exc_info=True)

        if not extracted:
            for idx in range(1, count + 1):
                placeholder = keyframes_dir / f"frame_{idx:02d}.svg"
                if not placeholder.exists():
                    placeholder.write_text(
                        f'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">'
                        f'<rect width="320" height="180" fill="#18181b" rx="12"/>'
                        f'<text x="50%" y="45%" fill="#a1a1aa" font-size="14" font-family="sans-serif" text-anchor="middle">Keyframe #{idx}</text>'
                        f'<text x="50%" y="65%" fill="#71717a" font-size="11" font-family="sans-serif" text-anchor="middle">{idea_id}</text>'
                        f'</svg>',
                        encoding="utf-8",
                    )
                extracted.append(str(placeholder))

        cards = self.list_ideas()
        card = next((c for c in cards if c.id == idea_id), None)
        if card:
            card.keyframe_paths = extracted
            self._save_card(card)

        return extracted


# Singleton del harvester
reel_harvester = ReelHarvester()
