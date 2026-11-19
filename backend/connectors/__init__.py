"""Connettori esterni per JARVIS / JLauncherOS (Apple Calendar & ESSE3 UniBa)."""

from .apple_calendar import AppleCalendarConnector, apple_calendar
from .esse3_client import Esse3Client, esse3_client

__all__ = [
    "AppleCalendarConnector",
    "Esse3Client",
    "apple_calendar",
    "esse3_client",
]
