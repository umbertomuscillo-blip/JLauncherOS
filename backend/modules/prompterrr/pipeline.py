"""Pipeline Dual-Stage Architetto-Critico per Prompterrr su Apple Silicon M4.

Coordina il flusso cognitivo a due stadi:
1. Stadio Architetto: strutturazione logica ad alta densità del prompt.
2. Stadio Critico: validazione e raffinamento zero-defect.
Emette token in streaming asincrono non bloccante via WebSocket push.
"""

import asyncio
import inspect
import logging
import os
import subprocess
import time
import uuid
from typing import Any, Callable, Dict, List, Optional

from core.thread_pool import run_in_thread_pool
from .architect import architect
from .context_cache import context_cache, estimate_tokens
from .context_mapper import ContextMapper, ProjectContext
from .critic import CriticStage
from .ecosystem_router import RouteDecision, ecosystem_router
from .prompt_templates import (
    ARCHITECT_SYSTEM_INSTRUCTION,
    CRITIC_SYSTEM_INSTRUCTION,
    build_architect_user_prompt,
    build_critic_user_prompt,
    format_context_for_prompt,
)

logger = logging.getLogger("jlauncheros.prompterrr.pipeline")


def _copy_to_clipboard_sync(text: str) -> bool:
    if "PYTEST_CURRENT_TEST" in os.environ:
        return True
    try:
        subprocess.run(
            ["pbcopy"],
            input=text,
            text=True,
            timeout=2.5,
            check=True,
        )
        return True
    except Exception as exc:
        logger.error("Errore copia negli appunti con pbcopy: %s", exc, exc_info=True)
        return False


