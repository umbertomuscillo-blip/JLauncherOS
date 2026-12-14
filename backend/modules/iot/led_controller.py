"""Controller asincrono CoreBluetooth / BLE per striscia LED Bojia BJ_LED_M su Apple Silicon M4."""

import asyncio
import json
import logging
import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from bleak import BleakClient
from bleak.backends.characteristic import BleakGATTCharacteristic

from .bojia_protocol import BojiaProtocol

logger = logging.getLogger("jlauncheros.iot.led")

CONFIG_FILE = Path(__file__).resolve().parent / ".bojia_config.json"
CALIBRATION_FILE = Path(__file__).resolve().parent / ".bojia_calibration.json"

DEFAULT_CALIBRATION: Dict[str, Any] = {
    "gains": [1.0, 0.72, 0.80],
    "gamma": [1.0, 1.0, 1.0],
    "samples": [],
}


def load_color_calibration() -> Dict[str, Any]:
    """Carica i parametri di calibrazione RGB da `.bojia_calibration.json`."""
    data = DEFAULT_CALIBRATION.copy()
    if not CALIBRATION_FILE.exists():
        return data
    try:
        parsed = json.loads(CALIBRATION_FILE.read_text(encoding="utf-8"))
        if isinstance(parsed, dict):
            data.update(parsed)
    except Exception as exc:
        logger.error("Errore lettura calibrazione Bojia %s: %s", CALIBRATION_FILE, exc, exc_info=True)
    return data


