"""Utility di rete sicure per le chiamate HTTP/HTTPS uscenti dal daemon JLauncherOS."""

from typing import Any, Optional
import urllib.parse
import urllib.request


def safe_urlopen(
    url_or_req: Any,
    timeout: Optional[float] = 10.0,
) -> Any:
    """Esegue urllib.request.urlopen consentendo esclusivamente schemi http/https (Bandit B310)."""
    target_url = (
        url_or_req.full_url
        if isinstance(url_or_req, urllib.request.Request)
        else str(url_or_req)
    )
    scheme = urllib.parse.urlparse(target_url).scheme.lower()
    if scheme not in ("http", "https"):
        raise ValueError(f"Schema URL non consentito per safe_urlopen: '{scheme}'")
    # nosec B310: schema verificato esplicitamente su http/https subito sopra
    return urllib.request.urlopen(url_or_req, timeout=timeout)  # nosec B310
