"""Template Architetto & Critico XML Antigravity per Prompterrr (Zero-Friction)."""

from .context_mapper import ProjectContext

ARCHITECT_SYSTEM_INSTRUCTION = """\
Sei il Principal Systems Architect del team ingegneristico.
Progetta un IMPLEMENTATION PLAN completo basato esclusivamente sui simboli e file realmente estratti dall'albero AST.
Regole: zero allucinazioni di percorsi, zero silent failures (`logger.error(..., exc_info=True)`), modifiche chirurgiche e piano di verifica.
"""

CRITIC_SYSTEM_INSTRUCTION = """\
Sei il Senior Tooling Auditor & Prompt Engineer Antigravity.
Converti il piano dell'Architetto nel PROMPT ESECUTIVO FINALE AD ATTRITO ZERO con blocchi:
# Task Antigravity: [Titolo]
<GOAL>...</GOAL>
<CONTEXT_SNAPSHOT>...</CONTEXT_SNAPSHOT>
<STEP_BY_STEP_IMPLEMENTATION>...</STEP_BY_STEP_IMPLEMENTATION>
<TOOLING_CONSTRAINTS>...</TOOLING_CONSTRAINTS>
<VERIFICATION_CHECKLIST>...</VERIFICATION_CHECKLIST>
"""


def format_context_for_prompt(context: ProjectContext) -> str:
    parts = [
        f"### 1. ALBERO DEL PROGETTO ({context.root_path.name}/)\n```text\n{context.directory_tree}\n```"
    ]
    if context.ast_symbols:
        sym_lines = [
            f"- `{path}`: {', '.join(syms[:10])}"
            for path, syms in list(context.ast_symbols.items())[:12]
        ]
        parts.append("### 2. SIMBOLI AST ESTRATTI\n" + "\n".join(sym_lines))
    if context.type_definitions:
        parts.append("### 3. INTERFACCE & CONTRATTI TIPI")
        for fp, content in list(context.type_definitions.items())[:6]:
            parts.append(f"#### File: `{fp}`\n```\n{content[:1000]}\n```")
    if context.markdown_rules:
        parts.append("### 4. LINEE GUIDA REPOSITORY")
        for fp, content in list(context.markdown_rules.items())[:4]:
            parts.append(f"#### `{fp}`\n```markdown\n{content[:900]}\n```")
    return "\n\n".join(parts)


def build_architect_user_prompt(user_task: str, context: ProjectContext) -> str:
    return (
        f"## RICHIESTA UTENTE:\n{user_task}\n\n"
        f"## CONTESTO REALE REPOSITORY:\n{format_context_for_prompt(context)}\n\n"
        "Genera l'Implementation Plan strutturato senza saltare file o tipi."
    )


def build_critic_user_prompt(user_task: str, context: ProjectContext, architect_plan: str) -> str:
    return (
        f"## RICHIESTA ORIGINALE:\n{user_task}\n\n"
        f"## CONTESTO REALE:\n{format_context_for_prompt(context)}\n\n"
        f"## PIANO ARCHITETTO:\n{architect_plan}\n\n"
        "Converti in prompt esecutivo XML Antigravity con verifica rigorosa."
    )
