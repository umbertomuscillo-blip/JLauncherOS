"""Ecosystem Router per Prompterrr (JLauncherOS) — instradamento intelligente su progetti reali M4."""

import json
import logging
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

try:
    from google.genai import types as genai_types
except ImportError:
    genai_types = None

logger = logging.getLogger("jlauncheros.prompterrr.ecosystem_router")


@dataclass
class ProjectDefinition:
    name: str
    path: Path
    description: str
    primary_stack: List[str]
    keywords: Set[str]
    default_skills: List[str]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "path": str(self.path),
            "exists": self.path.exists(),
            "description": self.description,
            "primary_stack": list(self.primary_stack),
            "default_skills": list(self.default_skills),
        }


@dataclass
class RouteDecision:
    project_name: str
    project_path: Path
    detected_skills: List[str]
    confidence: float
    reasoning: str
    available_projects: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "project_name": self.project_name,
            "project_path": str(self.project_path),
            "detected_skills": list(self.detected_skills),
            "confidence": round(self.confidence, 2),
            "reasoning": self.reasoning,
            "available_projects": list(self.available_projects),
        }


class EcosystemRouter:
    """Instrada prompt in linguaggio naturale verso il progetto e le skill dell'ecosistema consolidato."""

    PROJECT_CATALOG: Dict[str, ProjectDefinition] = {
        "JLauncherOS": ProjectDefinition(
            name="JLauncherOS",
            path=Path.home() / "Downloads" / "JLauncherOS",
            description="Shell nativa macOS: Tauri v2 + AppKit Notch, React 18/Tailwind v4, Vinyl Studio 3D, Bojia BLE & Python 3.14 M4 Daemon.",
            primary_stack=["React 18", "TypeScript", "Tailwind v4", "Tauri v2", "Rust", "Python 3.14", "Three.js", "CoreBluetooth"],
            keywords={
                "jlauncheros", "jlauncher", "launcher", "launchme", "notch", "tauri", "rust",
                "appkit", "vinyl", "vinile", "three.js", "shader", "karaoke", "bojia", "led",
                "ble", "prompterrr", "zerofriction", "jarvis", "daemon", "websocket", "apfs",
            },
            default_skills=["jlauncher-engineer", "frontend-expert", "python-expert", "liquid-glass-ios27"],
        ),
        "UniHubITPS": ProjectDefinition(
            name="UniHubITPS",
            path=Path.home() / "Developer" / "UniHubITPS",
            description="Cockpit Accademico ITPS UniBa (Canale L-Z / M-Z): KaTeX Analisi Vaira, Calendario, Piano Studio e Sync JLauncherOS Focus.",
            primary_stack=["React 18", "TypeScript", "Tailwind v4", "Vite", "KaTeX", "Framer Motion"],
            keywords={
                "unihub", "universita", "itps", "uniba", "analisi", "vaira", "boffoli", "colizzi",
                "novielli", "lisi", "noja", "musto", "crismale", "esonero", "katex", "studio",
            },
            default_skills=["uni-itps-exam-engine", "didattica-stem-zero-presunzioni", "liquid-glass-ios27"],
        ),
        "University_ITPS": ProjectDefinition(
            name="University_ITPS",
            path=Path.home() / "University_ITPS",
            description="Archivio accademico consolidato ITPS UniBa, dispensa master, tracce e codice C Reti Gruppo G34.",
            primary_stack=["C", "Java", "MySQL InnoDB", "LaTeX", "PDF", "POSIX Sockets"],
            keywords={"g34", "reticalc", "socket", "tcp", "udp", "dispensa", "manuale", "basi di dati", "sql"},
            default_skills=["uni-itps-exam-engine", "sql-optimization", "didattica-stem-zero-presunzioni"],
        ),
        "FantasyCX": ProjectDefinition(
            name="FantasyCX",
            path=Path.home() / "Developer_Workspace" / "FantasyCX",
            description="Piattaforma tornei calcetto CampusX, bilanciamento rose e statistiche match.",
            primary_stack=["React 18", "TypeScript", "Vite", "Tailwind CSS", "Firebase v11"],
            keywords={"fantasycx", "calcetto", "campusx", "torneo", "squadre", "balancer", "pagelle"},
            default_skills=["frontend-expert", "uiux-designer"],
        ),
        "gigis-boutique": ProjectDefinition(
            name="gigis-boutique",
            path=Path.home() / "Gigi's" / "gigis-boutique",
            description="E-commerce interattivo 3D ad alta fedeltà per boutique moda.",
            primary_stack=["Next.js", "React", "Three.js", "GSAP", "Lenis"],
            keywords={"gigi", "gigis", "boutique", "moda", "vestiti", "shop"},
            default_skills=["frontend-expert", "3d-web-experience"],
        ),
        "Pasticceria_Muscillo_Gestionale": ProjectDefinition(
            name="Pasticceria_Muscillo_Gestionale",
            path=Path.home() / "Developer_Workspace" / "Pasticceria_Muscillo_Gestionale",
            description="Gestionale ERP pasticceria: ordini, clienti, ricette, inventario.",
            primary_stack=["Next.js", "TypeScript", "Prisma ORM", "PostgreSQL"],
            keywords={"pasticceria", "torte", "dolci", "ordini", "gestionale", "erp"},
            default_skills=["frontend-expert", "sql-optimization"],
        ),
    }

    def __init__(self) -> None:
        self.logger = logger

    def get_known_projects(self) -> Dict[str, ProjectDefinition]:
        return self.PROJECT_CATALOG

    def list_catalog(self) -> List[Dict[str, Any]]:
        return [proj.to_dict() for proj in self.PROJECT_CATALOG.values()]

    def deduce_route(
        self,
        user_input: str,
        client: Optional[Any] = None,
        model_name: str = "gemini-2.5-flash",
    ) -> RouteDecision:
        cleaned_input = user_input.lower()
        scores: Dict[str, float] = {}

        for proj_key, proj_def in self.PROJECT_CATALOG.items():
            score = 0.0
            if proj_def.name.lower() in cleaned_input or proj_key.lower() in cleaned_input:
                score += 5.0
            for kw in proj_def.keywords:
                if re.search(r"\b" + re.escape(kw) + r"\b", cleaned_input):
                    score += 2.0
            for tech in proj_def.primary_stack:
                tok = tech.lower().split()[0]
                if tok and re.search(r"\b" + re.escape(tok) + r"\b", cleaned_input):
                    score += 0.8
            scores[proj_key] = score

        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        best_match, best_score = ranked[0]
        all_names = list(self.PROJECT_CATALOG.keys())

        if best_score >= 2.0:
            proj = self.PROJECT_CATALOG[best_match]
            return RouteDecision(
                project_name=proj.name,
                project_path=proj.path,
                detected_skills=proj.default_skills,
                confidence=min(0.99, 0.6 + (best_score * 0.1)),
                reasoning=f"Routing deterministico su '{proj.name}' (stack: {', '.join(proj.primary_stack[:3])}).",
                available_projects=all_names,
            )

        if client is not None and genai_types is not None:
            try:
                projects_summary = "\n".join(
                    f"- {k}: {v.description} (Path: {v.path})"
                    for k, v in self.PROJECT_CATALOG.items()
                )
                prompt = (
                    "Classifica il progetto target per questa richiesta e rispondi in JSON "
                    "con chiavi `project_name`, `skills`, `reasoning`:\n"
                    f"PROGETTI:\n{projects_summary}\n\nRICHIESTA:\n{user_input}"
                )
                response = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=genai_types.GenerateContentConfig(temperature=0.1),
                )
                if getattr(response, "text", None):
                    raw = response.text.strip().removeprefix("```json").removesuffix("```").strip()
                    data = json.loads(raw)
                    proj_name = data.get("project_name", "")
                    if proj_name in self.PROJECT_CATALOG:
                        proj = self.PROJECT_CATALOG[proj_name]
                        return RouteDecision(
                            project_name=proj.name,
                            project_path=proj.path,
                            detected_skills=data.get("skills", proj.default_skills),
                            confidence=0.92,
                            reasoning=str(data.get("reasoning", "Classificato con Gemini.")),
                            available_projects=all_names,
                        )
            except Exception as exc:
                self.logger.error("Fallback da LLM routing a default JLauncherOS: %s", exc, exc_info=True)

        default_proj = self.PROJECT_CATALOG["JLauncherOS"]
        return RouteDecision(
            project_name=default_proj.name,
            project_path=default_proj.path,
            detected_skills=default_proj.default_skills,
            confidence=0.55,
            reasoning="Nessun prefisso esplicito trovato; impostato JLauncherOS come target primario.",
            available_projects=all_names,
        )


ecosystem_router = EcosystemRouter()
