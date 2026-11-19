"""Shared JSON-RPC types, constants, and validation helpers for modular IPC handlers."""

from typing import Any, Awaitable, Callable, Dict, List, Literal, Optional, Type, TypeVar, Union
from pydantic import BaseModel, ConfigDict, Field, ValidationError

# Codici di errore standard JSON-RPC 2.0
PARSE_ERROR = -32700
INVALID_REQUEST = -32600
METHOD_NOT_FOUND = -32601
INVALID_PARAMS = -32602
INTERNAL_ERROR = -32603

# Codici di errore proprietari JLauncherOS
SIDECAR_BUSY = -32001
MIC_PERMISSION_DENIED = -32002
DISK_ACCESS_DENIED = -32003
LLM_CONTEXT_OVERFLOW = -32004
AUTHENTICATION_FAILURE = -32005

HandlerFn = Callable[[Any, Dict[str, Any]], Awaitable[Any]]
TModel = TypeVar("TModel", bound=BaseModel)


class InvalidParamsError(Exception):
    """Sollevata quando i parametri JSON-RPC falliscono la validazione Pydantic o semantica."""


def parse_params(model_cls: Type[TModel], raw_params: Optional[Dict[str, Any]]) -> TModel:
    """Valida i parametri JSON-RPC con un modello Pydantic sollevando InvalidParamsError."""
    try:
        return model_cls.model_validate(raw_params or {})
    except ValidationError as exc:
        raise InvalidParamsError(f"Invalid params: {exc}") from exc


class JsonRpcError(BaseModel):
    """Oggetto errore conforme a JSON-RPC 2.0."""

    code: int
    message: str
    data: Optional[Any] = None


class JsonRpcRequest(BaseModel):
    """Richiesta JSON-RPC 2.0 inviata dal frontend React."""

    model_config = ConfigDict(extra="ignore")

    jsonrpc: Literal["2.0"] = "2.0"
    id: Union[str, int]
    method: str
    params: Optional[Dict[str, Any]] = Field(default_factory=dict)


class JsonRpcResponse(BaseModel):
    """Risposta di successo conforme a JSON-RPC 2.0."""

    jsonrpc: Literal["2.0"] = "2.0"
    id: Union[str, int]
    result: Any


class JsonRpcErrorResponse(BaseModel):
    """Risposta di errore conforme a JSON-RPC 2.0."""

    jsonrpc: Literal["2.0"] = "2.0"
    id: Optional[Union[str, int]] = None
    error: JsonRpcError


class JsonRpcNotification(BaseModel):
    """Notifica push asincrona conforme a JSON-RPC 2.0 (priva di campo id)."""

    jsonrpc: Literal["2.0"] = "2.0"
    method: str
    params: Optional[Dict[str, Any]] = Field(default_factory=dict)
