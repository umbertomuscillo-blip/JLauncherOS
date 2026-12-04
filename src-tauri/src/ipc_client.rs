#![deny(clippy::unwrap_used)]

//! Client WebSocket unico in Rust verso il daemon Python (`ws://127.0.0.1:8765/ws`).
//! Mantiene una sola connessione autenticata immune da App Nap di WebKit,
//! esponendo `daemon_rpc_call` alle WebView e rilanciando i push event via `daemon://event`.

use crate::sidecar_manager::SidecarState;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use tokio::sync::{mpsc, oneshot, Notify};
use tokio_tungstenite::{connect_async, tungstenite::Message};

pub const DAEMON_STATUS_EVENT: &str = "daemon://status";
pub const DAEMON_PUSH_EVENT: &str = "daemon://event";
const WS_URL: &str = "ws://127.0.0.1:8765/ws";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DaemonStatusPayload {
    pub status: String,
    pub focus_mode: String,
    pub last_rtt_ms: Option<f64>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DaemonPushPayload {
    pub method: String,
    pub params: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RpcCallResponse {
    pub result: Value,
    pub rtt_ms: f64,
}

struct PendingRpc {
    tx: oneshot::Sender<Result<RpcCallResponse, String>>,
    started_at: Instant,
}

pub struct IpcClientState {
    running: AtomicBool,
    next_id: AtomicU64,
    outbound_tx: Mutex<Option<mpsc::UnboundedSender<String>>>,
    pending: Mutex<HashMap<u64, PendingRpc>>,
    status: Mutex<DaemonStatusPayload>,
    reconnect_notify: Notify,
}

impl Default for IpcClientState {
    fn default() -> Self {
        Self {
            running: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            outbound_tx: Mutex::new(None),
            pending: Mutex::new(HashMap::new()),
            status: Mutex::new(DaemonStatusPayload {
                status: "DISCONNECTED".to_string(),
                focus_mode: "NORMAL".to_string(),
                last_rtt_ms: None,
                error: None,
            }),
            reconnect_notify: Notify::new(),
        }
    }
}

impl IpcClientState {
    fn set_status(&self, app: &AppHandle, status: &str, error: Option<String>) {
        let payload = {
            let mut guard = self.status.lock().unwrap_or_else(|p| p.into_inner());
            guard.status = status.to_string();
            guard.error = error;
            guard.clone()
        };
        let _ = app.emit(DAEMON_STATUS_EVENT, &payload);
    }

    fn set_authenticated(&self, app: &AppHandle, focus_mode: String, rtt_ms: f64) {
        let payload = {
            let mut guard = self.status.lock().unwrap_or_else(|p| p.into_inner());
            guard.status = "AUTHENTICATED".to_string();
            guard.focus_mode = focus_mode;
            guard.last_rtt_ms = Some(rtt_ms);
            guard.error = None;
            guard.clone()
        };
        let _ = app.emit(DAEMON_STATUS_EVENT, &payload);
    }

    fn update_focus_mode(&self, app: &AppHandle, focus_mode: &str) {
        if !matches!(focus_mode, "NORMAL" | "DEEP_WORK" | "STUDY") {
            return;
        }
        let payload = {
            let mut guard = self.status.lock().unwrap_or_else(|p| p.into_inner());
            if guard.focus_mode == focus_mode {
                return;
            }
            guard.focus_mode = focus_mode.to_string();
            guard.clone()
        };
        let _ = app.emit(DAEMON_STATUS_EVENT, &payload);
    }

    fn fail_all_pending(&self, reason: &str) {
        let mut guard = self.pending.lock().unwrap_or_else(|p| p.into_inner());
        for (_, p) in guard.drain() {
            let _ = p.tx.send(Err(reason.to_string()));
        }
    }
}

pub fn start(app: &AppHandle, client: Arc<IpcClientState>, sidecar: SidecarState) {
    if client.running.swap(true, Ordering::AcqRel) {
        return;
    }
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut backoff_ms = 250u64;
        while client.running.load(Ordering::Acquire) {
            client.set_status(&app_handle, "CONNECTING", None);
            match connect_async(WS_URL).await {
                Ok((ws_stream, _)) => {
                    backoff_ms = 250;
                    client.set_status(&app_handle, "CONNECTED", None);
                    let (mut write, mut read) = ws_stream.split();
                    let (out_tx, mut out_rx) = mpsc::unbounded_channel::<String>();
                    {
                        let mut guard = client.outbound_tx.lock().unwrap_or_else(|p| p.into_inner());
                        *guard = Some(out_tx.clone());
                    }

                    // Handshake di autenticazione immediato
                    let token = sidecar.get_ipc_secret().ok().flatten().unwrap_or_default();
                    let hs_id = client.next_id.fetch_add(1, Ordering::Relaxed);
                    let hs_started = Instant::now();
                    let (hs_tx, hs_rx) = oneshot::channel();
                    {
                        let mut p = client.pending.lock().unwrap_or_else(|e| e.into_inner());
                        p.insert(
                            hs_id,
                            PendingRpc {
                                tx: hs_tx,
                                started_at: hs_started,
                            },
                        );
                    }
                    let hs_payload = json!({
                        "jsonrpc": "2.0",
                        "id": hs_id,
                        "method": "system.handshake",
                        "params": {
                            "auth_token": token,
                            "client_version": "1.0.0"
                        }
                    });
                    let _ = out_tx.send(hs_payload.to_string());

                    let writer_task = tauri::async_runtime::spawn(async move {
                        while let Some(msg) = out_rx.recv().await {
                            if write.send(Message::Text(msg.into())).await.is_err() {
                                break;
                            }
                        }
                    });

                    // Monitora risposta handshake in background
                    let app_hs = app_handle.clone();
                    let client_hs = client.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Ok(Ok(Ok(res))) = tokio::time::timeout(Duration::from_secs(4), hs_rx).await {
                            let status = res.result.get("status").and_then(|v| v.as_str()).unwrap_or("");
                            if status == "authenticated" {
                                let mode = res
                                    .result
                                    .get("system_mode")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("NORMAL")
                                    .to_string();
                                client_hs.set_authenticated(&app_hs, mode, res.rtt_ms);
                            } else {
                                client_hs.set_status(&app_hs, "ERROR", Some("Handshake rifiutato".into()));
                            }
                        }
                    });

                    while client.running.load(Ordering::Acquire) {
                        tokio::select! {
                            msg_opt = read.next() => {
                                match msg_opt {
                                    Some(Ok(Message::Text(txt))) => {
                                        handle_incoming_message(&app_handle, &client, &txt);
                                    }
                                    Some(Ok(Message::Close(_))) | None => break,
                                    Some(Err(e)) => {
                                        log::warn!("[ipc_client] Errore lettura WebSocket: {e}");
                                        break;
                                    }
                                    _ => {}
                                }
                            }
                            _ = client.reconnect_notify.notified() => {
                                break;
                            }
                        }
                    }

                    writer_task.abort();
                    {
                        let mut guard = client.outbound_tx.lock().unwrap_or_else(|p| p.into_inner());
                        *guard = None;
                    }
                    client.fail_all_pending("Connessione WebSocket chiusa");
                    client.set_status(&app_handle, "DISCONNECTED", None);
                }
                Err(e) => {
                    client.set_status(
                        &app_handle,
                        "DISCONNECTED",
                        Some(format!("Daemon non raggiungibile: {e}")),
                    );
                }
            }

            if !client.running.load(Ordering::Acquire) {
                break;
            }
            tokio::select! {
                _ = tokio::time::sleep(Duration::from_millis(backoff_ms)) => {}
                _ = client.reconnect_notify.notified() => {}
            }
            backoff_ms = ((backoff_ms as f64) * 1.5).min(2000.0) as u64;
        }
    });
}

