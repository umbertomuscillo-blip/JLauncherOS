"""Unit tests per Paperclip Agent Architecture, Social Reel Harvester e WZ Business Connector."""

import asyncio
import json
import pytest
from core.agent_org import AgentRole, agent_orchestrator
from modules.social_ingest.reel_harvester import reel_harvester
from modules.whatsapp_wz.wz_connector import WZButtonAction, wz_connector
from core.router import IPCRouter


@pytest.mark.asyncio
async def test_agent_org_chart_and_classification():
    """Verifica l'organigramma degli agenti e il routing zero-token."""
    chart = agent_orchestrator.get_org_chart()
    assert len(chart) == 6
    roles = [a["role"] for a in chart]
    assert AgentRole.SYSADMIN.value in roles
    assert AgentRole.SOCIALSCOUT.value in roles
    assert AgentRole.WZBUSINESS.value in roles
    assert AgentRole.UNISTEM.value in roles
    assert AgentRole.CODEDEV.value in roles
    assert AgentRole.AMBIENTNOTCH.value in roles

    # Verifica classificazione zero-token
    assert agent_orchestrator.classify_intent_zero_token("Ho salvato questo reel su tiktok") == AgentRole.SOCIALSCOUT
    assert agent_orchestrator.classify_intent_zero_token("Invia un messaggio su whatsapp al gruppo") == AgentRole.WZBUSINESS
    assert agent_orchestrator.classify_intent_zero_token("Pulisci la cache xcode e spazio disco") == AgentRole.SYSADMIN
    assert agent_orchestrator.classify_intent_zero_token("Spiegami la derivata dell'esame di matematica") == AgentRole.UNISTEM
    assert agent_orchestrator.classify_intent_zero_token("Fai girare il vinile a 33 giri sul notch") == AgentRole.AMBIENTNOTCH
    assert agent_orchestrator.classify_intent_zero_token("Accendi i LED della scrivania in modalità bass pulse") == AgentRole.AMBIENTNOTCH
    assert agent_orchestrator.classify_intent_zero_token("Esegui pytest e compila con cargo") == AgentRole.CODEDEV


@pytest.mark.asyncio
async def test_agent_ticket_lifecycle():
    """Verifica il ciclo di vita del TaskTicket con budget token."""
    ticket = await agent_orchestrator.dispatch(
        prompt="Analizza i video di TikTok salvati",
        target_role=AgentRole.SOCIALSCOUT,
        budget_tokens=1500,
    )
    assert ticket.assigned_to == AgentRole.SOCIALSCOUT
    assert ticket.status == "pending"
    assert ticket.token_budget == 1500

    executed = await agent_orchestrator.execute_ticket(ticket.task_id)
    assert executed.status == "completed"
    assert executed.result is not None
    assert executed.result["handled_by"] == AgentRole.SOCIALSCOUT.value


@pytest.mark.asyncio
async def test_reel_harvester_ingest_and_report(tmp_path):
    """Verifica l'ingestione di URL e importazione di export JSON."""
    harvester = reel_harvester
    # Test ingest URL
    card = await harvester.ingest_url("https://www.tiktok.com/@user/video/1234567890")
    assert card.platform == "tiktok"
    assert "tiktok" in card.source_url

    # Test export report
    report = harvester.export_markdown_report()
    assert "# 💡 Vault Idee Reel & TikTok" in report
    assert "TIKTOK" in report

    # Test export JSON batch
    mock_export = [
        {"Link": "https://www.instagram.com/reel/C123456789/", "Title": "Nuovo widget notch"},
        {"Link": "https://www.tiktok.com/@coder/video/987654321", "Title": "Auto refactor prompt"},
    ]
    imported = harvester.ingest_export_json(mock_export)
    assert len(imported) == 2
    assert imported[0].platform == "instagram"

    # Test ingest raw notes (URL + descrizione dell'utente)
    raw_notes = """
    https://www.tiktok.com/@designer/video/111222333 - Animazione liquida per il Notch quando si clicca il timer
    https://www.instagram.com/reel/XYZ789/
    Visualizzatore audio con onde circolari per il Vinyl Studio
    """
    notes_cards = harvester.ingest_raw_notes(raw_notes)
    assert len(notes_cards) == 2
    assert "Animazione liquida" in notes_cards[0].title
    assert notes_cards[0].target_subsystem == "Notch_UI"
    assert "onde circolari" in notes_cards[1].description


@pytest.mark.asyncio
async def test_wz_connector_lifecycle():
    """Verifica webhook, invio messaggi e bottoni interattivi."""
    wz = wz_connector

    # Test verifica webhook
    assert wz.verify_webhook("subscribe", "JARVIS_WZ_SECRET_2026", "test_challenge") == "test_challenge"
    assert wz.verify_webhook("subscribe", "wrong_token", "test_challenge") is None

    # Test invio testo e bottoni
    await wz.send_text("+393330000000", "Ciao da JARVIS Mark VII")
    await wz.send_interactive_buttons(
        to="+393330000000",
        header="Notifica Task",
        body="Vuoi trasformare il reel in task?",
        buttons=[WZButtonAction(id="btn_yes", title="Sì"), WZButtonAction(id="btn_no", title="No")],
    )
    queue = wz.get_outbound_queue()
    assert len(queue) >= 2


