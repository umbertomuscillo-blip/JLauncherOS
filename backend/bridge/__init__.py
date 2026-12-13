"""Bridge esterno Jarvis <-> JLauncherOS.

Package separato da ``core`` per evitare che l'import del validatore carichi
router, handler e dipendenze hardware del daemon.
"""

from .jarvis_bridge import IntentError, IntentLedger, JarvisBridge, parse_intent

__all__ = ["IntentError", "IntentLedger", "JarvisBridge", "parse_intent"]