fn handle_incoming_message(app: &AppHandle, client: &IpcClientState, raw: &str) {
    let Ok(val) = serde_json::from_str::<Value>(raw) else {
        return;
    };

    if let Some(id) = val.get("id").and_then(|v| v.as_u64()) {
        let pending = {
            let mut guard = client.pending.lock().unwrap_or_else(|p| p.into_inner());
            guard.remove(&id)
        };
        if let Some(p) = pending {
            let rtt_ms = (p.started_at.elapsed().as_secs_f64() * 1000.0 * 100.0).round() / 100.0;
            if let Some(err) = val.get("error") {
                let _ = p.tx.send(Err(err.to_string()));
            } else {
                let result = val.get("result").cloned().unwrap_or(Value::Null);
                if let Some(mode) = result.get("active_mode").and_then(|v| v.as_str()) {
                    client.update_focus_mode(app, mode);
                }
                {
                    let mut st = client.status.lock().unwrap_or_else(|e| e.into_inner());
                    st.last_rtt_ms = Some(rtt_ms);
                }
                let _ = p.tx.send(Ok(RpcCallResponse { result, rtt_ms }));
            }
        }
    } else if let Some(method) = val.get("method").and_then(|v| v.as_str()) {
        let params = val.get("params").cloned().unwrap_or(Value::Null);
        if method == "event.system.focusChanged" {
            if let Some(mode) = params.get("active_mode").and_then(|v| v.as_str()) {
                client.update_focus_mode(app, mode);
            }
        }
        let _ = app.emit(
            DAEMON_PUSH_EVENT,
            DaemonPushPayload {
                method: method.to_string(),
                params,
            },
        );
    }
}

