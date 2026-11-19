"""Thermal Watchdog & Academic ITPS Hub per Help Memoria in JLauncherOS.

Unifica le conoscenze estratte dalle 22 conversazioni del progetto Help Memoria:
1. Diagnostica Termica & CPU (rilevamento processi runaway su Apple Silicon M4 come Spotify Helper Renderer).
2. Hub Accademico ITPS (Piano di studi 1° e 2° anno, scadenze appelli Canale L-Z, Gruppo G34 Reti, Kit Esami Zero-Presunzioni).
3. Smistamento automatico di nuovi file didattici da ~/Downloads a ~/University_ITPS.
"""

import logging
import os
import shutil
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil

from core.thread_pool import run_in_thread_pool
from .apfs_monitor import format_bytes

logger = logging.getLogger("jlauncheros.help_memoria.hub")


class ThermalMonitor:
    """Monitora i processi ad alto carico CPU responsabili del surriscaldamento del Mac."""

    KNOWN_CULPRITS: Dict[str, str] = {
        "Spotify Helper (Renderer)": (
            "Loop di rendering Chromium/CEF noto su Apple Silicon (spesso >120-190% CPU). "
            "Soluzione definitiva: Spotify -> Impostazioni -> Compatibilità -> Disattiva 'Abilita accelerazione hardware'."
        ),
        "Spotify": "Controllare i processi figli Spotify Helper (Renderer) e la cache in ~/Library/Caches/com.spotify.client.",
        "WindowServer": "Alto carico di compositing grafico: chiudere tab browser con animazioni WebGL o app Electron bloccate.",
    }

    def _scan_processes_sync(self, cpu_threshold: float = 80.0, top_n: int = 8) -> Dict[str, Any]:
        """Scansione sincrona dei processi (eseguita nel ThreadPoolExecutor M4)."""
        processes: List[Dict[str, Any]] = []
        runaway_alerts: List[Dict[str, Any]] = []

        try:
            for proc in psutil.process_iter(["pid", "name", "cpu_percent", "memory_info"]):
                try:
                    info = proc.info
                    cpu_pct = float(info.get("cpu_percent") or 0.0)
                    mem_info = info.get("memory_info")
                    rss_bytes = int(mem_info.rss) if mem_info else 0
                    name = str(info.get("name") or "unknown")
                    pid = int(info.get("pid") or 0)

                    entry = {
                        "pid": pid,
                        "name": name,
                        "cpu_percent": round(cpu_pct, 1),
                        "memory_rss_bytes": rss_bytes,
                        "memory_human": format_bytes(rss_bytes),
                    }
                    processes.append(entry)

                    if cpu_pct >= cpu_threshold:
                        advice = self.KNOWN_CULPRITS.get(
                            name,
                            "Processo con consumo CPU elevato. Verificare se è bloccato in un loop.",
                        )
                        runaway_alerts.append({**entry, "remediation": advice})
                except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                    continue
        except Exception as exc:
            logger.error("Errore durante la scansione termica/CPU dei processi: %s", exc, exc_info=True)

        processes.sort(key=lambda x: x["cpu_percent"], reverse=True)
        total_cpu = round(psutil.cpu_percent(interval=None), 1)
        vm = psutil.virtual_memory()

        return {
            "system_cpu_percent": total_cpu,
            "ram_used_percentage": round(vm.percent, 1),
            "ram_available_human": format_bytes(vm.available),
            "top_processes": processes[:top_n],
            "runaway_alerts": runaway_alerts,
            "is_overheating_risk": len(runaway_alerts) > 0 or total_cpu > 85.0,
        }

    async def get_thermal_telemetry_async(self, cpu_threshold: float = 80.0) -> Dict[str, Any]:
        """Restituisce la telemetria termica e i processi ad alto consumo CPU in modo non bloccante."""
        return await run_in_thread_pool(self._scan_processes_sync, cpu_threshold)

    def kill_runaway_process(self, pid: int) -> Dict[str, Any]:
        """Termina in sicurezza un processo utente bloccato (es. Spotify Helper Renderer)."""
        if pid <= 1:
            return {"success": False, "pid": pid, "error": "PID di sistema protetto."}
        try:
            proc = psutil.Process(pid)
            name = proc.name()
            proc.terminate()
            return {"success": True, "pid": pid, "name": name, "action": "terminated"}
        except psutil.NoSuchProcess:
            return {"success": False, "pid": pid, "error": "Processo già terminato."}
        except psutil.AccessDenied as exc:
            logger.error("Permesso negato per terminare PID %d: %s", pid, exc, exc_info=True)
            return {"success": False, "pid": pid, "error": "Permesso negato."}
        except Exception as exc:
            logger.error("Errore terminazione PID %d: %s", pid, exc, exc_info=True)
            return {"success": False, "pid": pid, "error": str(exc)}


