"""Handler JSON-RPC per `agent.*`, `social.*`, `wz.*` e `telegram.*`."""

from typing import Any, Dict, List, Literal, Optional, Union
from pydantic import BaseModel

from core.agent_org import AgentRole, agent_orchestrator
from modules.social_ingest.reel_harvester import reel_harvester
from modules.whatsapp_wz.wz_connector import WZButtonAction, wz_connector
from .common import HandlerFn, parse_params


class AgentDispatchParams(BaseModel):
    prompt: str
    target_role: Optional[str] = None
    budget_tokens: Optional[int] = None


class AgentTicketParams(BaseModel):
    task_id: str


class AgentCollaborateParams(BaseModel):
    prompt: str
    primary_role: Optional[str] = None
    partner_role: Optional[str] = None


class AgentApprovalParams(BaseModel):
    task_id: str
    decision: Literal["approve", "reject"]


class SocialIngestUrlParams(BaseModel):
    url: str
    cookies_browser: Optional[str] = None


class SocialExportJsonParams(BaseModel):
    json_data: Union[str, Dict[str, Any], List[Any]]


class SocialSyncNotesToAsusParams(BaseModel):
    items: List[Dict[str, Any]]


class SocialIngestNotesParams(BaseModel):
    raw_text: str


class SocialCreateTaskParams(BaseModel):
    idea_id: str
    target_subagent: Optional[str] = None
    custom_instructions: Optional[str] = None


class SocialExtractKeyframesParams(BaseModel):
    idea_id: str
    video_path: Optional[str] = None
    count: int = 4


class WzSendTextParams(BaseModel):
    to: str
    text: str


class WzSendButtonsParams(BaseModel):
    to: str
    body: str
    buttons: List[Dict[str, str]]
    header: Optional[str] = None


class WzSendVoiceNoteParams(BaseModel):
    to: str
    audio_path: str
    caption: Optional[str] = None


class WzProcessVoiceNoteParams(BaseModel):
    sender: str
    audio_path_or_text: str


class WzCollaborateReportParams(BaseModel):
    to_channel: Literal["whatsapp", "telegram"] = "whatsapp"
    recipient_id: str
    prompt: str


class TelegramSendTextParams(BaseModel):
    chat_id: str
    text: str


class TelegramSendVoiceParams(BaseModel):
    chat_id: str
    audio_path: str
    caption: Optional[str] = None


