"""Motore DSP audio-reattivo in tempo reale (FFT 30-140Hz) per striscia Bojia BJ_LED_M."""

import asyncio
import logging
import os
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

import numpy as np
import sounddevice as sd

from .led_controller import BojiaLedService, led_service

logger = logging.getLogger("jlauncheros.iot.audio_sync")

SAMPLE_RATE: int = 22050
BLOCK_SIZE: int = 1024
MIN_BLE_INTERVAL: float = 0.045  # >= 45ms (>40ms CoreBluetooth clamp)

NEON_PALETTE: List[Tuple[int, int, int]] = [
    (255, 85, 0),
    (0, 255, 255),
    (136, 0, 255),
    (255, 0, 100),
    (0, 255, 100),
    (255, 220, 0),
    (0, 136, 255),
]

VALID_AUDIO_MODES = ("white_flash", "bass_pulse", "neon_jump", "rgb_spectrum", "bass_strobe")


class AudioReactiveEngine:
    """Motore DSP FFT (30-140 Hz) con coda asincrona bounded `Queue(maxsize=4)`."""

    @staticmethod
    def get_best_input_device() -> Optional[int]:
        if "PYTEST_CURRENT_TEST" in os.environ:
            return None
        try:
            device_list = sd.query_devices()
            for idx, dev in enumerate(device_list):
                name = str(dev.get("name", "")).lower()
                if dev.get("max_input_channels", 0) > 0 and "blackhole 2ch" in name:
                    return idx
            for idx, dev in enumerate(device_list):
                name = str(dev.get("name", "")).lower()
                if dev.get("max_input_channels", 0) > 0 and any(
                    k in name for k in ("macbook", "built-in", "interno", "microfono", "blackhole")
                ):
                    return idx
            for idx, dev in enumerate(device_list):
                if dev.get("max_input_channels", 0) > 0:
                    return idx
        except Exception as exc:
            logger.error("Errore query dispositivi audio CoreAudio: %s", exc, exc_info=True)
        return None

    def __init__(
        self,
        service: BojiaLedService,
        device_index: Optional[int] = None,
        base_color: Tuple[int, int, int] = (255, 85, 0),
        mode: str = "bass_pulse",
        sensitivity: float = 1.3,
        min_ambient_bri: float = 0.12,
        loop: Optional[asyncio.AbstractEventLoop] = None,
    ) -> None:
        self.service = service
        self.loop = loop
        self.device_index = device_index
        self.base_color = base_color
        self.mode = mode if mode in VALID_AUDIO_MODES else "bass_pulse"
        self.sensitivity = max(0.6, min(2.5, float(sensitivity)))
        self.min_ambient_bri = min_ambient_bri

        self.running: bool = False
        self._stream: Optional[sd.InputStream] = None
        self._last_ble_send: float = 0.0
        self._palette_idx: int = 0
        self._bass_ema: float = 0.01
        self._decay_factor: float = 0.88
        self._current_bri: float = 0.12
        self._queue: Optional[asyncio.Queue[Tuple[int, int, int]]] = None
        self._consumer_task: Optional[asyncio.Task[None]] = None
        self.vu_callback: Optional[Callable[[float, bool], None]] = None
        self.last_vu: float = 0.0
        self.last_bass_hit: bool = False

    def compute_fft_rgb(self, samples: np.ndarray) -> Tuple[Tuple[int, int, int], float, bool]:
        """Elabora un blocco audio mono tramite FFT (30-140Hz) e calcola colore RGB."""
        data = samples[:, 0] if samples.ndim > 1 else samples
        if len(data) == 0:
            return self.base_color, 0.0, False

        windowed = data * np.hanning(len(data))
        fft_data = np.abs(np.fft.rfft(windowed))
        freqs = np.fft.rfftfreq(len(data), 1.0 / SAMPLE_RATE)

        bass_mask = (freqs >= 30) & (freqs <= 140)
        bass_energy = float(np.mean(fft_data[bass_mask])) if np.any(bass_mask) else 0.0

        mid_mask = (freqs >= 140) & (freqs <= 2000)
        mid_energy = float(np.mean(fft_data[mid_mask])) if np.any(mid_mask) else 0.0

        high_mask = (freqs >= 2000) & (freqs <= 8000)
        high_energy = float(np.mean(fft_data[high_mask])) if np.any(high_mask) else 0.0

        self._bass_ema = 0.94 * self._bass_ema + 0.06 * bass_energy
        threshold = self._bass_ema * self.sensitivity
        is_bass_hit = bool(bass_energy > threshold and bass_energy > 0.002)
        norm_level = float(min(1.0, bass_energy / (threshold * 1.5 + 1e-5)))

        decay = 0.68 if self.mode in ("white_flash", "bass_strobe") else self._decay_factor
        ambient = 0.0 if self.mode in ("white_flash", "bass_strobe") else self.min_ambient_bri
        if is_bass_hit:
            self._current_bri = 1.0
            if self.mode == "neon_jump":
                self._palette_idx = (self._palette_idx + 1) % len(NEON_PALETTE)
        else:
            self._current_bri = max(ambient, self._current_bri * decay)

        if self.mode == "bass_pulse":
            r, g, b = self.base_color
            rgb = (int(r * self._current_bri), int(g * self._current_bri), int(b * self._current_bri))
        elif self.mode == "neon_jump":
            r, g, b = NEON_PALETTE[self._palette_idx]
            rgb = (int(r * self._current_bri), int(g * self._current_bri), int(b * self._current_bri))
        elif self.mode == "rgb_spectrum":
            rgb = (
                max(20, min(255, int(bass_energy * 1800))),
                max(10, min(255, int(mid_energy * 3500))),
                max(20, min(255, int(high_energy * 6000))),
            )
        elif self.mode == "bass_strobe":
            r, g, b = self.base_color
            rgb = (int(r * self._current_bri), int(g * self._current_bri), int(b * self._current_bri))
        elif self.mode == "white_flash":
            val = int(255 * self._current_bri)
            rgb = (val, val, val)
        else:
            rgb = self.base_color

        self.last_vu = norm_level
        self.last_bass_hit = is_bass_hit
        return rgb, norm_level, is_bass_hit

    def _enqueue_from_audio_thread(self, rgb: Tuple[int, int, int]) -> None:
        """Inserisce il frame nella queue bounded senza mai bloccare il thread CoreAudio."""
        if not self.loop or self.loop.is_closed() or self._queue is None:
            return
        q = self._queue

        def _push_drop_oldest() -> None:
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(rgb)
            except asyncio.QueueFull:
                pass

        self.loop.call_soon_threadsafe(_push_drop_oldest)

    def _audio_callback(self, indata: np.ndarray, _frames: int, _time_info: Any, _status: Any) -> None:
        if not self.running:
            return
        rgb, norm_level, is_bass_hit = self.compute_fft_rgb(indata)
        if self.vu_callback:
            self.vu_callback(norm_level, is_bass_hit)
        now = time.monotonic()
        if now - self._last_ble_send >= MIN_BLE_INTERVAL:
            self._last_ble_send = now
            self._enqueue_from_audio_thread(rgb)

    async def _consumer_loop(self) -> None:
        if self._queue is None:
            return
        try:
            while self.running:
                r, g, b = await self._queue.get()
                await self.service.set_color(r, g, b)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.error("Errore nel consumer AudioReactiveEngine: %s", exc, exc_info=True)

    async def start(
        self,
        mode: Optional[str] = None,
        base_color: Optional[Tuple[int, int, int]] = None,
        sensitivity: Optional[float] = None,
    ) -> Dict[str, Any]:
        if mode and mode in VALID_AUDIO_MODES:
            self.mode = mode
        if base_color is not None:
            self.base_color = base_color
        if sensitivity is not None:
            self.sensitivity = max(0.4, min(2.5, float(sensitivity)))

        self.service.audio_sync_active = True
        self.service.audio_mode = self.mode

        if self.running:
            return self.get_status()

        self.loop = asyncio.get_running_loop()
        self._queue = asyncio.Queue(maxsize=4)
        self.running = True
        self._consumer_task = self.loop.create_task(self._consumer_loop(), name="bojia_audio_sync_consumer")

        if "PYTEST_CURRENT_TEST" not in os.environ:
            if self.device_index is None:
                self.device_index = self.get_best_input_device()
            self._stream = sd.InputStream(
                device=self.device_index,
                channels=1,
                samplerate=SAMPLE_RATE,
                blocksize=BLOCK_SIZE,
                callback=self._audio_callback,
            )
            self._stream.start()
            logger.info("Stream audio reattivo avviato (mode=%s, dev=%s).", self.mode, self.device_index)

        return self.get_status()

    async def stop(self) -> Dict[str, Any]:
        self.running = False
        self.service.audio_sync_active = False

        if self._stream is not None:
            try:
                self._stream.stop()
                self._stream.close()
            except Exception as exc:
                logger.error("Errore arresto InputStream audio_sync: %s", exc, exc_info=True)
            finally:
                self._stream = None

        if self._consumer_task is not None and not self._consumer_task.done():
            self._consumer_task.cancel()
            try:
                await asyncio.wait_for(self._consumer_task, timeout=0.6)
            except (asyncio.CancelledError, asyncio.TimeoutError):
                pass
            finally:
                self._consumer_task = None

        self._queue = None
        return self.get_status()

    def get_status(self) -> Dict[str, Any]:
        return {
            "running": self.running,
            "mode": self.mode,
            "base_color": list(self.base_color),
            "sensitivity": self.sensitivity,
            "last_vu": round(self.last_vu, 3),
            "last_bass_hit": self.last_bass_hit,
        }


class AudioReactiveService(AudioReactiveEngine):
    """Singleton service JLauncherOS per AudioReactiveEngine."""


audio_sync_service = AudioReactiveService(service=led_service)