def save_color_calibration(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Salva i parametri di calibrazione RGB su disco."""
    current = load_color_calibration()
    current.update(payload)
    if "PYTEST_CURRENT_TEST" not in os.environ:
        try:
            CALIBRATION_FILE.write_text(json.dumps(current, indent=2), encoding="utf-8")
        except Exception as exc:
            logger.error("Errore salvataggio calibrazione Bojia: %s", exc, exc_info=True)
    return current


def apply_color_calibration(r: int, g: int, b: int, cal: Dict[str, Any]) -> Tuple[int, int, int]:
    """Applica calibrazione RGB: interpolazione IDW sui campioni se presenti, altrimenti gains+gamma."""
    samples = cal.get("samples") or []
    if samples and (r > 0 or g > 0 or b > 0):
        # Separa luminosità (max) dalla cromaticità normalizzata così il Bass Pulse mantiene la tinta esatta
        peak = max(r, g, b)
        nr, ng, nb = (r / peak) * 255.0, (g / peak) * 255.0, (b / peak) * 255.0

        num_r = num_g = num_b = w_sum = 0.0
        for s in samples:
            tgt = s.get("target")
            led = s.get("led")
            if not (isinstance(tgt, list) and isinstance(led, list) and len(tgt) == 3 and len(led) == 3):
                continue
            t_peak = max(tgt[0], tgt[1], tgt[2], 1)
            tr, tg, tb = (tgt[0] / t_peak) * 255.0, (tgt[1] / t_peak) * 255.0, (tgt[2] / t_peak) * 255.0
            dist_sq = (nr - tr) ** 2 + (ng - tg) ** 2 + (nb - tb) ** 2
            if dist_sq < 4.0:
                scale = peak / 255.0
                return (
                    BojiaProtocol.clamp_byte(int(led[0] * scale)),
                    BojiaProtocol.clamp_byte(int(led[1] * scale)),
                    BojiaProtocol.clamp_byte(int(led[2] * scale)),
                )
            w = 1.0 / (dist_sq ** 1.5 + 1e-6)
            num_r += w * led[0]
            num_g += w * led[1]
            num_b += w * led[2]
            w_sum += w

        if w_sum > 0.0:
            scale = peak / 255.0
            return (
                BojiaProtocol.clamp_byte(int((num_r / w_sum) * scale)),
                BojiaProtocol.clamp_byte(int((num_g / w_sum) * scale)),
                BojiaProtocol.clamp_byte(int((num_b / w_sum) * scale)),
            )

    gains = cal.get("gains", [1.0, 0.72, 0.80])
    gamma = cal.get("gamma", [1.0, 1.0, 1.0])
    out = []
    for val, gn, gm in zip((r, g, b), gains, gamma):
        norm = max(0.0, min(1.0, val / 255.0))
        mapped = (norm ** float(gm)) * float(gn) * 255.0
        out.append(BojiaProtocol.clamp_byte(int(round(mapped))))
    return out[0], out[1], out[2]

# Clamp minimo di sicurezza in millisecondi per non saturare bluetoothd su macOS
MIN_SAFE_DELAY_MS: int = 40

DEFAULT_CONFIG: Dict[str, Any] = {
    "device_uuid": "7D0E3C2E-3922-EF14-C972-087B01A81F89",
    "device_name": "BJ_LED_M",
    "write_char_uuid": "0000ee02-0000-1000-8000-00805f9b34fb",
    "char_supports_write_no_resp": True,
    "protocol_variant": "bj_led_m",
    "min_delay_ms": MIN_SAFE_DELAY_MS,
}


def clamp_ble_delay_ms(delay_ms: int) -> int:
    """Applica il clamp minimo assoluto a 40ms (~25Hz) per macOS CoreBluetooth."""
    return max(MIN_SAFE_DELAY_MS, int(delay_ms))


def load_bojia_config() -> Dict[str, Any]:
    """Carica la configurazione BLE persistente da `.bojia_config.json`."""
    merged = DEFAULT_CONFIG.copy()
    if not CONFIG_FILE.exists():
        return merged
    try:
        data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            merged.update(data)
    except Exception as exc:
        logger.error("Errore lettura configurazione Bojia %s: %s", CONFIG_FILE, exc, exc_info=True)
    merged["min_delay_ms"] = clamp_ble_delay_ms(int(merged.get("min_delay_ms", MIN_SAFE_DELAY_MS)))
    return merged


def save_bojia_config(updates: Dict[str, Any]) -> Dict[str, Any]:
    """Aggiorna `.bojia_config.json` preservando i campi esistenti (skipped in pytest)."""
    current = load_bojia_config()
    current.update(updates)
    current["min_delay_ms"] = clamp_ble_delay_ms(int(current.get("min_delay_ms", MIN_SAFE_DELAY_MS)))
    if "PYTEST_CURRENT_TEST" not in os.environ:
        try:
            CONFIG_FILE.write_text(json.dumps(current, indent=2), encoding="utf-8")
        except Exception as exc:
            logger.error("Errore salvataggio configurazione Bojia %s: %s", CONFIG_FILE, exc, exc_info=True)
    return current


class BojiaLedStrip:
    """Controller BLE asincrono ottimizzato per macOS CoreBluetooth (write-without-response)."""

    def __init__(
        self,
        device_uuid: Optional[str] = None,
        write_char_uuid: Optional[str] = None,
        protocol_variant: Optional[str] = None,
    ) -> None:
        config = load_bojia_config()
        self.device_uuid: Optional[str] = device_uuid or config.get("device_uuid")
        self.device_name: str = str(config.get("device_name") or "BJ_LED_M")
        self.write_char_uuid: Optional[str] = write_char_uuid or config.get("write_char_uuid")
        self.protocol_variant: str = str(protocol_variant or config.get("protocol_variant", "bj_led_m"))
        self._supports_write_no_resp: bool = bool(config.get("char_supports_write_no_resp", True))
        self.min_delay_ms: int = clamp_ble_delay_ms(int(config.get("min_delay_ms", MIN_SAFE_DELAY_MS)))

        self.client: Optional[BleakClient] = None
        self._target_char: Optional[BleakGATTCharacteristic] = None
        self._power: bool = False
        self._current_rgb: Tuple[int, int, int] = (255, 85, 0)
        self._brightness: int = 100
        self._active_mode: Optional[int] = None
        self._last_tx_ts: float = 0.0
        self._tx_lock = asyncio.Lock()
        self._last_frame_hex: str = ""
        self._tx_history: List[Tuple[str, bool]] = []

    def _is_test_mode(self) -> bool:
        return "PYTEST_CURRENT_TEST" in os.environ

    async def connect(self, timeout: float = 10.0) -> bool:
        """Stabilisce la connessione BLE con timeout esplicito."""
        if not self.device_uuid:
            raise ValueError("UUID dispositivo Bojia mancante in .bojia_config.json.")

        if self._is_test_mode():
            return True

        self.client = BleakClient(self.device_uuid, timeout=timeout)
        await asyncio.wait_for(self.client.connect(), timeout=timeout)

        if not self.client.is_connected:
            raise ConnectionError(f"Impossibile connettersi al dispositivo BLE {self.device_uuid}")

        await self._resolve_write_characteristic()
        return True

    async def _resolve_write_characteristic(self) -> None:
        if not self.client:
            return

        selected_char: Optional[BleakGATTCharacteristic] = None
        if self.write_char_uuid:
            for service in self.client.services:
                for char in service.characteristics:
                    if char.uuid.lower() == self.write_char_uuid.lower():
                        selected_char = char
                        break
                if selected_char:
                    break

        if not selected_char:
            for service in self.client.services:
                for char in service.characteristics:
                    can_no_resp = "write-without-response" in char.properties
                    can_resp = "write" in char.properties
                    char_lower = char.uuid.lower()
                    if (can_no_resp or can_resp) and any(
                        k in char_lower for k in ("ee02", "ffe1", "fff3", "ffd9", "fff4")
                    ):
                        selected_char = char
                        break
                    if (can_no_resp or can_resp) and not selected_char:
                        selected_char = char

        if not selected_char:
            raise RuntimeError(f"Nessuna caratteristica GATT scrivibile per {self.device_uuid}")

        self._target_char = selected_char
        self.write_char_uuid = selected_char.uuid
        self._supports_write_no_resp = "write-without-response" in selected_char.properties

        save_bojia_config({
            "device_uuid": self.device_uuid,
            "write_char_uuid": self.write_char_uuid,
            "char_supports_write_no_resp": self._supports_write_no_resp,
            "protocol_variant": self.protocol_variant,
        })

    async def send_raw_frame(self, frame: bytearray | bytes, enforce_delay: bool = True) -> bool:
        """Invia un frame BLE garantendo il clamp 40ms e `response=False` quando supportato."""
        use_response = not self._supports_write_no_resp
        frame_bytes = bytes(frame)

        async with self._tx_lock:
            if enforce_delay and self._last_tx_ts > 0.0:
                min_interval_sec = self.min_delay_ms / 1000.0
                elapsed = time.monotonic() - self._last_tx_ts
                if elapsed < min_interval_sec and not self._is_test_mode():
                    await asyncio.sleep(min_interval_sec - elapsed)

            self._last_tx_ts = time.monotonic()
            self._last_frame_hex = BojiaProtocol.hex_dump(frame_bytes)

            if self._is_test_mode():
                self._tx_history.append((self._last_frame_hex, use_response))
                if len(self._tx_history) > 128:
                    self._tx_history = self._tx_history[-64:]
                return True

            if not self.client or not self.client.is_connected:
                connected = await self.connect(timeout=6.0)
                if not connected:
                    raise ConnectionError("Dispositivo BLE non connesso.")

            assert self.client is not None and self.write_char_uuid is not None
            await self.client.write_gatt_char(
                self.write_char_uuid,
                frame_bytes,
                response=use_response,
            )
            return True

    async def turn_on(self) -> bool:
        """Accende la striscia LED e ripristina il colore corrente."""
        frame = BojiaProtocol.power_frame(True, variant=self.protocol_variant)
        await self.send_raw_frame(frame)
        self._power = True
        if self.protocol_variant == "bj_led_m":
            await self.send_raw_frame(BojiaProtocol.wake_frame_bj())
            r, g, b = self._current_rgb
            await self.set_color(r, g, b)
        return True

    async def turn_off(self) -> bool:
        """Spegne la striscia LED."""
        frame = BojiaProtocol.power_frame(False, variant=self.protocol_variant)
        await self.send_raw_frame(frame)
        self._power = False
        return True

    async def set_color(self, r: int, g: int, b: int, raw: bool = False) -> bool:
        """Imposta il colore RGB (scalando sulla luminosità e applicando la calibrazione)."""
        r_c = BojiaProtocol.clamp_byte(r)
        g_c = BojiaProtocol.clamp_byte(g)
        b_c = BojiaProtocol.clamp_byte(b)
        self._current_rgb = (r_c, g_c, b_c)

        r_out, g_out, b_out = r_c, g_c, b_c
        if not raw:
            if self.protocol_variant == "bj_led_m" and self._brightness < 100:
                r_out = int(r_c * self._brightness / 100)
                g_out = int(g_c * self._brightness / 100)
                b_out = int(b_c * self._brightness / 100)
            cal = getattr(self, "_calibration", None) or load_color_calibration()
            self._calibration = cal
            r_out, g_out, b_out = apply_color_calibration(r_out, g_out, b_out, cal)

        frame = BojiaProtocol.rgb_frame(r_out, g_out, b_out, variant=self.protocol_variant)
        res = await self.send_raw_frame(frame)
        if r_out > 0 or g_out > 0 or b_out > 0:
            self._power = True
        return res

    async def set_brightness(self, level: int) -> bool:
        """Imposta la luminosità (1-100%)."""
        self._brightness = max(1, min(100, int(level)))
        frame = BojiaProtocol.brightness_frame(self._brightness, variant=self.protocol_variant)
        await self.send_raw_frame(frame)
        if self.protocol_variant == "bj_led_m":
            r, g, b = self._current_rgb
            return await self.set_color(r, g, b)
        return True

    async def set_mode(self, mode: int, speed: int = 5) -> bool:
        """Imposta un effetto hardware interno sul controller Bojia."""
        self._active_mode = BojiaProtocol.clamp_byte(mode)
        frame = BojiaProtocol.mode_frame(self._active_mode, speed=speed, variant=self.protocol_variant)
        self._power = True
        return await self.send_raw_frame(frame)

    async def disconnect(self, timeout: float = 1.0) -> None:
        """Disconnette il client BLE entro il budget di teardown (< 1.0s)."""
        if self._is_test_mode():
            self.client = None
            return
        if self.client is not None:
            try:
                if self.client.is_connected:
                    await asyncio.wait_for(self.client.disconnect(), timeout=timeout)
            except Exception as exc:
                logger.error("Errore durante la disconnessione BLE Bojia: %s", exc, exc_info=True)
            finally:
                self.client = None


class BojiaLedService:
    """Service layer JLauncherOS attorno a BojiaLedStrip con fallback sicuro."""

    def __init__(self) -> None:
        self.strip = BojiaLedStrip()
        self.last_error: Optional[str] = None
        self.audio_sync_active: bool = False
        self.audio_mode: str = "bass_pulse"
        self.focus_preset: str = "NORMAL"

    async def set_power(self, on: bool) -> Dict[str, Any]:
        try:
            if on:
                await self.strip.turn_on()
            else:
                await self.strip.turn_off()
            self.last_error = None
            return self.get_status()
        except Exception as exc:
            self.last_error = str(exc)
            logger.error("Errore BojiaLedService.set_power(%s): %s", on, exc, exc_info=True)
            return self.get_status()

    async def set_color(
        self,
        r: int,
        g: int,
        b: int,
        brightness: Optional[int] = None,
        raw: bool = False,
    ) -> Dict[str, Any]:
        try:
            if brightness is not None:
                self.strip._brightness = max(1, min(100, int(brightness)))
            await self.strip.set_color(r, g, b, raw=raw)
            self.last_error = None
            return self.get_status()
        except Exception as exc:
            self.last_error = str(exc)
            logger.error("Errore BojiaLedService.set_color(%s,%s,%s): %s", r, g, b, exc, exc_info=True)
            return self.get_status()

    def reload_calibration(self) -> Dict[str, Any]:
        cal = load_color_calibration()
        self.strip._calibration = cal
        return cal

    async def set_brightness(self, level: int) -> Dict[str, Any]:
        try:
            await self.strip.set_brightness(level)
            self.last_error = None
            return self.get_status()
        except Exception as exc:
            self.last_error = str(exc)
            logger.error("Errore BojiaLedService.set_brightness(%s): %s", level, exc, exc_info=True)
            return self.get_status()

    async def set_mode(self, mode: int, speed: int = 5) -> Dict[str, Any]:
        try:
            await self.strip.set_mode(mode, speed=speed)
            self.last_error = None
            return self.get_status()
        except Exception as exc:
            self.last_error = str(exc)
            logger.error("Errore BojiaLedService.set_mode(%s): %s", mode, exc, exc_info=True)
            return self.get_status()

    async def apply_focus_mode(self, mode: str) -> Dict[str, Any]:
        """Sincronizza automaticamente l'illuminazione ambientale con FocusManager."""
        self.focus_preset = mode
        if mode == "STUDY":
            return await self.set_color(255, 228, 196, brightness=85)
        if mode == "DEEP_WORK":
            return await self.set_color(255, 160, 72, brightness=65)
        return await self.set_color(231, 135, 56, brightness=100)

    def apply_focus_mode_sync(self, mode: str) -> None:
        """Hook sicuro invocabile da callback sincroni di FocusManager."""
        self.focus_preset = mode
        if mode == "STUDY":
            rgb, bri = (255, 228, 196), 85
        elif mode == "DEEP_WORK":
            rgb, bri = (255, 160, 72), 65
        else:
            rgb, bri = (231, 135, 56), 100

        self.strip._current_rgb = rgb
        self.strip._brightness = bri
        self.strip._power = True

        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return

        if "PYTEST_CURRENT_TEST" in os.environ:
            return

        task = loop.create_task(self.apply_focus_mode(mode))
        task.add_done_callback(lambda t: t.exception() if not t.cancelled() else None)

    async def disconnect(self, timeout: float = 1.0) -> None:
        await self.strip.disconnect(timeout=timeout)

    def get_status(self) -> Dict[str, Any]:
        is_connected = bool(self.strip.client and getattr(self.strip.client, "is_connected", False))
        return {
            "connected": is_connected,
            "simulated": "PYTEST_CURRENT_TEST" in os.environ,
            "device_name": self.strip.device_name,
            "device_uuid": self.strip.device_uuid,
            "write_char_uuid": self.strip.write_char_uuid,
            "write_no_response": self.strip._supports_write_no_resp,
            "min_delay_ms": self.strip.min_delay_ms,
            "power": self.strip._power,
            "rgb": list(self.strip._current_rgb),
            "brightness": self.strip._brightness,
            "mode": self.strip._active_mode,
            "focus_preset": self.focus_preset,
            "audio_sync_active": self.audio_sync_active,
            "audio_mode": self.audio_mode,
            "last_frame_hex": self.strip._last_frame_hex,
            "last_error": self.last_error,
        }


led_service = BojiaLedService()
