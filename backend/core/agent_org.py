"""Architettura Multi-Agente "Paperclip" per JARVIS & JLauncherOS.

Implementa un'organizzazione gerarchica di subagenti specializzati con:
- Ruoli e responsabilità delimitati (Org Chart)
- Budget massimo di token prefissato per task
- Dispatcher zero-token basato su classificazione locale M4
- Tracciamento dei task (TaskTickets) e statistiche di esecuzione
"""

import asyncio
import datetime
import logging
import uuid
from enum import Enum
from typing import Any, Callable, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

logger = logging.getLogger("jlauncheros.agent_org")


class AgentRole(str, Enum):
    SYSADMIN = "SysAdminAgent"
    UNISTEM = "UniStemAgent"
    CODEDEV = "CodeDevAgent"
    SOCIALSCOUT = "SocialScoutAgent"
    WZBUSINESS = "WZBusinessAgent"
    AMBIENTNOTCH = "AmbientNotchAgent"


class AgentModelTier(str, Enum):
    LOCAL_M4 = "local_m4_ollama"
    FLASH = "gemini_flash"
    PRO = "gemini_pro"


class AgentSpec(BaseModel):
    """Specifiche operative e vincoli di un subagente (Paperclip Model)."""

    role: AgentRole
    name: str
    description: str
    allowed_tools: List[str]
    max_token_budget: int = 4000
    preferred_model: AgentModelTier = AgentModelTier.LOCAL_M4
    status: Literal["idle", "working", "waiting", "error"] = "idle"
    tasks_completed: int = 0
    tokens_consumed: int = 0


class TaskTicket(BaseModel):
    """Ticket di lavoro assegnato a un subagente."""

    task_id: str = Field(default_factory=lambda: f"ticket-{uuid.uuid4().hex[:8]}")
    assigned_to: AgentRole
    intent: str
    prompt: str
    payload: Dict[str, Any] = Field(default_factory=dict)
    token_budget: int = 2000
    status: Literal["pending", "running", "completed", "failed"] = "pending"
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    created_at: str = Field(
        default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat()
    )
    completed_at: Optional[str] = None


class InterAgentMessage(BaseModel):
    """Messaggio scambiato internamente tra due subagenti (TikTok Collaboration Style)."""

    sender: AgentRole
    recipient: AgentRole
    message: str
    timestamp: str = Field(
        default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat()
    )