async def handle_agent_org_chart(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return agent_orchestrator.get_org_chart()


async def handle_agent_dispatch(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(AgentDispatchParams, raw_params)
    target_role = AgentRole(p.target_role) if p.target_role else None
    ticket = await agent_orchestrator.dispatch(
        prompt=p.prompt,
        target_role=target_role,
        budget_tokens=p.budget_tokens,
    )
    return ticket.model_dump()


async def handle_agent_execute(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(AgentTicketParams, raw_params)
    ticket = await agent_orchestrator.execute_ticket(p.task_id)
    return ticket.model_dump()


async def handle_agent_list_tickets(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return agent_orchestrator.list_tickets()


async def handle_agent_resolve_approval(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Risolve in 1 clic un'approvazione pendente di un subagente dal Notch (Sprint 3.1)."""
    p = parse_params(AgentApprovalParams, raw_params)
    result_payload: Dict[str, Any] = {
        "task_id": p.task_id,
        "decision": p.decision,
        "status": "approved" if p.decision == "approve" else "rejected",
    }
    if p.decision == "approve":
        try:
            ticket = await agent_orchestrator.execute_ticket(p.task_id)
            result_payload["ticket"] = ticket.model_dump()
        except Exception:
            # Se il task_id non corrisponde a un ticket locale ancora accodato, ritorna comunque esito positivo
            pass
    router.schedule_event("event.agent.approvalResolved", result_payload)
    return result_payload


async def handle_agent_get_ticket(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(AgentTicketParams, raw_params)
    return agent_orchestrator.get_ticket(p.task_id)


async def handle_agent_collaborate(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(AgentCollaborateParams, raw_params)
    prim_role = AgentRole(p.primary_role) if p.primary_role else None
    part_role = AgentRole(p.partner_role) if p.partner_role else None
    return await agent_orchestrator.collaborate_on_task(
        prompt=p.prompt,
        primary_role=prim_role,
        partner_role=part_role,
    )


async def handle_agent_collab_history(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return agent_orchestrator.get_collaboration_history()


async def handle_social_ingest_url(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SocialIngestUrlParams, raw_params)
    card = await reel_harvester.ingest_url(p.url, cookies_browser=p.cookies_browser)
    return card.model_dump()


async def handle_social_list_ideas(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    await reel_harvester.pull_ideas_from_asus()
    return [i.model_dump() for i in reel_harvester.list_ideas()]


async def handle_social_pull_from_asus(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return await reel_harvester.pull_ideas_from_asus()


async def handle_social_export_report(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return {"report": reel_harvester.export_markdown_report()}


async def handle_social_ingest_export_json(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SocialExportJsonParams, raw_params)
    cards = reel_harvester.ingest_export_json(p.json_data)
    return [c.model_dump() for c in cards]


async def handle_social_ingest_notes(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SocialIngestNotesParams, raw_params)
    cards = reel_harvester.ingest_raw_notes(p.raw_text)
    return [c.model_dump() for c in cards]


async def handle_social_create_task(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SocialCreateTaskParams, raw_params)
    return await reel_harvester.create_task_from_idea(
        idea_id=p.idea_id,
        target_subagent=p.target_subagent,
        custom_instructions=p.custom_instructions,
    )


async def handle_social_extract_keyframes(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SocialExtractKeyframesParams, raw_params)
    keyframes = reel_harvester.extract_keyframes_local(
        idea_id=p.idea_id,
        video_path=p.video_path,
        count=p.count,
    )
    return {"keyframes": keyframes}


async def handle_social_sync_notes_to_asus(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SocialSyncNotesToAsusParams, raw_params)
    return await reel_harvester.forward_links_to_asus_rnd(p.items)


async def handle_wz_send_text(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(WzSendTextParams, raw_params)
    return await wz_connector.send_text(to=p.to, text=p.text)


async def handle_wz_send_buttons(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(WzSendButtonsParams, raw_params)
    btn_objects = [WZButtonAction(id=b.get("id", "btn"), title=b.get("title", "Opzione")) for b in p.buttons]
    return await wz_connector.send_interactive_buttons(
        to=p.to,
        body=p.body,
        buttons=btn_objects,
        header=p.header,
    )


async def handle_wz_send_voice(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(WzSendVoiceNoteParams, raw_params)
    return await wz_connector.send_voice_note(to=p.to, audio_path=p.audio_path, caption=p.caption)


async def handle_wz_process_voice(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(WzProcessVoiceNoteParams, raw_params)
    return await wz_connector.process_incoming_voice_note(
        sender=p.sender,
        audio_path_or_text=p.audio_path_or_text,
    )


async def handle_wz_collaborate_report(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(WzCollaborateReportParams, raw_params)
    return await wz_connector.collaborate_and_report_to_chat(
        to_channel=p.to_channel,
        recipient_id=p.recipient_id,
        prompt=p.prompt,
    )


async def handle_telegram_send_text(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(TelegramSendTextParams, raw_params)
    return await wz_connector.send_telegram_text(chat_id=p.chat_id, text=p.text)


async def handle_telegram_send_voice(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(TelegramSendVoiceParams, raw_params)
    return await wz_connector.send_telegram_voice(
        chat_id=p.chat_id,
        audio_path=p.audio_path,
        caption=p.caption,
    )


async def handle_wz_outbound_queue(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return wz_connector.get_outbound_queue()


AGENT_SOCIAL_WZ_HANDLERS: Dict[str, HandlerFn] = {
    "agent.getOrgChart": handle_agent_org_chart,
    "agent.dispatchTask": handle_agent_dispatch,
    "agent.executeTicket": handle_agent_execute,
    "agent.listTickets": handle_agent_list_tickets,
    "agent.getTicket": handle_agent_get_ticket,
    "agent.collaborate": handle_agent_collaborate,
    "agent.getCollaborationHistory": handle_agent_collab_history,
    "agent.resolveApproval": handle_agent_resolve_approval,
    "social.ingestUrl": handle_social_ingest_url,
    "social.listIdeas": handle_social_list_ideas,
    "social.exportReport": handle_social_export_report,
    "social.ingestExportJson": handle_social_ingest_export_json,
    "social.ingestRawNotes": handle_social_ingest_notes,
    "social.createTaskFromIdea": handle_social_create_task,
    "social.extractKeyframes": handle_social_extract_keyframes,
    "social.syncNotesToAsus": handle_social_sync_notes_to_asus,
    "social.pullIdeasFromAsus": handle_social_pull_from_asus,
    "wz.sendText": handle_wz_send_text,
    "wz.sendButtons": handle_wz_send_buttons,
    "wz.sendVoiceNote": handle_wz_send_voice,
    "wz.processVoiceNote": handle_wz_process_voice,
    "wz.collaborateReport": handle_wz_collaborate_report,
    "wz.getOutboundQueue": handle_wz_outbound_queue,
    "telegram.sendText": handle_telegram_send_text,
    "telegram.sendVoice": handle_telegram_send_voice,
}
