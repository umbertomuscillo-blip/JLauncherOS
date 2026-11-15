"""Bridge WhatsApp Business (WZ) per JARVIS e JLauncherOS.

Supporta la gestione bidirezionale:
1. Meta Cloud API (Webhook ufficiale con bottoni interattivi)
2. Bridge locale Baileys per istanze Multi-Device
3. Smistamento automatico di link multimediali (TikTok / IG Reel) a SocialScoutAgent
"""

import asyncio
import datetime
import logging
import uuid
from typing import Any, Callable, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from core.agent_org import AgentRole, agent_orchestrator
from modules.social_ingest.reel_harvester import reel_harvester

logger = logging.getLogger("jlauncheros.wz_connector")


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
        """Invia un messaggio di testo su WhatsApp Business."""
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


# Singleton del connettore WhatsApp Business
wz_connector = WZBusinessConnector()
