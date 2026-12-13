"""Router JSON-RPC 2.0 modulare a namespace per il demone JARVIS.

Gestisce validazione JSON-RPC 2.0, autenticazione di sessione con JLAUNCHER_IPC_SECRET
e dispatch estensibile verso handler registrati per dominio in `core/handlers/`.
"""

import asyncio
import hmac
import inspect
import json
import logging
import time
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

from pydantic import BaseModel, ValidationError

from core.agent_org import agent_orchestrator
from core.handlers import DEFAULT_NAMESPACES
from core.handlers.common import (
    AUTHENTICATION_FAILURE,
    DISK_ACCESS_DENIED,
    INTERNAL_ERROR,
    INVALID_PARAMS,
    INVALID_REQUEST,
    LLM_CONTEXT_OVERFLOW,
    METHOD_NOT_FOUND,
    MIC_PERMISSION_DENIED,
    PARSE_ERROR,
    SIDECAR_BUSY,
    HandlerFn,
    InvalidParamsError,
    JsonRpcError,
    JsonRpcErrorResponse,
    JsonRpcNotification,
    JsonRpcRequest,
    JsonRpcResponse,
)
from core.voice_engine import voice_engine

logger = logging.getLogger("jlauncheros.router")


class HandshakeParams(BaseModel):
    """Parametri per il metodo system.handshake."""

    auth_token: str
    client_version: Optional[str] = "1.0.0"


