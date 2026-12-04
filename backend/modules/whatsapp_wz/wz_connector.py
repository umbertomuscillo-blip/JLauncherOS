"""Bridge WhatsApp Business (WZ) per JARVIS e JLauncherOS.

Supporta la gestione bidirezionale:
1. Meta Cloud API (Webhook ufficiale con bottoni interattivi)
2. Bridge locale Baileys per istanze Multi-Device
3. Smistamento automatico di link multimediali (TikTok / IG Reel) a SocialScoutAgent
"""

import asyncio
import datetime
import json
import logging
import os
import shutil
import subprocess
import tempfile
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from core.agent_org import AgentRole, agent_orchestrator
from core.net_utils import safe_urlopen
from modules.social_ingest.reel_harvester import reel_harvester

logger = logging.getLogger("jlauncheros.wz_connector")

JARVIS_ASUS_AI_URL = os.getenv("JARVIS_ASUS_AI_URL", "http://100.91.222.62:8765")
JARVIS_ASUS_WA_URL = os.getenv("JARVIS_ASUS_WA_URL", "http://100.91.222.62:8766")


class WZButtonAction(BaseModel):
    """Bottone interattivo per WhatsApp Business."""

    id: str
    title: str


class WZMessage(BaseModel):
    """Messaggio WhatsApp standardizzato per JARVIS."""

    message_id: str = Field(default_factory=lambda: f"wz-{uuid.uuid4().hex[:8]}")
    sender: str
    text: str
    has_media: bool = False
    media_type: Optional[Literal["image", "video", "audio", "document"]] = None
    media_url: Optional[str] = None
    timestamp: str = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat())


