"""Handler JSON-RPC per `voice.*`, `shelf.*` e `spaces.*`."""

from typing import Any, Dict, Literal, Optional
from pydantic import BaseModel

from core.voice_engine import voice_engine
from modules.shelf import shelf_manager
from modules.spaces import spaces_manager
from .common import HandlerFn, InvalidParamsError, parse_params


class VoiceBargeInParams(BaseModel):
    source: Literal["keyboard", "vad_mic"] = "keyboard"


class VoiceSpeakProactiveParams(BaseModel):
    text: str
    force_vip: bool = True
    trigger_facetime_call: bool = False
    phone_target: Optional[str] = ""


class ShelfAddFileParams(BaseModel):
    name: str
    source_path: Optional[str] = None
    size_bytes: Optional[int] = 0


class ShelfItemParams(BaseModel):
    item_id: str


class ShelfPhoneInboxAddParams(BaseModel):
    name: str
    source_path: Optional[str] = None
    sender: Optional[str] = "Tailscale/ASUS"
    size_bytes: Optional[int] = 0


class ShelfOcrParams(BaseModel):
    path: str


class SpaceSwitchParams(BaseModel):
    space_id: str


class SpaceSaveParams(BaseModel):
    space: Dict[str, Any]


class SpaceImportParams(BaseModel):
    payload: Dict[str, Any]


async def handle_voice_start(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return await voice_engine.start_listening()


async def handle_voice_stop(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return await voice_engine.stop_listening()


async def handle_voice_barge_in(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(VoiceBargeInParams, raw_params)
    return await voice_engine.barge_in(source=p.source)


async def handle_voice_speak_proactive(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(VoiceSpeakProactiveParams, raw_params)
    return await voice_engine.speak_proactive(
        text=p.text,
        force_vip=p.force_vip,
        trigger_facetime_call=p.trigger_facetime_call,
        phone_target=p.phone_target or "",
    )


async def handle_shelf_get_files(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    files = shelf_manager.get_items()
    return {"items": files, "count": len(files)}


async def handle_shelf_add_file(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(ShelfAddFileParams, raw_params)
    return shelf_manager.add_file(name=p.name, source_path=p.source_path, size_bytes=p.size_bytes or 0)


async def handle_shelf_remove_file(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(ShelfItemParams, raw_params)
    removed = shelf_manager.remove_item(p.item_id)
    return {"success": removed, "item_id": p.item_id}


async def handle_shelf_clear(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    return {"success": shelf_manager.clear()}


async def handle_shelf_airdrop(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(ShelfItemParams, raw_params)
    return await shelf_manager.airdrop_file_async(p.item_id)


async def handle_shelf_get_phone_inbox(_router: Any, _raw_params: Dict[str, Any]) -> Dict[str, Any]:
    items = shelf_manager.get_phone_inbox()
    return {"items": items, "count": len(items), "inbox_dir": shelf_manager.phone_inbox_dir}


async def handle_shelf_add_phone_inbox(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(ShelfPhoneInboxAddParams, raw_params)
    return shelf_manager.add_phone_inbox_item(
        name=p.name,
        source_path=p.source_path,
        sender=p.sender or "Tailscale/ASUS",
        size_bytes=p.size_bytes or 0,
    )


async def handle_shelf_ocr_screenshot(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(ShelfOcrParams, raw_params)
    return await shelf_manager.ocr_screenshot_async(p.path)


async def handle_spaces_get(_router: Any, _raw_params: Dict[str, Any]) -> Any:
    return spaces_manager.get_all_spaces()


async def handle_spaces_switch(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SpaceSwitchParams, raw_params)
    active_space = spaces_manager.switch_space(p.space_id)
    if not active_space:
        raise InvalidParamsError(f"Space '{p.space_id}' non trovato")
    return active_space


async def handle_spaces_save(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SpaceSaveParams, raw_params)
    return spaces_manager.save_space(p.space)


async def handle_spaces_delete(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    p = parse_params(SpaceSwitchParams, raw_params)
    deleted = spaces_manager.delete_space(p.space_id)
    return {"success": deleted, "space_id": p.space_id}


async def handle_spaces_batch_launch(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SpaceSwitchParams, raw_params)
    return await spaces_manager.batch_launch_workflow_async(p.space_id)


async def handle_spaces_export(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SpaceSwitchParams, raw_params)
    return spaces_manager.export_space(p.space_id)


async def handle_spaces_import(_router: Any, raw_params: Dict[str, Any]) -> Any:
    p = parse_params(SpaceImportParams, raw_params)
    return spaces_manager.import_space(p.payload)


VOICE_SHELF_SPACES_HANDLERS: Dict[str, HandlerFn] = {
    "voice.startListening": handle_voice_start,
    "voice.stopListening": handle_voice_stop,
    "voice.bargeIn": handle_voice_barge_in,
    "voice.speakProactive": handle_voice_speak_proactive,
    "shelf.getFiles": handle_shelf_get_files,
    "shelf.addFile": handle_shelf_add_file,
    "shelf.removeFile": handle_shelf_remove_file,
    "shelf.clear": handle_shelf_clear,
    "shelf.airDropFile": handle_shelf_airdrop,
    "shelf.getPhoneInbox": handle_shelf_get_phone_inbox,
    "shelf.addPhoneInboxItem": handle_shelf_add_phone_inbox,
    "shelf.ocrScreenshot": handle_shelf_ocr_screenshot,
    "spaces.getSpaces": handle_spaces_get,
    "spaces.switchSpace": handle_spaces_switch,
    "spaces.saveSpace": handle_spaces_save,
    "spaces.deleteSpace": handle_spaces_delete,
    "spaces.batchLaunchWorkflow": handle_spaces_batch_launch,
    "spaces.exportSpace": handle_spaces_export,
    "spaces.importSpace": handle_spaces_import,
}