class AcademicHubManager:
    """Gestore dello stato accademico ITPS (Canale L-Z), appelli, scadenze e kit Zero-Presunzioni."""

    def __init__(self) -> None:
        self.home = Path.home()
        self.uni_root = self.home / "University_ITPS"
        self.help_memoria_root = self.uni_root

    def get_academic_overview(self) -> Dict[str, Any]:
        """Restituisce il quadro accademico consolidato estratto dalle 22 conversazioni di Help Memoria."""
        courses: List[Dict[str, Any]] = [
            # --- 1° ANNO ---
            {
                "code": "A000284",
                "name": "Laboratorio di Informatica",
                "professor": "Prof. Vessio",
                "year": 1,
                "cfu": 6,
                "status": "PASSED",
                "grade": "30 e Lode",
                "date_passed": "2026-07-10",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Laboratorio_Informatica_Vessio"),
            },
            {
                "code": "062978",
                "name": "Architettura degli Elaboratori e SO",
                "professor": "Canale L-Z",
                "year": 1,
                "cfu": 9,
                "status": "PASSED",
                "grade": "28/30",
                "date_passed": "2026-02-12",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Architettura_degli_Elaboratori"),
            },
            {
                "code": "005626",
                "name": "Lingua Inglese",
                "professor": "CLA Uniba",
                "year": 1,
                "cfu": 6,
                "status": "PASSED",
                "grade": "Idoneità",
                "date_passed": "2026-07-06",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Idoneita_Inglese"),
            },
            {
                "code": "007398",
                "name": "Programmazione I (Linguaggio C)",
                "professor": "Prof. Colizzi",
                "year": 1,
                "cfu": 12,
                "status": "IN_PREPARATION",
                "strategy": (
                    "Ricevimento fisso in studio Lun e Ven ore 14:00. Esame open-book con materiale stampato: "
                    "Focus su Flowchart, typedef/enum, matrici/array e 3 Blueprint C completi."
                ),
                "kit_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Programmazione_I_C_Colizzi"
                    / "DISPENSA_MASTER_PROGRAMMAZIONE_1_C_COLIZZI.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Programmazione_I_C_Colizzi"
                    / "MANUALE_3_BLUEPRINT_2_FOGLI_IN_1.pdf"
                ),
                "secondary_label": "3 Blueprint Stampa",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Programmazione_I_C_Colizzi"),
            },
            {
                "code": "006002",
                "name": "Matematica Discreta",
                "professor": "Prof. Noja",
                "year": 1,
                "cfu": 9,
                "status": "TODO",
                "strategy": "Studio argomento per argomento sui 12 moduli con Gemini + PDF (calcolatrice ammessa).",
                "exam_dates_lz": ["2027-01-21", "2027-02-04", "2027-02-18"],
                "kit_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Matematica_Discreta_Noja"
                    / "03_Dispense_e_Teoria"
                    / "Dispensa_Teoria_MD.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Matematica_Discreta_Noja"
                    / "02_Tracce_e_Raccolte_Esami"
                    / "Nuova_Raccolta_Tracce_MD_Con_Svolgimenti.pdf"
                ),
                "secondary_label": "Tracce Svolte (14MB)",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Matematica_Discreta_Noja"),
            },
            {
                "code": "010194",
                "name": "Linguaggi di Programmazione",
                "professor": "Prof. Musto",
                "year": 1,
                "cfu": 9,
                "status": "TODO",
                "strategy": "Sfruttare l'appello di Febbraio (09/02) o l'appello straordinario primaverile (05/04/2027).",
                "exam_dates_lz": ["2027-02-09", "2027-04-05"],
                "kit_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Linguaggi_Formali_Musto"
                    / "01_Dispense_e_Manuali"
                    / "MANUALE_Linguaggi_di_Programmazione_Da_Zero.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Linguaggi_Formali_Musto"
                    / "03_Eserciziari_e_Pumping_Lemma"
                ),
                "secondary_label": "Pumping Lemma",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Linguaggi_Formali_Musto"),
            },
            {
                "code": "000178",
                "name": "Analisi Matematica",
                "professor": "Prof.ssa Vaira",
                "year": 1,
                "cfu": 9,
                "status": "IN_PREPARATION",
                "strategy": (
                    "100% esecuzione meccanica tracce d'esame passate (studio di funzione fino a f'', integrali, "
                    "serie, Taylor) + almeno 50-60% sui 15 teoremi di teoria (sbarramento obbligatorio)."
                ),
                "kit_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Analisi_Matematica_Vaira"
                    / "06_Hub_Ripasso_e_NotebookLM_Nov2026"
                    / "00_NOTEBOOKLM_ALL_IN_ONE_VAIRA_COMPLETO.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_1_Archivio"
                    / "Analisi_Matematica_Vaira"
                    / "06_Hub_Ripasso_e_NotebookLM_Nov2026"
                    / "HUB_RIPASSO_ESERCIZI_E_TEORIA_ANALISI.html"
                ),
                "secondary_label": "Hub Interattivo Vaira",
                "folder_path": str(self.uni_root / "Anno_1_Archivio" / "Analisi_Matematica_Vaira"),
            },
            # --- 2° ANNO (1° SEMESTRE) ---
            {
                "code": "020330",
                "name": "Programmazione II (Java)",
                "professor": "Prof. Boffoli",
                "year": 2,
                "cfu": 9,
                "status": "PARTIAL_PASSED",
                "grade": "Esonero 1: 11/16 (Superato, soglia >= 8/16)",
                "strategy": (
                    "Priorità #1: Esonero 2 Venerdì 15/01/2027 (basta >= 8/16 per verbalizzare i 9 CFU). "
                    "Struttura: 1h, 6 pt codice Java + 10 pt teoria (8. Ereditarietà.pdf scaricato). Paracadute 1° appello il 20/01/2027."
                ),
                "exam_dates_lz": ["2027-01-15 (Esonero 2)", "2027-01-20", "2027-02-08", "2027-02-23"],
                "kit_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Programmazione_II_Java_Boffoli"
                    / "DISPENSA_MASTER_PROGRAMMAZIONE_2_JAVA.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Programmazione_II_Java_Boffoli"
                    / "Archivio_Slide_Originali"
                    / "8. Ereditarietà.pdf"
                ),
                "secondary_label": "Slide 8 Ereditarietà",
                "folder_path": str(self.uni_root / "Anno_2_Corrente" / "Programmazione_II_Java_Boffoli"),
            },
            {
                "code": "017451",
                "name": "Reti di Calcolatori",
                "professor": "Prof.ssa Novielli",
                "year": 2,
                "cfu": 6,
                "status": "PROJECT_ACTIVE",
                "grade": "Gruppo G34 (Fabio Nigro, Donato Umberto Muscillo)",
                "strategy": (
                    "Repo GitHub: RetiCalc-2627-ITPSUniba-G34 (client-TCP_G34 & serverTCP_G34 già scritti e testati). "
                    "Progetto 1 TCP entro 02/12/2026; Progetto 2 UDP da 02/12 per esonero Lab."
                ),
                "exam_dates_lz": ["2026-12-02 (Consegna TCP)", "2027-01-14", "2027-01-28", "2027-02-11"],
                "kit_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Reti_di_Calcolatori_Novielli"
                    / "DISPENSA_MASTER_RETI_DI_CALCOLATORI.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Reti_di_Calcolatori_Novielli"
                    / "02_Laboratorio_Socket_e_Progetto_TCP"
                    / "Esonero socket TCP Reti ITPS 2026-27.pdf"
                ),
                "secondary_label": "Traccia TCP 02/12",
                "folder_path": str(self.uni_root / "Anno_2_Corrente" / "Reti_di_Calcolatori_Novielli"),
            },
            {
                "code": "062983",
                "name": "Progettazione di Basi di Dati",
                "professor": "Prof.ssa Lisi",
                "year": 2,
                "cfu": 9,
                "status": "IN_PREPARATION",
                "strategy": "Bloccare il Laboratorio SQL a Gennaio (vale tutta la sessione) + Scritto E-R / Normalizzazione (SQL01_2026 + script premiere_db sincronizzati).",
                "kit_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Basi_di_Dati_Lisi"
                    / "DISPENSA_MASTER_BASI_DI_DATI.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Basi_di_Dati_Lisi"
                    / "SQL_e_Laboratorio_2026"
                    / "SQL01_2026.pdf"
                ),
                "secondary_label": "Slide SQL01 2026",
                "folder_path": str(self.uni_root / "Anno_2_Corrente" / "Basi_di_Dati_Lisi"),
            },
            {
                "code": "020332",
                "name": "Statistica per l'Ingegneria del Software",
                "professor": "Prof. Crismale",
                "year": 2,
                "cfu": 6,
                "status": "IN_PREPARATION",
                "strategy": "Tentare i primi appelli di Gennaio/Febbraio prima dell'orale (scaricati tutti i 32 PDF di Crismale + 80 tracce in tracce25).",
                "kit_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Probabilita_e_Statistica_Cufaro"
                    / "DISPENSA_MASTER_PROBABILITA_STATISTICA.pdf"
                ),
                "secondary_path": str(
                    self.uni_root
                    / "Anno_2_Corrente"
                    / "Probabilita_e_Statistica_Cufaro"
                    / "Archivio_Slide_Originali"
                    / "Crismale_2026_2027"
                    / "Formulario Statistica.pdf"
                ),
                "secondary_label": "Formulario Crismale",
                "folder_path": str(self.uni_root / "Anno_2_Corrente" / "Probabilita_e_Statistica_Cufaro"),
            },
        ]

        deadlines: List[Dict[str, str]] = [
            {
                "date": "Ogni Lun & Ven ore 14:00",
                "title": "Studio in ufficio col Prof. Colizzi",
                "course": "Programmazione I (C)",
                "priority": "HIGH",
            },
            {
                "date": "2026-12-02",
                "title": "Consegna Progetto Lab 1 (Client/Server TCP in C) — Repo RetiCalc-2627-ITPSUniba-G34",
                "course": "Reti di Calcolatori",
                "priority": "CRITICAL",
            },
            {
                "date": "2026-12-02 -> Mid Dic",
                "title": "Apertura & Consegna Progetto Lab 2 (Client/Server UDP in C)",
                "course": "Reti di Calcolatori",
                "priority": "CRITICAL",
            },
            {
                "date": "2027-01-14",
                "title": "1° Appello Scritto Reti L-Z (o 28/01 / 11/02)",
                "course": "Reti di Calcolatori",
                "priority": "MEDIUM",
            },
            {
                "date": "2027-01-15",
                "title": "2° Esonero Programmazione II L-Z (Target >= 8/16 per chiudere con l'11/16)",
                "course": "Programmazione II (Java)",
                "priority": "CRITICAL",
            },
            {
                "date": "2027-01-21 / 02-04 / 02-18",
                "title": "Appelli Invernali Matematica Discreta L-Z",
                "course": "Matematica Discreta",
                "priority": "HIGH",
            },
            {
                "date": "2027-02-09 / 2027-04-05",
                "title": "7° Appello & 8° Appello Straordinario Linguaggi M-Z",
                "course": "Linguaggi di Programmazione",
                "priority": "HIGH",
            },
        ]

        weekly_schedule: List[Dict[str, str]] = [
            {
                "day": "Lunedì",
                "morning": "08:30–11:00 Statistica • 11:00–13:30 Basi di Dati (Aula D)",
                "afternoon": "🚨 14:00–16:00 Studio in ufficio col Prof. Colizzi (Prog I - C: Flowchart + Blueprint)",
                "evening": "17:00–19:00 Ripasso SQL / Statistica (1h30)",
            },
            {
                "day": "Martedì",
                "morning": "08:30–11:00 Reti di Calcolatori • 11:00–13:30 Programmazione II Java (Aula D)",
                "afternoon": "15:00–17:30 Progetto Lab Reti G34 (TCP/UDP) & Studio Java Ereditarietà (Boffoli)",
                "evening": "17:30–19:00 1 Modulo Matematica Discreta (Noja) con Gemini",
            },
            {
                "day": "Mercoledì",
                "morning": "08:30–10:10 Basi di Dati • 10:10–12:40 Reti di Calcolatori (Aula D)",
                "afternoon": "15:00–17:30 Esercizi Programmazione I (C) & Preparazione traccia per Venerdì da Colizzi",
                "evening": "17:30–19:00 Analisi Matematica (1 esercizio completo d'esame Vaira + 1 teorema)",
            },
            {
                "day": "Giovedì",
                "morning": "08:30–11:00 Programmazione II • 11:00–13:30 Statistica (Var. 19/11: 08:30 Basi di Dati)",
                "afternoon": "15:00–17:30 Esercizi Statistica sulle tracce passate (tracce25) + Quiz Teoria Java",
                "evening": "17:30–19:00 1 Modulo Matematica Discreta (Noja) / Linguaggi (Musto)",
            },
            {
                "day": "Venerdì",
                "morning": "08:30–11:00 Basi di Dati • 11:00–13:30 Prog II (Var. 20/11: 11:00–13:00 Reti)",
                "afternoon": "🚨 14:00–16:00 Studio in ufficio col Prof. Colizzi (Prog I - C: Simulazione traccia)",
                "evening": "Serata libera / recupero leggero",
            },
            {
                "day": "Sabato & Domenica",
                "morning": "10:00–12:30 Simulazione Esonero 2 Java (Boffoli) + Query SQL Laboratorio (Lisi)",
                "afternoon": "15:30–18:00 Sessione Analisi Vaira (Studio funzione + serie/integrali) & Discreta",
                "evening": "Riposo",
            },
        ]

        study_plan_phases: List[Dict[str, str]] = [
            {
                "phase": "Fase 1 • Adesso → 02 Dicembre 2026",
                "title": "Consegna TCP Reti G34 + Costanza Bisettimanale Colizzi",
                "details": (
                    "1) Push su GitHub di RetiCalc-2627-ITPSUniba-G34 (client-TCP_G34 & serverTCP_G34 già pronti) "
                    "e invio Google Form prima del 02/12 per review della Novielli. "
                    "2) Presenza fissa Lun/Ven ore 14:00 da Colizzi. "
                    "3) Studio progressivo Slide 8 Ereditarietà (Boffoli) e SQL01_2026 (Lisi)."
                ),
            },
            {
                "phase": "Fase 2 • 02 Dicembre → 28 Gennaio 2027",
                "title": "Progetto 2 UDP Reti + Chiusura Esonero 2 Java (15/01) + Primi Appelli",
                "details": (
                    "1) Consegna Progetto 2 UDP Reti a Dicembre -> Esonero totale dal Lab di Reti. "
                    "2) Venerdì 15/01/2027: 2° Esonero Programmazione II (basta >= 8/16 per verbalizzare i 9 CFU). "
                    "3) Gennaio: 1° Appello Programmazione I (Colizzi, 12 CFU), 1° Appello Statistica (Crismale, 6 CFU, "
                    "prima che inseriscano l'orale), 1° Turno Lab SQL Basi di Dati e Scritto Reti (14/01 o 28/01)."
                ),
            },
            {
                "phase": "Fase 3 • Febbraio → 05 Aprile 2027",
                "title": "Smaltimento 1° Anno (Discreta, Linguaggi, Analisi) & Scritto Basi di Dati",
                "details": (
                    "1) Matematica Discreta L-Z (9 CFU): appelli 04/02 o 18/02/2027 (con calcolatrice e 12 moduli). "
                    "2) Linguaggi di Programmazione M-Z (9 CFU): appello 09/02 o straordinario 05/04/2027 per spalmare il carico. "
                    "3) Analisi Matematica Vaira (9 CFU): ripetizioni mirate su tracce 2022-2026 + 50-60% sui 15 teoremi."
                ),
            },
        ]

        return {
            "student_channel": "L-Z / M-Z",
            "year_1_cfu_passed": 21,
            "year_1_cfu_remaining": 39,
            "weighted_average": 28.8,
            "reti_group": "G34 (Fabio Nigro, Donato Umberto Muscillo)",
            "reti_repo": "RetiCalc-2627-ITPSUniba-G34",
            "university_root": str(self.uni_root),
            "help_memoria_root": str(self.help_memoria_root),
            "dashboard_html": str(self.uni_root / "Dashboard_Universitaria_ITPS.html"),
            "courses": courses,
            "deadlines": deadlines,
            "weekly_schedule": weekly_schedule,
            "study_plan_phases": study_plan_phases,
        }


thermal_monitor = ThermalMonitor()
academic_hub = AcademicHubManager()
