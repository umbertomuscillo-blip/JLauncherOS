"""Handler JSON-RPC del namespace `prompterrr.*`."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel

from modules.prompterrr.pipeline import prompterrr_pipeline
from .common import HandlerFn, InvalidParamsError, parse_params


class ExecutePipelineParams(BaseModel):
    """Parametri per prompterrr.submitPrompt / prompterrr.executePipeline."""

    prompt_input: Optional[str] = None
    prompt: Optional[str] = None
    context_files: Optional[List[str]] = None
    mode: Optional[str] = "architect_critic"
    temperature: Optional[float] = 0.2
    enable_cache: Optional[bool] = True

    def get_prompt_text(self) -> str:
        return (self.prompt_input or self.prompt or "").strip()


class AbortPipelineParams(BaseModel):
    """Parametri per prompterrr.abortPipeline."""

    pipeline_id: str


async def handle_submit_prompt(router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Esegue la pipeline Prompterrr con streaming dei token via push WebSocket."""
    pipe_params = parse_params(ExecutePipelineParams, raw_params)
    prompt_text = pipe_params.get_prompt_text()
    if not prompt_text:
        raise InvalidParamsError("Invalid params: missing 'prompt' or 'prompt_input'")

    async def on_token_chunk(token_info: Dict[str, Any]) -> None:
        await router._emit_event("event.prompterrr.tokenStream", token_info)

    pipe_res = await prompterrr_pipeline.execute(
        prompt_input=prompt_text,
        context_files=pipe_params.context_files,
        mode=pipe_params.mode or "architect_critic",
        temperature=pipe_params.temperature if pipe_params.temperature is not None else 0.2,
        enable_cache=pipe_params.enable_cache if pipe_params.enable_cache is not None else True,
        token_callback=on_token_chunk,
    )
    await router._emit_event("event.prompterrr.pipelineComplete", pipe_res)
    return pipe_res


async def handle_abort_pipeline(_router: Any, raw_params: Dict[str, Any]) -> Dict[str, Any]:
    """Interrompe una pipeline Prompterrr attiva."""
    abort_params = parse_params(AbortPipelineParams, raw_params)
    aborted = prompterrr_pipeline.abort(abort_params.pipeline_id)
    return {
        "pipeline_id": abort_params.pipeline_id,
        "status": "aborted" if aborted else "not_found",
    }


PROMPTERRR_HANDLERS: Dict[str, HandlerFn] = {
    "prompterrr.submitPrompt": handle_submit_prompt,
    "prompterrr.executePipeline": handle_submit_prompt,
    "prompterrr.abortPipeline": handle_abort_pipeline,
}