@pytest.mark.asyncio
async def test_router_agent_and_social_rpc():
    """Verifica i metodi JSON-RPC esposti via IPCRouter."""
    router = IPCRouter(expected_auth_token="test_secret")

    # 1. agent.getOrgChart
    req = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "agent.getOrgChart"})
    resp_str, _ = await router.dispatch(req, is_authenticated=True)
    resp = json.loads(resp_str)
    assert "result" in resp
    assert len(resp["result"]) == 6

    # 2. social.listIdeas
    req2 = json.dumps({"jsonrpc": "2.0", "id": 2, "method": "social.listIdeas"})
    resp_str2, _ = await router.dispatch(req2, is_authenticated=True)
    resp2 = json.loads(resp_str2)
    assert "result" in resp2
    assert isinstance(resp2["result"], list)

    # 3. wz.sendText
    req3 = json.dumps({
        "jsonrpc": "2.0",
        "id": 3,
        "method": "wz.sendText",
        "params": {"to": "+39123456789", "text": "Test RPC"}
    })
    resp_str3, _ = await router.dispatch(req3, is_authenticated=True)
    resp3 = json.loads(resp_str3)
    assert "result" in resp3
    assert resp3["result"]["status"] == "queued"


@pytest.mark.asyncio
async def test_social_create_task_and_keyframes():
    """Verifica la creazione di un task operativo da una IdeaCard e l'estrazione keyframes."""
    card = await reel_harvester.ingest_url("https://www.tiktok.com/@test/video/99887766")
    
    # 1. Estrazione keyframes
    kfs = reel_harvester.extract_keyframes_local(card.id, count=3)
    assert len(kfs) == 3

    # 2. Creazione task per CodeDevAgent
    task = await reel_harvester.create_task_from_idea(
        idea_id=card.id,
        target_subagent="CodeDevAgent",
        custom_instructions="Usa React 18 e Tailwind v4",
    )
    assert task["status"] == "completed"
    assert task["assigned_to"] == "CodeDevAgent"


@pytest.mark.asyncio
async def test_agent_collaboration_and_voice_pipeline():
    """Verifica la collaborazione inter-agente visibile e la pipeline vocale bidirezionale."""
    # 1. Collaborazione inter-agente
    collab = await agent_orchestrator.collaborate_on_task(
        prompt="Sviluppa nuovo componente animato per il Launcher",
    )
    assert collab["status"] == "completed"
    assert len(collab["dialogue"]) == 3
    assert collab["dialogue"][0]["sender"] in [r.value for r in AgentRole]

    # 2. Pipeline vocale bidirezionale WZ
    res = await wz_connector.process_incoming_voice_note(
        sender="+393400000000",
        audio_path_or_text="Pulisci la cache xcode sul Mac",
    )
    assert "task_id" in res
    assert res["handled_by"] == AgentRole.SYSADMIN.value
    assert "reply_text" in res
    assert "audio_reply_path" in res

    # 3. Canale Telegram
    tg_res = await wz_connector.send_telegram_text(chat_id="123456", text="Notifica Telegram")
    assert tg_res["channel"] == "telegram"
    assert tg_res["status"] == "queued"


@pytest.mark.asyncio
async def test_router_new_voice_and_collaboration_rpc():
    """Verifica le nuove RPC su router per vocali, Telegram e collaborazione."""
    router = IPCRouter(expected_auth_token="test_secret")

    # 1. agent.collaborate
    req_collab = json.dumps({
        "jsonrpc": "2.0",
        "id": 10,
        "method": "agent.collaborate",
        "params": {"prompt": "Nuovo widget meteo per la Dynamic Island"}
    })
    res_str, _ = await router.dispatch(req_collab, is_authenticated=True)
    res = json.loads(res_str)
    assert "result" in res
    assert "dialogue" in res["result"]

    # 2. wz.sendVoiceNote
    req_voice = json.dumps({
        "jsonrpc": "2.0",
        "id": 11,
        "method": "wz.sendVoiceNote",
        "params": {"to": "+393400000000", "audio_path": "/tmp/test.aiff"}
    })
    res_voice_str, _ = await router.dispatch(req_voice, is_authenticated=True)
    res_voice = json.loads(res_voice_str)
    assert res_voice["result"]["type"] == "audio"

    # 3. telegram.sendVoice
    req_tg_voice = json.dumps({
        "jsonrpc": "2.0",
        "id": 12,
        "method": "telegram.sendVoice",
        "params": {"chat_id": "999888", "audio_path": "/tmp/test_tg.ogg"}
    })
    res_tg_str, _ = await router.dispatch(req_tg_voice, is_authenticated=True)
    res_tg = json.loads(res_tg_str)
    assert res_tg["result"]["channel"] == "telegram"

    # 4. voice.bargeIn (keyboard & vad_mic)
    req_barge_kbd = json.dumps({
        "jsonrpc": "2.0",
        "id": 13,
        "method": "voice.bargeIn",
        "params": {"source": "keyboard"}
    })
    res_bk_str, _ = await router.dispatch(req_barge_kbd, is_authenticated=True)
    res_bk = json.loads(res_bk_str)
    assert res_bk["result"]["interrupted"] is True
    assert res_bk["result"]["source"] == "keyboard"
    assert res_bk["result"]["state"] == "idle"

    req_barge_vad = json.dumps({
        "jsonrpc": "2.0",
        "id": 14,
        "method": "voice.bargeIn",
        "params": {"source": "vad_mic"}
    })
    res_bv_str, _ = await router.dispatch(req_barge_vad, is_authenticated=True)
    res_bv = json.loads(res_bv_str)
    assert res_bv["result"]["interrupted"] is True
    assert res_bv["result"]["source"] == "vad_mic"
    assert res_bv["result"]["state"] == "listening"

    # 5. system.openLiveTreemap
    req_treemap = json.dumps({
        "jsonrpc": "2.0",
        "id": 15,
        "method": "system.openLiveTreemap",
        "params": {"open_browser": False}
    })
    res_tm_str, _ = await router.dispatch(req_treemap, is_authenticated=True)
    res_tm = json.loads(res_tm_str)
    assert res_tm["result"]["status"] == "ok"
    assert res_tm["result"]["agents_count"] == 6

