"""Protocollo binario BLE per centraline LED Shenzhen Bojia / MohuanLED (BJ_LED_M 0x69 0x96)."""

from typing import Dict


class BojiaProtocol:
    """Motore di serializzazione dei frame di comando BLE per controller Bojia / Mohuan."""

    MAGIC_BJ_1: int = 0x69
    MAGIC_BJ_2: int = 0x96

    HEADER_7E: int = 0x7E
    FOOTER_EF: int = 0xEF

    VARIANTS = [
        "bj_led_m",
        "standard",
        "elk_type",
        "simple_rgb",
        "compact_7",
    ]

    @classmethod
    def clamp_byte(cls, val: int) -> int:
        """Limita un valore intero nell'intervallo 0-255."""
        return max(0, min(255, int(val)))

    @classmethod
    def clamp_percent(cls, val: int) -> int:
        """Limita un valore percentuale nell'intervallo 0-100."""
        return max(0, min(100, int(val)))

    @classmethod
    def rgb_frame(cls, r: int, g: int, b: int, variant: str = "bj_led_m") -> bytearray:
        """Genera il pacchetto per impostare un colore RGB arbitrario."""
        r_b = cls.clamp_byte(r)
        g_b = cls.clamp_byte(g)
        b_b = cls.clamp_byte(b)

        if variant == "bj_led_m":
            return bytearray([cls.MAGIC_BJ_1, cls.MAGIC_BJ_2, 0x05, 0x02, r_b, g_b, b_b])
        if variant == "standard":
            return bytearray([cls.HEADER_7E, 0x07, 0x05, 0x03, r_b, g_b, b_b, 0x00, cls.FOOTER_EF])
        if variant == "elk_type":
            return bytearray([cls.HEADER_7E, 0x00, 0x05, 0x03, r_b, g_b, b_b, 0x00, cls.FOOTER_EF])
        if variant == "simple_rgb":
            return bytearray([cls.HEADER_7E, 0x00, 0x01, r_b, g_b, b_b, 0x00, cls.FOOTER_EF])
        if variant == "compact_7":
            return bytearray([cls.HEADER_7E, 0x04, 0x05, r_b, g_b, b_b, cls.FOOTER_EF])
        raise ValueError(f"Variante protocollo sconosciuta: {variant}. Valide: {cls.VARIANTS}")

    @classmethod
    def power_frame(cls, on: bool, variant: str = "bj_led_m") -> bytearray:
        """Genera il frame di accensione (True) o spegnimento (False)."""
        if variant == "bj_led_m":
            return bytearray([cls.MAGIC_BJ_1, cls.MAGIC_BJ_2, 0x02, 0x01, 0x01 if on else 0x00])
        if variant in ("standard", "elk_type"):
            state = 0x01 if on else 0x00
            sub = 0xF0 if on else 0x00
            return bytearray([cls.HEADER_7E, 0x04, 0x04, sub, 0x00, state, 0xFF, 0x00, cls.FOOTER_EF])
        if variant == "compact_7":
            state = 0x01 if on else 0x00
            return bytearray([cls.HEADER_7E, 0x04, 0x04, state, 0x00, 0x00, 0x01, cls.FOOTER_EF])
        state = 0x01 if on else 0x00
        return bytearray([cls.HEADER_7E, 0x00, 0x04, 0xF0 if on else 0x00, 0x00, state, 0xFF, 0x00, cls.FOOTER_EF])

    @classmethod
    def wake_frame_bj(cls) -> bytearray:
        """Pacchetto esteso di risveglio per chip BJ_LED_M."""
        return bytearray([cls.MAGIC_BJ_1, cls.MAGIC_BJ_2, 0x06, 0x01, 0x01, 0xFF, 0xFF, 0xFF, 0x7F])

    @classmethod
    def brightness_frame(cls, level: int, variant: str = "bj_led_m") -> bytearray:
        """Imposta la luminosità (0-100%)."""
        lvl = cls.clamp_percent(level)
        if variant == "bj_led_m":
            return bytearray([cls.MAGIC_BJ_1, cls.MAGIC_BJ_2, 0x06, 0x01, lvl])
        if variant == "compact_7":
            return bytearray([cls.HEADER_7E, 0x04, 0x01, lvl, 0x00, cls.FOOTER_EF])
        return bytearray([cls.HEADER_7E, 0x04, 0x01, lvl, 0x00, 0x00, 0x00, cls.FOOTER_EF])

    @classmethod
    def mode_frame(cls, mode: int, speed: int = 5, variant: str = "bj_led_m") -> bytearray:
        """Imposta un effetto dinamico interno."""
        m_b = cls.clamp_byte(mode)
        s_b = cls.clamp_byte(speed)
        if variant == "bj_led_m":
            return bytearray([cls.MAGIC_BJ_1, cls.MAGIC_BJ_2, 0x03, 0x04, m_b, s_b])
        return bytearray([cls.HEADER_7E, 0x05, 0x03, m_b, s_b, 0x00, cls.FOOTER_EF])

    @classmethod
    def get_probe_frames(cls, r: int, g: int, b: int) -> Dict[str, bytearray]:
        """Restituisce tutte le varianti di frame per una tupla RGB."""
        return {var: cls.rgb_frame(r, g, b, variant=var) for var in cls.VARIANTS}

    @staticmethod
    def hex_dump(data: bytes | bytearray) -> str:
        """Formatta un frame in stringa esadecimale leggibile."""
        return ":".join(f"{b:02X}" for b in data)
