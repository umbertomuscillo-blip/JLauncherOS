"""Handler locali per risolvere le conferme del Jarvis Bridge.

Questi metodi vivono sul router IPC locale: li può chiamare solo un client
già autenticato con JLAUNCHER_IPC_SECRET (il frontend Tauri). L'agente
esterno non riceve quel secret e non ha una rotta verso questi metodi;
il suo unico ingresso è JarvisBridge.submit() tramite il trasporto dedicato.
"""

from typing import Any, Dict, Literal

from pydantic import BaseModel, ConfigDict

from .common import HandlerFn, InvalidParamsError, parse_params


class ResolveConfirmationParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    intent_id: str
    decision: Literal["approve", "reject"]


def _bridge(router: Any) -> Any:
    bridge = getattr(router, "jarvis_bridge", None)
    if bridge is None:
        raise InvalidParamsError(
            "Jarvis Bridge non abilitato (JLAUNCHER_BRIDGE_ENABLED=0)"
        )
    return bridge


async def handle_bridge_capabilities(router: Any, _raw: Dict[str, Any]) -> Any:
    return _bridge(router).capabilities()


async def handle_bridge_list_pending(router: Any, _raw: Dict[str, Any]) -> Any:
    return {"pending": await _bridge(router).ledger.list_pending()}


async def handle_bridge_resolve_confirmation(
    router: Any, raw_params: Dict[str, Any]
) -> Any:
    p = parse_params(ResolveConfirmationParams, raw_params)
    bridge = _bridge(router)
    if p.decision == "approve":
        result = await bridge.confirm(p.intent_id)
    else:
        result = await bridge.reject(p.intent_id)
    await router._emit_event(
        "event.bridge.confirmationResolved",
        {"id": p.intent_id, "decision": p.decision, "status": result["status"]},
    )
    return result


BRIDGE_HANDLERS: Dict[str, HandlerFn] = {
    "bridge.getCapabilities": handle_bridge_capabilities,
    "bridge.listPending": handle_bridge_list_pending,
    "bridge.resolveConfirmation": handle_bridge_resolve_confirmation,
}