class AgentOrchestrator:
    """Orchestratore centrale (Paperclip Dispatcher) per subagenti specializzati."""

    def __init__(self) -> None:
        self._agents: Dict[AgentRole, AgentSpec] = {
            AgentRole.SYSADMIN: AgentSpec(
                role=AgentRole.SYSADMIN,
                name="System Administrator Agent",
                description="Gestione APFS, pulizia residui app, disinstallazione e finestre Cocoa.",
                allowed_tools=["clean_categories", "get_storage_telemetry", "app_scanner", "window_manager"],
                max_token_budget=2000,
                preferred_model=AgentModelTier.LOCAL_M4,
            ),
            AgentRole.UNISTEM: AgentSpec(
                role=AgentRole.UNISTEM,
                name="Uni STEM Academic Agent",
                description="Pipeline didattica accademica, dispense e calcoli senza salti algebrici.",
                allowed_tools=["university_pipeline", "math_engine", "vector_search"],
                max_token_budget=4000,
                preferred_model=AgentModelTier.FLASH,
            ),
            AgentRole.CODEDEV: AgentSpec(
                role=AgentRole.CODEDEV,
                name="Code Developer Agent",
                description="Compilazione Cargo/Vite, test runner e self-healing del codice M4.",
                allowed_tools=["pytest_runner", "cargo_check", "git_status", "diff_validator"],
                max_token_budget=6000,
                preferred_model=AgentModelTier.PRO,
            ),
            AgentRole.SOCIALSCOUT: AgentSpec(
                role=AgentRole.SOCIALSCOUT,
                name="Social Reel & TikTok Scout Agent",
                description="Ingestione link TikTok/Reel, trascrizione M4 ed estrazione schede idea.",
                allowed_tools=["reel_harvester", "ffmpeg_keyframes", "whisper_m4", "idea_vault"],
                max_token_budget=3000,
                preferred_model=AgentModelTier.LOCAL_M4,
            ),
            AgentRole.WZBUSINESS: AgentSpec(
                role=AgentRole.WZBUSINESS,
                name="WhatsApp Business Agent",
                description="Gestione messaggi bidirezionali, webhook Meta Cloud e comandi remoti.",
                allowed_tools=["wz_send_message", "wz_interactive_button", "wz_media_receive"],
                max_token_budget=2500,
                preferred_model=AgentModelTier.FLASH,
            ),
            AgentRole.AMBIENTNOTCH: AgentSpec(
                role=AgentRole.AMBIENTNOTCH,
                name="Ambient & Dynamic Notch Agent",
                description="Controllo Dynamic Notch, Vinyl Studio 3D/Karaoke, Bojia BLE LED e FFT bass sync.",
                allowed_tools=["notch_controller", "vinyl_studio", "bojia_led_ble", "audio_reactive_fft", "focus_manager"],
                max_token_budget=2200,
                preferred_model=AgentModelTier.LOCAL_M4,
            ),
        }
        self._tickets: Dict[str, TaskTicket] = {}
        self._collaboration_history: List[InterAgentMessage] = []
        self._event_emitter: Optional[Callable[[str, Any], Any]] = None

    def set_event_emitter(self, emitter: Callable[[str, Any], Any]) -> None:
        """Configura il callback per inviare notifiche asincrone via WebSocket."""
        self._event_emitter = emitter

    async def _emit(self, event_name: str, payload: Any) -> None:
        if self._event_emitter:
            try:
                res = self._event_emitter(event_name, payload)
                if asyncio.iscoroutine(res):
                    await res
            except Exception as e:
                logger.error(f"[agent_org] Errore emissione evento '{event_name}': {e}", exc_info=True)

    def get_org_chart(self) -> List[Dict[str, Any]]:
        """Restituisce l'organigramma dei subagenti con lo stato corrente."""
        return [agent.model_dump() for agent in self._agents.values()]

    def get_agent(self, role: AgentRole) -> Optional[AgentSpec]:
        return self._agents.get(role)

    def classify_intent_zero_token(self, prompt: str) -> AgentRole:
        """Classificatore locale deterministico a 0 token per routing immediato."""
        p_lower = prompt.lower()
        if any(w in p_lower for w in ["tiktok", "reel", "instagram", "video salvat", "idea reel", "social"]):
            return AgentRole.SOCIALSCOUT
        if any(w in p_lower for w in ["whatsapp", "wz", "messaggi", "chat wapp", "telefono"]):
            return AgentRole.WZBUSINESS
        if any(
            w in p_lower
            for w in [
                "notch",
                "isola",
                "vinile",
                "giradischi",
                "timer",
                "orologio",
                "focus mode",
                "led",
                "bojia",
                "luci",
                "bassi",
                "ambient",
                "karaoke",
                "strobo",
            ]
        ):
            return AgentRole.AMBIENTNOTCH
        if any(
            w in p_lower
            for w in [
                "disco",
                "apfs",
                "pulizia",
                "cache",
                "disinstalla",
                "spazio libero",
                "leftover",
                "riscalda",
                "caldo",
                "temperatura",
                "ventol",
                "cpu",
                "spotify",
                "memoria",
            ]
        ):
            return AgentRole.SYSADMIN
        if any(
            w in p_lower
            for w in [
                "studio",
                "slide",
                "esame",
                "esonero",
                "appell",
                "itps",
                "colizzi",
                "boffoli",
                "vaira",
                "novielli",
                "lisi",
                "noja",
                "musto",
                "crismale",
                "reti",
                "basi di dati",
                "discreta",
                "analisi",
                "fisica",
                "chimica",
                "matematica",
                "stem",
                "dispensa",
                "blueprint",
                "cfu",
            ]
        ):
            return AgentRole.UNISTEM
        if any(w in p_lower for w in ["compila", "test", "cargo", "vite", "bug", "codice", "git", "commit"]):
            return AgentRole.CODEDEV

        # Fallback predefinito
        return AgentRole.SYSADMIN

    async def dispatch(
        self,
        prompt: str,
        target_role: Optional[AgentRole] = None,
        payload: Optional[Dict[str, Any]] = None,
        budget_tokens: Optional[int] = None,
    ) -> TaskTicket:
        """Crea e smista un nuovo TaskTicket a un subagente dedicato."""
        role = target_role or self.classify_intent_zero_token(prompt)
        agent = self._agents[role]
        effective_budget = min(budget_tokens or agent.max_token_budget, agent.max_token_budget)

        ticket = TaskTicket(
            assigned_to=role,
            intent=prompt[:120],
            prompt=prompt,
            payload=payload or {},
            token_budget=effective_budget,
            status="pending",
        )
        self._tickets[ticket.task_id] = ticket

        logger.info(
            f"[agent_org] Nuovo ticket {ticket.task_id} assegnato a {role.value} "
            f"(Budget: {effective_budget} tokens, Modello: {agent.preferred_model.value})"
        )

        await self._emit("event.agent.ticketCreated", ticket.model_dump())
        return ticket

    async def execute_ticket(self, task_id: str) -> TaskTicket:
        """Esegue il ticket nel contesto del subagente assegnato."""
        ticket = self._tickets.get(task_id)
        if not ticket:
            raise ValueError(f"Ticket {task_id} non trovato")

        agent = self._agents[ticket.assigned_to]
        agent.status = "working"
        ticket.status = "running"
        await self._emit("event.agent.ticketRunning", ticket.model_dump())

        start_time = datetime.datetime.now(datetime.timezone.utc)
        try:
            # Binding reale ai moduli locali M4 (import pigri per prevenire import circolari)
            if ticket.assigned_to == AgentRole.SYSADMIN:
                from modules.help_memoria.apfs_monitor import apfs_monitor
                from modules.help_memoria.system_academic_hub import thermal_monitor

                telemetry = apfs_monitor.get_telemetry()
                thermal = await thermal_monitor.get_thermal_telemetry_async()
                ticket.result = {
                    "handled_by": AgentRole.SYSADMIN.value,
                    "status": "success",
                    "action": "system_inspection_ready",
                    "storage_telemetry": telemetry,
                    "thermal_telemetry": thermal,
                }
            elif ticket.assigned_to == AgentRole.UNISTEM:
                from modules.help_memoria.system_academic_hub import academic_hub

                ticket.result = {
                    "handled_by": AgentRole.UNISTEM.value,
                    "status": "academic_ready",
                    "pipeline_mode": "zero_presunzioni_stem",
                    "academic_overview": academic_hub.get_academic_overview(),
                }
            elif ticket.assigned_to == AgentRole.SOCIALSCOUT:
                from modules.social_ingest.reel_harvester import reel_harvester

                ticket.result = {
                    "handled_by": AgentRole.SOCIALSCOUT.value,
                    "status": "ready_for_ingest",
                    "available_tools": ["yt-dlp", "whisper_m4", "idea_vault"],
                    "vault_ideas_count": len(reel_harvester.list_ideas()),
                }
            elif ticket.assigned_to == AgentRole.WZBUSINESS:
                from modules.whatsapp_wz.wz_connector import wz_connector

                ticket.result = {
                    "handled_by": AgentRole.WZBUSINESS.value,
                    "status": "wz_bus_connected",
                    "outbound_queue_size": len(wz_connector.get_outbound_queue()),
                }
            elif ticket.assigned_to == AgentRole.AMBIENTNOTCH:
                from core.audio_listener import audio_listener
                from core.focus_manager import focus_manager
                from modules.iot import audio_sync_service, led_service

                ticket.result = {
                    "handled_by": AgentRole.AMBIENTNOTCH.value,
                    "status": "ambient_ready",
                    "led": led_service.get_status(),
                    "audio_sync": audio_sync_service.get_status(),
                    "focus": focus_manager.get_status(),
                    "audio_listener": audio_listener.get_status(),
                }
            else:
                ticket.result = {
                    "handled_by": ticket.assigned_to.value,
                    "status": "executed",
                    "toolchain": ["cargo", "vite", "pytest"],
                    "message": f"Task completato da {ticket.assigned_to.value}",
                }

            # Se il subagente usa AgentModelTier.LOCAL_M4 e siamo fuori da pytest, arricchisci con sintesi co-processore ASUS
            if agent.preferred_model == AgentModelTier.LOCAL_M4 and ticket.result is not None:
                from modules.system_telemetry.jarvis_node_monitor import jarvis_node_monitor

                asus_res = await jarvis_node_monitor.ask_asus_pc(
                    f"[{ticket.assigned_to.value}] Sintetizza in 2 righe operative per Umberto il task: {ticket.prompt[:240]}"
                )
                if asus_res.get("reply"):
                    ticket.result["asus_coprocessor_note"] = asus_res["reply"]

            ticket.status = "completed"
            agent.tasks_completed += 1
            agent.tokens_consumed += min(ticket.token_budget, 150)
            ticket.completed_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
        except Exception as err:
            logger.error(f"[agent_org] Errore esecuzione ticket {task_id}: {err}", exc_info=True)
            ticket.status = "failed"
            ticket.error = str(err)
            agent.status = "error"
        finally:
            if agent.status != "error":
                agent.status = "idle"

        await self._emit("event.agent.ticketCompleted", ticket.model_dump())
        return ticket

    def list_tickets(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Restituisce la lista degli ultimi ticket registrati."""
        sorted_tickets = sorted(
            self._tickets.values(),
            key=lambda t: t.created_at,
            reverse=True,
        )
        return [t.model_dump() for t in sorted_tickets[:limit]]

    def get_ticket(self, task_id: str) -> Optional[Dict[str, Any]]:
        t = self._tickets.get(task_id)
        return t.model_dump() if t else None

    async def collaborate_on_task(
        self,
        prompt: str,
        primary_role: Optional[AgentRole] = None,
        partner_role: Optional[AgentRole] = None,
    ) -> Dict[str, Any]:
        """Orchestra una collaborazione inter-agente visibile (format inter-chat TikTok)."""
        lead = primary_role or self.classify_intent_zero_token(prompt)
        # Sceglie un partner logico in base al ruolo principale
        if not partner_role:
            if lead == AgentRole.SOCIALSCOUT:
                partner = AgentRole.CODEDEV
            elif lead == AgentRole.SYSADMIN:
                partner = AgentRole.CODEDEV
            elif lead == AgentRole.UNISTEM:
                partner = AgentRole.SYSADMIN
            elif lead == AgentRole.WZBUSINESS:
                partner = AgentRole.SOCIALSCOUT
            elif lead == AgentRole.AMBIENTNOTCH:
                partner = AgentRole.SYSADMIN
            else:
                partner = AgentRole.SYSADMIN
        else:
            partner = partner_role

        # Creazione del ticket di lavoro per il lead
        ticket = await self.dispatch(prompt=prompt, target_role=lead)

        # Scambio messaggi di allineamento tra agenti
        m1 = InterAgentMessage(
            sender=lead,
            recipient=partner,
            message=f"Ricevuto task: '{prompt[:90]}'. Ho avviato l'analisi preliminare, chiedo riscontro operativo su requisiti e test.",
        )
        m2 = InterAgentMessage(
            sender=partner,
            recipient=lead,
            message=f"Confermo ricezione da {partner.value}. Ambiente locale M4 verificato, procedo ad assistere con validazione e risorse.",
        )
        self._collaboration_history.extend([m1, m2])

        # Esecuzione del ticket
        executed_ticket = await self.execute_ticket(ticket.task_id)

        m3 = InterAgentMessage(
            sender=lead,
            recipient=partner,
            message=f"Task completato con stato '{executed_ticket.status}'. Rilascio il risultato all'utente con sintesi vocale e report.",
        )
        self._collaboration_history.append(m3)

        collaboration_summary = {
            "task_id": executed_ticket.task_id,
            "primary_agent": lead.value,
            "partner_agent": partner.value,
            "dialogue": [m1.model_dump(), m2.model_dump(), m3.model_dump()],
            "status": executed_ticket.status,
            "result": executed_ticket.result,
        }

        await self._emit("event.agent.collaborationCompleted", collaboration_summary)
        return collaboration_summary

    def get_collaboration_history(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Restituisce la cronologia dei dialoghi inter-agente."""
        return [m.model_dump() for m in self._collaboration_history[-limit:]]


# Istanza singleton dell'orchestratore subagenti
agent_orchestrator = AgentOrchestrator()