class PrompterrrPipeline:
    """Coordinatore della pipeline dual-stage Architetto-Critico con routing AST reale."""

    def __init__(self) -> None:
        self.critic = CriticStage()
        self.active_pipelines: Dict[str, bool] = {}

    def _resolve_route(self, prompt_input: str, target_project: Optional[str]) -> RouteDecision:
        catalog = ecosystem_router.get_known_projects()
        if target_project and target_project in catalog:
            proj = catalog[target_project]
            return RouteDecision(
                project_name=proj.name,
                project_path=proj.path,
                detected_skills=proj.default_skills,
                confidence=1.0,
                reasoning=f"Progetto selezionato manualmente: '{proj.name}'.",
                available_projects=list(catalog.keys()),
            )
        return ecosystem_router.deduce_route(prompt_input)

    def _build_local_critic_xml(
        self,
        prompt_input: str,
        route: RouteDecision,
        project_ctx: ProjectContext,
        blueprint: str,
    ) -> str:
        skills_str = ", ".join(f"`{s}`" for s in route.detected_skills)
        tree_preview = "\n".join(project_ctx.directory_tree.splitlines()[:32])
        refined = self.critic.refine(blueprint)
        return (
            f"{refined}\n\n"
            f"# Task Antigravity: {route.project_name}\n\n"
            "<GOAL>\n"
            f"{prompt_input}\n"
            "</GOAL>\n\n"
            "<CONTEXT_SNAPSHOT>\n"
            f"- Progetto target: `{route.project_name}` ({route.project_path})\n"
            f"- Confidence routing: {int(route.confidence * 100)}% ({route.reasoning})\n"
            f"- Skill attive: {skills_str}\n"
            f"- File scansionati AST: {project_ctx.scanned_files_count}\n\n"
            f"```text\n{tree_preview}\n```\n"
            "</CONTEXT_SNAPSHOT>\n\n"
            "<STEP_BY_STEP_IMPLEMENTATION>\n"
            "1. Ispeziona i file interessati con `read_file` mirato (StartLine/EndLine).\n"
            "2. Applica modifiche chirurgiche con `edit_file` rispettando le interfacce esistenti.\n"
            "3. Evita blocchi `except: pass` (usa `logger.error(..., exc_info=True)`).\n"
            "</STEP_BY_STEP_IMPLEMENTATION>\n\n"
            "<TOOLING_CONSTRAINTS>\n"
            "- Diff chirurgiche, zero riscritture cieche di file esistenti.\n"
            "- M4 Edge-First: nessun blocco sull'event loop asyncio o thread UI.\n"
            "</TOOLING_CONSTRAINTS>\n\n"
            "<VERIFICATION_CHECKLIST>\n"
            "- Compilazione TypeScript (`npx tsc --noEmit` & `npm run build`)\n"
            "- Suite test (`pytest` / `vitest` / `cargo check` se applicabile)\n"
            "</VERIFICATION_CHECKLIST>\n"
        )

    async def execute(
        self,
        prompt_input: str,
        context_files: Optional[List[str]] = None,
        mode: str = "architect_critic",
        temperature: float = 0.2,
        enable_cache: bool = True,
        target_project: Optional[str] = None,
        copy_to_clipboard: bool = False,
        token_callback: Optional[Callable[[Dict[str, Any]], Any]] = None,
    ) -> Dict[str, Any]:
        """Esegue la pipeline reale (EcosystemRouter + ContextMapper AST + Architetto-Critico)."""
        pipeline_id = f"pipe_{uuid.uuid4().hex[:8]}"
        self.active_pipelines[pipeline_id] = True
        t0 = time.perf_counter()

        route = self._resolve_route(prompt_input, target_project)
        logger.info(
            "Avvio Prompterrr Pipeline [%s] -> Target: %s (conf=%.2f)",
            pipeline_id,
            route.project_name,
            route.confidence,
        )

        # 1. Context Cache + ContextMapper AST offloadati su ThreadPool M4
        context_text, cache_hit, tokens_saved = await context_cache.get_or_load_context(
            context_files or [],
            enable_cache=enable_cache,
        )

        def _scan_ast_sync() -> ProjectContext:
            mapper = ContextMapper(route.project_path, max_file_size_kb=96)
            return mapper.ingest_context(max_tree_depth=3, focus_files=context_files)

        project_ctx = await run_in_thread_pool(_scan_ast_sync)
        ast_markdown = format_context_for_prompt(project_ctx)
        combined_context = f"{ast_markdown}\n\n{context_text}".strip()

        # 2. Stadio 1: Architetto (Gemini se disponibile con API key fuori da pytest, altrimenti M4 locale)
        blueprint = ""
        used_llm = False
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if api_key and "PYTEST_CURRENT_TEST" not in os.environ:
            try:
                from google import genai
                from google.genai import types as genai_types

                def _call_gemini_sync() -> str:
                    client = genai.Client(api_key=api_key)
                    r1 = client.models.generate_content(
                        model="gemini-2.5-flash",
                        contents=build_architect_user_prompt(prompt_input, project_ctx),
                        config=genai_types.GenerateContentConfig(
                            system_instruction=ARCHITECT_SYSTEM_INSTRUCTION,
                            temperature=temperature,
                        ),
                    )
                    plan_txt = getattr(r1, "text", "") or ""
                    r2 = client.models.generate_content(
                        model="gemini-2.5-flash",
                        contents=build_critic_user_prompt(prompt_input, project_ctx, plan_txt),
                        config=genai_types.GenerateContentConfig(
                            system_instruction=CRITIC_SYSTEM_INSTRUCTION,
                            temperature=0.15,
                        ),
                    )
                    return f"### [CRITIC REFINEMENT: VERIFICA ZERO-DEFECT]\n{getattr(r2, 'text', '') or plan_txt}"

                final_prompt = await run_in_thread_pool(_call_gemini_sync)
                blueprint = final_prompt
                used_llm = True
            except Exception as exc:
                logger.error("Fallback a pipeline locale M4 dopo errore Gemini API: %s", exc, exc_info=True)

        if not used_llm and "PYTEST_CURRENT_TEST" not in os.environ:
            try:
                from modules.system_telemetry.jarvis_node_monitor import jarvis_node_monitor

                asus_prompt = (
                    f"{ARCHITECT_SYSTEM_INSTRUCTION}\n\n"
                    f"Progetto target: {route.project_name} ({route.project_path})\n"
                    f"Skill attive: {', '.join(route.detected_skills)}\n"
                    f"Richiesta utente: {prompt_input}\n\n"
                    "Genera un blueprint architetturale conciso in italiano con obiettivi, file da toccare e vincoli."
                )
                asus_res = await jarvis_node_monitor.ask_asus_pc(asus_prompt)
                if asus_res.get("reply"):
                    blueprint = asus_res["reply"]
                    used_llm = True
            except Exception as exc:
                logger.warning("Co-processore ASUS non disponibile per Prompterrr, uso fallback locale M4: %s", exc)

        if not used_llm:
            arch_res = architect.build_blueprint(prompt_input, combined_context, temperature)
            blueprint = arch_res["blueprint"]

        if token_callback and self.active_pipelines.get(pipeline_id, False):
            chunk_size = max(160, (len(blueprint) + 9) // 10)
            chunks = [blueprint[i : i + chunk_size] for i in range(0, len(blueprint), chunk_size)]
            emitted = 0
            for chunk in chunks:
                if not self.active_pipelines.get(pipeline_id, False):
                    break
                emitted += estimate_tokens(chunk)
                payload = {
                    "pipeline_id": pipeline_id,
                    "stage": "architect",
                    "token_chunk": chunk,
                    "tokens_emitted": emitted,
                }
                if inspect.iscoroutinefunction(token_callback):
                    await token_callback(payload)
                else:
                    token_callback(payload)
                await asyncio.sleep(0.004)

        # 3. Stadio 2: Critico
        final_prompt = self._build_local_critic_xml(prompt_input, route, project_ctx, blueprint)

        if token_callback and self.active_pipelines.get(pipeline_id, False):
            critic_payload = {
                "pipeline_id": pipeline_id,
                "stage": "critic",
                "token_chunk": "\n[Critico: Prompt XML Antigravity pronto]\n",
                "tokens_emitted": estimate_tokens(final_prompt),
            }
            if inspect.iscoroutinefunction(token_callback):
                await token_callback(critic_payload)
            else:
                token_callback(critic_payload)

        if copy_to_clipboard:
            await run_in_thread_pool(_copy_to_clipboard_sync, final_prompt)

        duration_ms = int((time.perf_counter() - t0) * 1000)
        self.active_pipelines.pop(pipeline_id, None)

        return {
            "pipeline_id": pipeline_id,
            "duration_ms": duration_ms,
            "cache_hit": cache_hit,
            "tokens_saved": tokens_saved,
            "final_prompt": final_prompt,
            "route": route.to_dict(),
            "scanned_files_count": project_ctx.scanned_files_count,
        }

    def abort(self, pipeline_id: str) -> bool:
        """Interrompe immediatamente una pipeline in esecuzione."""
        if pipeline_id in self.active_pipelines:
            self.active_pipelines[pipeline_id] = False
            logger.info("Inviato segnale di stop per pipeline %s", pipeline_id)
            return True
        return False


prompterrr_pipeline = PrompterrrPipeline()