class WZBusinessConnector:
    """Connettore WhatsApp Business multi-modale."""

    def __init__(self) -> None:
        self.mode: Literal["cloud_api", "baileys_local", "mock"] = "cloud_api"
        self.verify_token: str = "JARVIS_WZ_SECRET_2026"
        self.phone_number_id: str = ""
        self.api_token: str = ""
        self._message_handlers: List[Callable[[WZMessage], Any]] = []
        self._outbound_queue: List[Dict[str, Any]] = []

    def verify_webhook(self, mode: str, token: str, challenge: str) -> Optional[str]:
        """Verifica l'handshake Webhook con i server Meta Cloud."""
        if mode == "subscribe" and token == self.verify_token:
            logger.info("[wz_connector] Handshake Webhook Meta verificato con successo.")
            return challenge
        logger.warning("[wz_connector] Tentativo di verifica Webhook fallito (token non corrispondente).")
        return None

    async def process_incoming_payload(self, payload: Dict[str, Any]) -> List[WZMessage]:
        """Analizza il payload JSON del Webhook di WhatsApp Business."""
        messages: List[WZMessage] = []
        entry_list = payload.get("entry", [])

        for entry in entry_list:
            for change in entry.get("changes", []):
                value = change.get("value", {})
                contacts = {c.get("wa_id"): c.get("profile", {}).get("name", "Contatto") for c in value.get("contacts", [])}

                for raw_msg in value.get("messages", []):
                    sender_id = raw_msg.get("from", "Sconosciuto")
                    sender_name = contacts.get(sender_id, sender_id)
                    text = ""
                    has_media = False
                    media_type = None
                    media_url = None

                    msg_type = raw_msg.get("type")
                    if msg_type == "text":
                        text = raw_msg.get("text", {}).get("body", "")
                    elif msg_type in ("image", "video", "audio", "document"):
                        has_media = True
                        media_type = msg_type
                        media_url = raw_msg.get(msg_type, {}).get("link") or raw_msg.get(msg_type, {}).get("id")
                        text = raw_msg.get(msg_type, {}).get("caption", f"File multimediale {msg_type}")
                    elif msg_type == "interactive":
                        # Risposta a bottone o lista
                        interactive = raw_msg.get("interactive", {})
                        btn_reply = interactive.get("button_reply", {})
                        text = f"[BUTTON_CLICK] {btn_reply.get('id')}: {btn_reply.get('title')}"

                    wz_msg = WZMessage(
                        message_id=raw_msg.get("id", f"wz-{uuid.uuid4().hex[:6]}"),
                        sender=f"{sender_name} ({sender_id})",
                        text=text,
                        has_media=has_media,
                        media_type=media_type,
                        media_url=media_url,
                    )
                    messages.append(wz_msg)

                    # Auto-routing semantico per reel e tiktok
                    await self._route_message(wz_msg)

        return messages

    async def _route_message(self, msg: WZMessage) -> None:
        """Smista il messaggio a JARVIS o al subagente dedicato."""
        txt = msg.text.strip()
        # Se il messaggio contiene un link a TikTok o Instagram
        if any(domain in txt for domain in ["tiktok.com", "instagram.com", "instagr.am", "youtube.com/shorts"]):
            logger.info(f"[wz_connector] Rilevato link Reel/TikTok da {msg.sender}: {txt}")
            # Estrazione URL
            words = txt.split()
            url = next((w for w in words if "http" in w), None)
            if url:
                # Creazione ticket per SocialScoutAgent
                ticket = await agent_orchestrator.dispatch(
                    prompt=f"Ingestione Reel da WhatsApp: {url}",
                    target_role=AgentRole.SOCIALSCOUT,
                    payload={"url": url, "sender": msg.sender},
                )
                # Ingestione e salvataggio idea
                card = await reel_harvester.ingest_url(url)
                await agent_orchestrator.execute_ticket(ticket.task_id)
                logger.info(f"[wz_connector] Scheda idea creata con successo: {card.id} - '{card.title}'")

    async def send_text(self, to: str, text: str) -> Dict[str, Any]:
        """Invia un messaggio di testo su WhatsApp Business (via bridge Baileys su ASUS o coda locale)."""
        if self.mode == "baileys_local":
            def _post_send() -> Dict[str, Any]:
                req = urllib.request.Request(
                    f"{JARVIS_ASUS_WA_URL}/send",
                    data=json.dumps({"to": to, "text": text}).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with safe_urlopen(req, timeout=5) as resp:
                    return json.loads(resp.read().decode("utf-8"))

            try:
                result = await asyncio.to_thread(_post_send)
                logger.info(f"[wz_connector] Messaggio inviato via ASUS Baileys a {to}")
                return {"status": result.get("status", "sent"), "to": to, "via": "asus_baileys"}
            except Exception as e:
                logger.error(f"[wz_connector] Invio ASUS Baileys fallito, fallback in coda: {e}", exc_info=True)

        outbound = {
            "type": "text",
            "to": to,
            "text": text,
            "status": "queued",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self._outbound_queue.append(outbound)
        logger.info(f"[wz_connector] Messaggio testuale accodato per {to}: {text[:60]}...")
        return {"status": "queued", "to": to}

    async def send_interactive_buttons(
        self,
        to: str,
        body: str,
        buttons: List[WZButtonAction],
        header: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Invia bottoni interattivi di scelta rapida all'utente su WhatsApp."""
        outbound = {
            "type": "interactive_buttons",
            "to": to,
            "header": header,
            "body": body,
            "buttons": [b.model_dump() for b in buttons],
            "status": "queued",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self._outbound_queue.append(outbound)
        logger.info(f"[wz_connector] Messaggio con {len(buttons)} bottoni accodato per {to}.")
        return {"status": "queued", "to": to, "buttons_count": len(buttons)}

    def get_outbound_queue(self) -> List[Dict[str, Any]]:
        return list(self._outbound_queue)

    async def send_voice_note(self, to: str, audio_path: str, caption: Optional[str] = None) -> Dict[str, Any]:
        """Invia una nota vocale sintetizzata all'utente su WhatsApp."""
        outbound = {
            "type": "audio",
            "to": to,
            "audio_path": audio_path,
            "caption": caption or "Nota vocale da JARVIS",
            "status": "queued",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self._outbound_queue.append(outbound)
        logger.info(f"[wz_connector] Nota vocale accodata per {to} (file: {audio_path})")
        return {"status": "queued", "to": to, "type": "audio", "audio_path": audio_path}

    async def process_incoming_voice_note(self, sender: str, audio_path_or_text: str) -> Dict[str, Any]:
        """Pipeline completa per le note vocali in entrata da WhatsApp / Telegram.
        
        1. Trascrive o riceve il testo del messaggio vocale.
        2. Smista la richiesta al subagente preposto tramite classificazione 0-token.
        3. Esegue il ticket operativo.
        4. Genera risposta audio sintetizzata con il Voice Engine (macOS 'say' / AIFF).
        5. Accoda e invia la nota vocale di risposta al mittente.
        """
        logger.info(f"[wz_connector] Elaborazione nota vocale in entrata da {sender}...")
        transcribed_text = audio_path_or_text
        if os.path.exists(audio_path_or_text):
            def _transcribe_asus() -> str:
                boundary = f"----JarvisBoundary{uuid.uuid4().hex[:8]}"
                file_bytes = Path(audio_path_or_text).read_bytes()
                filename = Path(audio_path_or_text).name
                body = (
                    f"--{boundary}\r\n"
                    f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
                    f"Content-Type: application/octet-stream\r\n\r\n"
                ).encode("utf-8") + file_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")
                req = urllib.request.Request(
                    f"{JARVIS_ASUS_AI_URL}/transcribe",
                    data=body,
                    headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
                    method="POST",
                )
                with safe_urlopen(req, timeout=30) as resp:
                    return json.loads(resp.read().decode("utf-8")).get("text", "").strip()

            try:
                remote_text = await asyncio.to_thread(_transcribe_asus)
                transcribed_text = remote_text or f"Richiesta vocale ricevuta via audio: {Path(audio_path_or_text).name}"
            except Exception as e:
                logger.error(f"[wz_connector] Trascrizione Whisper ASUS fallita, uso fallback: {e}", exc_info=True)
                transcribed_text = f"Richiesta vocale ricevuta via audio: {Path(audio_path_or_text).name}"

        # Smistamento ed esecuzione ticket
        role = agent_orchestrator.classify_intent_zero_token(transcribed_text)
        ticket = await agent_orchestrator.dispatch(
            prompt=f"Messaggio vocale da {sender}: {transcribed_text}",
            target_role=role,
            payload={"sender": sender, "is_voice_note": True},
        )
        executed = await agent_orchestrator.execute_ticket(ticket.task_id)

        # Risposta testuale di sintesi
        agent_name = role.value
        reply_text = f"Ciao, sono {agent_name}. Ho elaborato la tua richiesta vocale: '{transcribed_text[:60]}'. Stato: {executed.status}."

        # Generazione audio sintetizzato
        out_dir = Path(tempfile.gettempdir()) / "jarvis_voice_notes"
        out_dir.mkdir(parents=True, exist_ok=True)
        audio_filename = f"reply_{ticket.task_id}_{int(datetime.datetime.now().timestamp())}.aiff"
        audio_reply_path = str(out_dir / audio_filename)

        if shutil.which("say"):
            try:
                subprocess.run(
                    ["say", "-v", "Alice", "-o", audio_reply_path, reply_text],
                    capture_output=True,
                    timeout=10,
                )
            except Exception as e:
                logger.error(f"[wz_connector] Errore generazione vocale 'say': {e}", exc_info=True)
                # Crea placeholder per test/simulazione
                Path(audio_reply_path).write_bytes(b"MOCK_AIFF_AUDIO_DATA")
        else:
            Path(audio_reply_path).write_bytes(b"MOCK_AIFF_AUDIO_DATA")

        # Invia la nota vocale in risposta
        outbound = await self.send_voice_note(
            to=sender,
            audio_path=audio_reply_path,
            caption=f"Risposta vocale da {agent_name}",
        )

        return {
            "task_id": executed.task_id,
            "handled_by": agent_name,
            "transcription": transcribed_text,
            "reply_text": reply_text,
            "audio_reply_path": audio_reply_path,
            "outbound": outbound,
        }

    async def send_telegram_text(self, chat_id: str, text: str) -> Dict[str, Any]:
        """Invia un messaggio di testo al canale Telegram."""
        outbound = {
            "channel": "telegram",
            "type": "text",
            "chat_id": chat_id,
            "text": text,
            "status": "queued",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self._outbound_queue.append(outbound)
        logger.info(f"[wz_connector] Messaggio Telegram accodato per chat {chat_id}: {text[:60]}...")
        return {"status": "queued", "channel": "telegram", "chat_id": chat_id}

    async def send_telegram_voice(self, chat_id: str, audio_path: str, caption: Optional[str] = None) -> Dict[str, Any]:
        """Invia una nota vocale al canale Telegram."""
        outbound = {
            "channel": "telegram",
            "type": "audio",
            "chat_id": chat_id,
            "audio_path": audio_path,
            "caption": caption or "Nota vocale Telegram da JARVIS",
            "status": "queued",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
        self._outbound_queue.append(outbound)
        logger.info(f"[wz_connector] Nota vocale Telegram accodata per chat {chat_id}")
        return {"status": "queued", "channel": "telegram", "chat_id": chat_id}

    async def collaborate_and_report_to_chat(
        self,
        to_channel: Literal["whatsapp", "telegram"],
        recipient_id: str,
        prompt: str,
    ) -> Dict[str, Any]:
        """Esegue una collaborazione inter-agente e invia il resoconto dialogato alla chat (format TikTok)."""
        collab = await agent_orchestrator.collaborate_on_task(prompt=prompt)
        
        # Formatta il dialogo per la chat
        dialogue_lines = [
            f"🤝 **Collaborazione JARVIS Subagenti** (Task: `{collab['task_id']}`)",
            f"• **Lead:** {collab['primary_agent']} | **Supporto:** {collab['partner_agent']}",
            "",
            "📜 **Log Dialogo Interno:**",
        ]
        for msg in collab["dialogue"]:
            dialogue_lines.append(f"[{msg['sender']}] ➡️ {msg['message']}")

        summary_text = "\n".join(dialogue_lines)

        if to_channel == "whatsapp":
            await self.send_text(to=recipient_id, text=summary_text)
        else:
            await self.send_telegram_text(chat_id=recipient_id, text=summary_text)

        return collab


# Singleton del connettore WhatsApp Business
wz_connector = WZBusinessConnector()
