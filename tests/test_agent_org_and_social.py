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
