"""Registry centrale dei namespace di handler JSON-RPC 2.0 per JLauncherOS."""

from typing import Dict

from .agent_social_wz_handlers import AGENT_SOCIAL_WZ_HANDLERS
from .bridge_handlers import BRIDGE_HANDLERS
from .common import HandlerFn
from .iot_handlers import IOT_HANDLERS
from .memory_handlers import MEMORY_HANDLERS
from .prompterrr_handlers import PROMPTERRR_HANDLERS
from .system_handlers import SYSTEM_HANDLERS
from .voice_shelf_spaces_handlers import VOICE_SHELF_SPACES_HANDLERS

DEFAULT_NAMESPACES: Dict[str, Dict[str, HandlerFn]] = {
    "system": SYSTEM_HANDLERS,
    "memory": MEMORY_HANDLERS,
    "prompterrr": PROMPTERRR_HANDLERS,
    "voice_shelf_spaces": VOICE_SHELF_SPACES_HANDLERS,
    "agent_social_wz": AGENT_SOCIAL_WZ_HANDLERS,
    "iot": IOT_HANDLERS,
    "bridge": BRIDGE_HANDLERS,
}