class IPCRouter:
    """Router centrale modulare per il dispatch e l'autenticazione JSON-RPC 2.0."""

    def __init__(
        self,
        expected_auth_token: str = "",
        allow_empty_token: bool = False,
    ) -> None:
        self.expected_auth_token: str = expected_auth_token
        self.allow_empty_token: bool = allow_empty_token
        # Istanza JarvisBridge collegata dal lifecycle; None = bridge spento.
        self.jarvis_bridge: Any = None
        self.start_time: float = time.time()
        self.active_focus_mode: str = "NORMAL"
        self._broadcaster: Optional[Callable[[str, Dict[str, Any]], Any]] = None
        self._handlers: Dict[str, HandlerFn] = {}
        self._namespaces: Dict[str, Dict[str, HandlerFn]] = {}
        self._bg_tasks: Set[asyncio.Task[Any]] = set()

        for ns, mapping in DEFAULT_NAMESPACES.items():
            self.register_namespace(ns, mapping)

    def register_handler(self, method: str, handler: HandlerFn) -> None:
        """Registra un singolo metodo JSON-RPC nel dispatcher."""
        self._handlers[method] = handler

    def register_namespace(self, namespace: str, handlers: Dict[str, HandlerFn]) -> None:
        """Registra un gruppo di handler associato a un namespace logico."""
        self._namespaces[namespace] = dict(handlers)
        for method_name, fn in handlers.items():
            self._handlers[method_name] = fn

    def list_methods(self) -> List[str]:
        """Ritorna la lista ordinata dei metodi JSON-RPC registrati."""
        return sorted(self._handlers.keys())

    def list_namespaces(self) -> List[str]:
        """Ritorna i namespace registrati nel router."""
        return sorted(self._namespaces.keys())

    def set_broadcaster(self, broadcaster: Callable[[str, Dict[str, Any]], Any]) -> None:
        """Imposta il callback per il push broadcast su WebSocket verso tutti i client autenticati."""
        self._broadcaster = broadcaster
        voice_engine.set_broadcaster(broadcaster)
        agent_orchestrator.set_event_emitter(self._emit_event)

    async def _emit_event(self, method: str, params: Dict[str, Any]) -> None:
        """Invia un evento push asincrono tramite il broadcaster registrato."""
        if self._broadcaster:
            try:
                if inspect.iscoroutinefunction(self._broadcaster):
                    await self._broadcaster(method, params)
                else:
                    self._broadcaster(method, params)
            except Exception as exc:
                logger.error("Errore durante l'emissione dell'evento push %s: %s", method, exc, exc_info=True)

    def schedule_event(self, method: str, params: Optional[Dict[str, Any]] = None) -> None:
        """Schedula un push broadcast dopo la risposta RPC corrente senza alterare l'ordine FIFO."""
        if not self._broadcaster:
            return
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        payload = params or {}

        async def _emit_next_tick() -> None:
            await asyncio.sleep(0)
            await self._emit_event(method, payload)

        task = loop.create_task(_emit_next_tick())
        self._bg_tasks.add(task)
        task.add_done_callback(self._bg_tasks.discard)

    async def shutdown_tasks(self) -> None:
        """Cancella ordinatamente eventuali task di notifica pendenti."""
        if not self._bg_tasks:
            return
        pending = list(self._bg_tasks)
        for t in pending:
            t.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
        self._bg_tasks.clear()

    def set_auth_token(self, token: str) -> None:
        """Aggiorna il token di autenticazione atteso."""
        self.expected_auth_token = token

    async def dispatch(self, raw_message: str, is_authenticated: bool) -> Tuple[Optional[str], bool]:
        """Elabora un messaggio grezzo in arrivo sul WebSocket.

        Ritorna una tupla: (risposta_json_str, appena_autenticato).
        """
        # 1. Parsing JSON grezzo
        try:
            data = json.loads(raw_message)
        except json.JSONDecodeError as exc:
            logger.warning("Ricevuto payload JSON non valido: %s", exc)
            err_resp = JsonRpcErrorResponse(
                id=None,
                error=JsonRpcError(code=PARSE_ERROR, message="Parse error: invalid JSON payload"),
            )
            return err_resp.model_dump_json(), False

        # Verifica preliminare che il payload sia un dict
        if not isinstance(data, dict):
            err_resp = JsonRpcErrorResponse(
                id=None,
                error=JsonRpcError(code=INVALID_REQUEST, message="Invalid Request: payload must be a JSON object"),
            )
            return err_resp.model_dump_json(), False

        req_id = data.get("id")

        # 2. Validazione struttura JSON-RPC 2.0
        try:
            request = JsonRpcRequest.model_validate(data)
        except ValidationError as val_err:
            logger.warning("Payload non conforme a JSON-RPC 2.0: %s", val_err)
            err_resp = JsonRpcErrorResponse(
                id=req_id,
                error=JsonRpcError(code=INVALID_REQUEST, message=f"Invalid Request: {val_err}"),
            )
            return err_resp.model_dump_json(), False

        # 3. Gestione Handshake di Autenticazione
        if request.method == "system.handshake":
            try:
                params = HandshakeParams.model_validate(request.params or {})
            except ValidationError as param_err:
                err_resp = JsonRpcErrorResponse(
                    id=request.id,
                    error=JsonRpcError(code=INVALID_PARAMS, message=f"Invalid params: {param_err}"),
                )
                return err_resp.model_dump_json(), False

            # Verifica corrispondenza token di sessione
            token_ok = bool(self.expected_auth_token) and hmac.compare_digest(
                params.auth_token, self.expected_auth_token
            )
            if not token_ok and not (self.allow_empty_token and not self.expected_auth_token):
                logger.warning("Tentativo di handshake fallito con auth_token non corrispondente.")
                err_resp = JsonRpcErrorResponse(
                    id=request.id,
                    error=JsonRpcError(
                        code=AUTHENTICATION_FAILURE,
                        message="Authentication Failure: Invalid session secret",
                    ),
                )
                return err_resp.model_dump_json(), False

            # Handshake completato con successo
            uptime = round(time.time() - self.start_time, 2)
            res = JsonRpcResponse(
                id=request.id,
                result={
                    "status": "authenticated",
                    "daemon_uptime_seconds": uptime,
                    "system_mode": self.active_focus_mode,
                },
            )
            logger.info("Client autenticato con successo tramite system.handshake.")
            return res.model_dump_json(), True

        # 4. Controllo Accesso: se non autenticato, rifiuto immediato
        if not is_authenticated:
            logger.warning(
                "Rifiutata invocazione del metodo '%s' da client non autenticato.",
                request.method,
            )
            err_resp = JsonRpcErrorResponse(
                id=request.id,
                error=JsonRpcError(
                    code=AUTHENTICATION_FAILURE,
                    message="Authentication Failure: Session not authenticated. Call system.handshake first.",
                ),
            )
            return err_resp.model_dump_json(), False

        # 5. Routing Modulare dei Metodi Autenticati
        handler = self._handlers.get(request.method)
        if handler is None:
            logger.warning("Metodo richiesto non registrato: %s", request.method)
            err_resp = JsonRpcErrorResponse(
                id=request.id,
                error=JsonRpcError(
                    code=METHOD_NOT_FOUND,
                    message=f"Method not found: '{request.method}'",
                ),
            )
            return err_resp.model_dump_json(), False

        try:
            result = await handler(self, request.params or {})
            res = JsonRpcResponse(id=request.id, result=result)
            return res.model_dump_json(), False
        except InvalidParamsError as val_err:
            err_resp = JsonRpcErrorResponse(
                id=request.id,
                error=JsonRpcError(code=INVALID_PARAMS, message=str(val_err)),
            )
            return err_resp.model_dump_json(), False
        except Exception as exc:
            logger.error("Errore interno durante l'esecuzione di '%s': %s", request.method, exc, exc_info=True)
            err_resp = JsonRpcErrorResponse(
                id=request.id,
                error=JsonRpcError(code=INTERNAL_ERROR, message=f"Internal error: {exc}"),
            )
            return err_resp.model_dump_json(), False
