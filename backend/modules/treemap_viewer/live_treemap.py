"""Treemap Live Web Viewer per JLauncherOS & JARVIS Mark VII (Ramo 1.3.E).

Parsa @docs/MASTER_ARCHITECTURE_TREEMAP.md e lo stato live dei 5 subagenti
generando una vista HTML5/SVG interattiva consultabile nel browser di sistema.
"""

import datetime
import html
import logging
import re
import webbrowser
from pathlib import Path
from typing import Any, Dict, List

from core.agent_org import agent_orchestrator

logger = logging.getLogger("jlauncheros.treemap_viewer")

PROJECT_ROOT = Path(__file__).resolve().parents[3]
TREEMAP_MD_PATH = PROJECT_ROOT / "docs" / "MASTER_ARCHITECTURE_TREEMAP.md"
OUTPUT_HTML_PATH = PROJECT_ROOT / "docs" / "treemap_live.html"


def _parse_treemap_sections(markdown_text: str) -> List[Dict[str, Any]]:
    """Estrae sezioni e nodi principali dal file Markdown della treemap."""
    sections: List[Dict[str, Any]] = []
    current_section: Dict[str, Any] = {"title": "Panoramica Architettura", "items": []}

    for raw_line in markdown_text.splitlines():
        line = raw_line.strip()
        if line.startswith("## "):
            if current_section["items"] or current_section["title"] != "Panoramica Architettura":
                sections.append(current_section)
            current_section = {"title": line.lstrip("# ").strip(), "items": []}
        elif line.startswith("### ") or re.match(r"^[-*]\s+", line):
            cleaned = re.sub(r"^[#*\-\s]+", "", line).strip()
            if cleaned:
                current_section["items"].append(cleaned)

    if current_section["items"]:
        sections.append(current_section)
    return sections


def generate_html_treemap() -> Path:
    """Genera docs/treemap_live.html combinando la Treemap Markdown e lo stato live dei subagenti."""
    try:
        md_content = (
            TREEMAP_MD_PATH.read_text(encoding="utf-8")
            if TREEMAP_MD_PATH.exists()
            else "## Livello 1: Rust/Tauri\n- Window Manager\n## Livello 2: React 18\n- Dynamic Notch\n## Livello 3: Python M4\n- 5 Core Subagents"
        )
        sections = _parse_treemap_sections(md_content)
        org_chart = agent_orchestrator.get_org_chart()
        generated_at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

        agent_badges = "\n".join(
            f'<div class="agent-pill status-{html.escape(str(a["status"]))}">'
            f'<strong>{html.escape(str(a["role"]))}</strong> '
            f'<span>({html.escape(str(a["status"]))} · {int(a["tasks_completed"])} task)</span>'
            f"</div>"
            for a in org_chart
        )

        section_cards = "\n".join(
            f'<section class="card" data-search="{html.escape(sec["title"].lower())}">'
            f'<h2>{html.escape(sec["title"])}</h2>'
            f'<ul>{"".join(f"<li>{html.escape(item)}</li>" for item in sec["items"][:40])}</ul>'
            f"</section>"
            for sec in sections
        )

        html_doc = f"""<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>JLauncherOS · Master Architecture Treemap Live</title>
  <style>
    :root {{ color-scheme: dark; }}
    body {{ margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif; background: #090b10; color: #f5f5f7; padding: 28px; }}
    header {{ display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; margin-bottom: 22px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 16px; }}
    h1 {{ margin: 0; font-size: 20px; letter-spacing: -0.02em; }}
    .meta {{ font-size: 12px; color: #8e8e93; }}
    input[type="search"] {{ background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16); color: #fff; padding: 8px 14px; border-radius: 999px; width: 280px; outline: none; }}
    .agents {{ display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 24px; }}
    .agent-pill {{ padding: 8px 14px; border-radius: 999px; font-size: 12px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); }}
    .agent-pill.status-working {{ border-color: #30d158; background: rgba(48,209,88,0.16); }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }}
    .card {{ background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); border-radius: 18px; padding: 16px 18px; backdrop-filter: blur(14px); }}
    .card h2 {{ margin: 0 0 10px; font-size: 15px; color: #bf5af2; }}
    .card ul {{ margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.55; color: #d1d1d6; }}
  </style>
</head>
<body>
  <header>
    <div>
      <h1>🌳 JLauncherOS · Master Architecture Treemap (Live)</h1>
      <div class="meta">Generata il {generated_at} · Sorgente: docs/MASTER_ARCHITECTURE_TREEMAP.md</div>
    </div>
    <input id="filter" type="search" placeholder="Filtra ramo o componente..." />
  </header>
  <div class="agents">{agent_badges}</div>
  <main class="grid" id="grid">{section_cards}</main>
  <script>
    const input = document.getElementById('filter');
    const cards = Array.from(document.querySelectorAll('.card'));
    input.addEventListener('input', () => {{
      const q = input.value.trim().toLowerCase();
      cards.forEach(c => {{
        c.style.display = !q || c.textContent.toLowerCase().includes(q) ? '' : 'none';
      }});
    }});
  </script>
</body>
</html>"""

        OUTPUT_HTML_PATH.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT_HTML_PATH.write_text(html_doc, encoding="utf-8")
        return OUTPUT_HTML_PATH
    except Exception as exc:
        logger.error("[treemap_viewer] Errore generazione treemap HTML: %s", exc, exc_info=True)
        raise


def open_live_treemap(open_browser: bool = True) -> Dict[str, Any]:
    """Genera la treemap live e opzionalmente la apre nel browser predefinito."""
    html_path = generate_html_treemap()
    opened = False
    if open_browser:
        try:
            opened = webbrowser.open(html_path.as_uri())
        except Exception as exc:
            logger.error("[treemap_viewer] Errore apertura browser su %s: %s", html_path, exc, exc_info=True)
    return {
        "status": "ok",
        "html_path": str(html_path),
        "opened": opened,
        "agents_count": len(agent_orchestrator.get_org_chart()),
    }