pub fn stop(client: &IpcClientState) {
    client.running.store(false, Ordering::Release);
    client.reconnect_notify.notify_waiters();
}

#[tauri::command]
pub async fn daemon_rpc_call(
    state: State<'_, Arc<IpcClientState>>,
    method: String,
    params: Option<Value>,
) -> Result<RpcCallResponse, String> {
    let tx = {
        let guard = state.outbound_tx.lock().unwrap_or_else(|p| p.into_inner());
        guard.clone()
    }
    .ok_or_else(|| "Daemon Python non connesso".to_string())?;

    let id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let (resp_tx, resp_rx) = oneshot::channel();
    {
        let mut guard = state.pending.lock().unwrap_or_else(|p| p.into_inner());
        guard.insert(
            id,
            PendingRpc {
                tx: resp_tx,
                started_at: Instant::now(),
            },
        );
    }

    let payload = json!({
        "jsonrpc": "2.0",
        "id": id,
        "method": method,
        "params": params.unwrap_or_else(|| json!({})),
    });

    if tx.send(payload.to_string()).is_err() {
        let mut guard = state.pending.lock().unwrap_or_else(|p| p.into_inner());
        guard.remove(&id);
        return Err("Invio RPC al daemon fallito".to_string());
    }

    let timeout_secs = if method == "system.askAsusPc" || method.starts_with("prompterrr") {
        45
    } else if method == "system.getJarvisNodeTelemetry"
        || method == "system.syncContextToAsus"
        || method == "system.getAsusReports"
        || method == "system.getSecretaryHub"
        || method == "system.triggerPhoneCall"
        || method == "system.decideCalendarProposal"
        || method == "system.saveLearnedShortcut"
        || method == "system.updateVipConfig"
        || method == "system.getHangingScreenshots"
        || method == "voice.speakProactive"
        || method == "system.loginMiWifiRouter"
        || method == "social.syncNotesToAsus"
        || method == "social.pullIdeasFromAsus"
        || method == "social.listIdeas"
    {
        15
    } else {
        5
    };

    match tokio::time::timeout(Duration::from_secs(timeout_secs), resp_rx).await {
        Ok(Ok(res)) => res,
        Ok(Err(_)) => Err("Canale risposta RPC chiuso".to_string()),
        Err(_) => {
            let mut guard = state.pending.lock().unwrap_or_else(|p| p.into_inner());
            guard.remove(&id);
            Err(format!("Timeout RPC '{method}' dopo {}ms", timeout_secs * 1000))
        }
    }
}

#[tauri::command]
pub fn daemon_ipc_status(state: State<'_, Arc<IpcClientState>>) -> DaemonStatusPayload {
    state.status.lock().unwrap_or_else(|p| p.into_inner()).clone()
}

#[tauri::command]
pub fn daemon_ipc_reconnect(state: State<'_, Arc<IpcClientState>>) {
    state.reconnect_notify.notify_waiters();
}
