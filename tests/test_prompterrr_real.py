"""Suite unit & IPC tests per il motore reale Prompterrr AST (Fase 4A)."""

import json
from pathlib import Path

import pytest

from core.router import IPCRouter
from modules.prompterrr.context_mapper import ContextMapper
from modules.prompterrr.ecosystem_router import ecosystem_router
from modules.prompterrr.git_manager import GitSafetyManager


def test_ecosystem_router_deduce_route():
    r_jlauncher = ecosystem_router.deduce_route("Aggiungi shader 3D e notch blur su JLauncherOS")
    assert r_jlauncher.project_name == "JLauncherOS"
    assert r_jlauncher.confidence >= 0.7
    assert "jlauncher-engineer" in r_jlauncher.detected_skills

    r_unihub = ecosystem_router.deduce_route("Prepara quiz esonero Analisi Vaira su UniHubITPS con KaTeX")
    assert r_unihub.project_name == "UniHubITPS"
    assert "uni-itps-exam-engine" in r_unihub.detected_skills

    r_itps = ecosystem_router.deduce_route("Controlla socket TCP POSIX per consegna Reti G34")
    assert r_itps.project_name == "University_ITPS"


def test_context_mapper_ast_and_git_safety(tmp_path: Path):
    (tmp_path / "types.ts").write_text(
        "export interface VinylState {\n  rpm: 33 | 45;\n}\nexport const DEFAULT_SKIN = 'classic';\n",
        encoding="utf-8",
    )
    (tmp_path / "engine.py").write_text(
        "class AudioEngine:\n    def start(self):\n        pass\n\nasync def run_loop():\n    return True\n",
        encoding="utf-8",
    )
    (tmp_path / "GEMINI.md").write_text("# Regole Test\nZero silent failures.\n", encoding="utf-8")

    mapper = ContextMapper(tmp_path)
    ctx = mapper.ingest_context(max_tree_depth=2, focus_files=["engine.py"])
    assert "engine.py" in ctx.ast_symbols
    assert any("class AudioEngine" in s for s in ctx.ast_symbols["engine.py"])
    assert "types.ts" in ctx.ast_symbols
    assert "GEMINI.md" in ctx.markdown_rules
    assert "engine.py" in ctx.directory_tree

    assert GitSafetyManager.sanitize_branch_name("Add 3D Shader Stage!") == "agy-auto-add-3d-shader-stage"


@pytest.mark.asyncio
async def test_prompterrr_rpc_catalog_route_and_submit():
    router = IPCRouter(expected_auth_token="")

    cat_raw, _ = await router.dispatch(
        json.dumps({"jsonrpc": "2.0", "id": 1, "method": "prompterrr.getCatalog", "params": {}}),
        is_authenticated=True,
    )
    cat_res = json.loads(cat_raw)["result"]
    names = [p["name"] for p in cat_res["projects"]]
    assert "JLauncherOS" in names
    assert "UniHubITPS" in names
    assert "University_ITPS" in names

    route_raw, _ = await router.dispatch(
        json.dumps({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "prompterrr.deduceRoute",
            "params": {"prompt": "Ottimizza shader Three.js nel Vinyl Studio"},
        }),
        is_authenticated=True,
    )
    route_res = json.loads(route_raw)["result"]
    assert route_res["project_name"] == "JLauncherOS"

    sub_raw, _ = await router.dispatch(
        json.dumps({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "prompterrr.submitPrompt",
            "params": {
                "prompt_input": "Verifica routing AST Prompterrr su JLauncherOS",
                "target_project": "JLauncherOS",
                "context_files": ["backend/main.py"],
                "copy_to_clipboard": False,
            },
        }),
        is_authenticated=True,
    )
    sub_res = json.loads(sub_raw)["result"]
    assert sub_res["route"]["project_name"] == "JLauncherOS"
    assert sub_res["scanned_files_count"] >= 1
    assert "CRITIC REFINEMENT" in sub_res["final_prompt"]
    assert "<GOAL>" in sub_res["final_prompt"]
    assert "<VERIFICATION_CHECKLIST>" in sub_res["final_prompt"]
