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


def _clean_md_inline(text: str) -> str:
    """Rimuove formattazione Markdown inline mantenendo testo leggibile."""
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    cleaned = cleaned.replace("**", "").replace("__", "").replace("`", "")
    return cleaned.strip()


def _parse_treemap_sections(markdown_text: str) -> List[Dict[str, Any]]:
    """Estrae capitoli (#/##), sottotitoli (###), elenchi e righe tabella dal Markdown."""
    sections: List[Dict[str, Any]] = []
    current_section: Dict[str, Any] = {"title": "Panoramica Architettura", "items": [], "rows": []}
    in_code_block = False

    def _flush_current() -> None:
        if current_section["items"] or current_section["rows"]:
            sections.append(current_section)

    for raw_line in markdown_text.splitlines():
        line = raw_line.strip()
        if line.startswith("```"):
            in_code_block = not in_code_block
            continue
        if in_code_block or not line or line == "---":
            continue

        if re.match(r"^#{1,2}\s+", line):
            _flush_current()
            title = _clean_md_inline(line.lstrip("# ").strip())
            current_section = {"title": title or "Sezione", "items": [], "rows": []}
        elif line.startswith("### "):
            heading = _clean_md_inline(line.lstrip("# ").strip())
            if heading:
                current_section["items"].append({"kind": "sub", "text": heading})
        elif line.startswith("|"):
            cells = [_clean_md_inline(c.strip()) for c in line.strip("|").split("|")]
            # Ignora separatori Markdown | :--- | --- |
            if cells and not all(re.fullmatch(r":?-{2,}:?", c or "") for c in cells):
                current_section["rows"].append(cells)
        elif re.match(r"^[-*]\s+", line) or line.startswith(">"):
            cleaned = _clean_md_inline(re.sub(r"^[>*\-\s]+", "", line))
            if cleaned:
                current_section["items"].append({"kind": "bullet", "text": cleaned})

    _flush_current()
    return sections


def _render_section_body(section: Dict[str, Any]) -> str:
    """Renderizza lista elementi ed eventuale tabella Markdown della sezione."""
    parts: List[str] = []
    if section["items"]:
        li_html: List[str] = []
        for item in section["items"]:
            if isinstance(item, dict):
                kind = item.get("kind", "bullet")
                text = html.escape(str(item.get("text", "")))
            else:
                kind = "bullet"
                text = html.escape(str(item))
            cls = "sub-item" if kind == "sub" else "bullet-item"
            li_html.append(f'<li class="{cls}">{text}</li>')
        parts.append(f'<ul>{"".join(li_html)}</ul>')

    rows = section.get("rows") or []
    if rows:
        header = rows[0]
        body_rows = rows[1:] if len(rows) > 1 else []
        th = "".join(f"<th>{html.escape(c)}</th>" for c in header)
        trs = "".join(
            "<tr>" + "".join(f"<td>{html.escape(c)}</td>" for c in row) + "</tr>"
            for row in body_rows
        )
        parts.append(f'<div class="table-wrap"><table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>')
    return "".join(parts)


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
            f'<details class="card" open data-search="{html.escape(sec["title"].lower())}">'
            f'<summary><h2>{html.escape(sec["title"])}</h2><span class="count">{len(sec["items"]) + len(sec.get("rows", []))}</span></summary>'
            f'<div class="card-body">{_render_section_body(sec)}</div>'
            f"</details>"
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
    * {{ box-sizing: border-box; }}
    body {{ margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif; background: radial-gradient(circle at top, #111827 0%, #07090d 62%, #040507 100%); color: #f5f5f7; padding: 28px; min-height: 100vh; }}
    header {{ display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; margin-bottom: 22px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 16px; }}
    h1 {{ margin: 0; font-size: 20px; letter-spacing: -0.02em; }}
    .meta {{ font-size: 12px; color: #94a3b8; margin-top: 4px; }}
    input[type="search"] {{ background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); color: #fff; padding: 8px 14px; border-radius: 999px; width: 300px; outline: none; }}
    input[type="search"]:focus {{ border-color: #38bdf8; box-shadow: 0 0 0 3px rgba(56,189,248,0.18); }}
    .agents {{ display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 24px; }}
    .agent-pill {{ padding: 8px 14px; border-radius: 999px; font-size: 12px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); }}
    .agent-pill.status-working {{ border-color: #30d158; background: rgba(48,209,88,0.16); }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 16px; align-items: start; }}
    .card {{ background: rgba(15,23,42,0.58); border: 1px solid rgba(255,255,255,0.12); border-radius: 18px; overflow: hidden; backdrop-filter: blur(16px); }}
    .card summary {{ list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; background: rgba(255,255,255,0.03); border-bottom: 1px solid rgba(255,255,255,0.06); }}
    .card summary::-webkit-details-marker {{ display: none; }}
    .card h2 {{ margin: 0; font-size: 14.5px; color: #7dd3fc; font-weight: 600; }}
    .count {{ font-size: 11px; color: #cbd5e1; background: rgba(255,255,255,0.08); padding: 2px 8px; border-radius: 999px; font-variant-numeric: tabular-nums; }}
    .card-body {{ padding: 12px 18px 16px; }}
    .card ul {{ margin: 0; padding-left: 16px; font-size: 12.5px; line-height: 1.55; color: #d1d5db; }}
    .card li.sub-item {{ list-style: none; margin-left: -16px; margin-top: 10px; margin-bottom: 4px; font-weight: 600; color: #f8fafc; }}
    .table-wrap {{ overflow-x: auto; margin-top: 10px; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 11.5px; }}
    th, td {{ text-align: left; padding: 6px 8px; border-bottom: 1px solid rgba(255,255,255,0.08); }}
    th {{ color: #93c5fd; font-weight: 600; }}
  </style>
</head>
<body>
  <header>
    <div>
      <h1>🌳 JLauncherOS · Master Architecture Treemap (Live)</h1>
      <div class="meta">Generata il {generated_at} · Sorgente: docs/MASTER_ARCHITECTURE_TREEMAP.md ({len(sections)} sezioni)</div>
    </div>
    <input id="filter" type="search" placeholder="Filtra ramo, file o componente..." />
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
