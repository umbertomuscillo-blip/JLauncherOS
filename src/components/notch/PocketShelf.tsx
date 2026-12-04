import { FC, memo, useState, useCallback, useEffect } from 'react';
import { X, BookOpen, FileText, Image as ImageIcon, Music, Archive, File, Copy, Sparkles, Smartphone, ScanText, Layers } from 'lucide-react';
import type { ShelfItem } from '@/types/ipc_schema';
import { useNightLabV2Store } from '@/stores/useNightLabV2Store';
import { useIPCBridge } from '@/context/IPCBridgeContext';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  if (gb < 1024) return `${gb.toFixed(2)} GB`;
  const tb = gb / 1024;
  return `${tb.toFixed(2)} TB`;
}

function getFileTypeFromExt(ext: string): ShelfItem['file_type'] {
  if (['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'aac', 'flac', 'm4a'].includes(ext)) return 'audio';
  if (['pdf'].includes(ext)) return 'pdf';
  if (['zip', 'tar', 'gz', 'dmg'].includes(ext)) return 'archive';
  if (['doc', 'docx', 'md', 'txt'].includes(ext)) return 'doc';
  return 'file';
}

interface PocketShelfProps {
  onAirDrop?: (file: ShelfItem) => void;
  onHelpMemoria?: (file: ShelfItem) => void;
  className?: string;
}

interface PhoneInboxItem {
  item_id: string;
  name: string;
  path: string;
  size_human: string;
  sender?: string;
}

export const PocketShelf: FC<PocketShelfProps> = memo(({ onAirDrop, onHelpMemoria, className = '' }) => {
  const { call, isAuthenticated } = useIPCBridge();
  const [items, setItems] = useState<ShelfItem[]>([]);
  const [phoneInbox, setPhoneInbox] = useState<PhoneInboxItem[]>([]);
  const [showPhoneInbox, setShowPhoneInbox] = useState<boolean>(false);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrBusyId, setOcrBusyId] = useState<string | null>(null);
  const [isSendingAirDrop, setIsSendingAirDrop] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [selectedRadialAction, setSelectedRadialAction] = useState<string>('Auto Colloca');
  const [targetFormat, setTargetFormat] = useState<'PDF' | 'TXT' | 'MD'>('PDF');
  const [compressPct, setCompressPct] = useState<number>(65);
  const v2Enabled = useNightLabV2Store((s) => s.enabled);
  const v2Radial = useNightLabV2Store((s) => s.features.radialPocketShelf);

  const loadPhoneInbox = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await call<{ items?: PhoneInboxItem[] }>('shelf.getPhoneInbox');
      if (Array.isArray(res.result?.items)) {
        setPhoneInbox(res.result.items);
      }
    } catch {
      // ignore offline phone inbox polling
    }
  }, [call, isAuthenticated]);

  useEffect(() => {
    void loadPhoneInbox();
  }, [loadPhoneInbox]);

  const handleOcrFile = useCallback(
    async (file: ShelfItem, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setOcrBusyId(file.item_id);
      setOcrStatus(null);
      try {
        const res = await call<{ success?: boolean; text?: string; error?: string }>('shelf.ocrScreenshot', {
          path: file.path,
        });
        const extracted = res.result?.text?.trim() ?? '';
        if (res.result?.success && extracted) {
          await navigator.clipboard?.writeText(extracted).catch(() => {});
          setOcrStatus(`OCR copiato (${extracted.length} chr)`);
        } else {
          setOcrStatus(res.result?.error || 'Nessun testo rilevato');
        }
      } catch {
        setOcrStatus('Daemon offline per OCR');
      } finally {
        setOcrBusyId(null);
        window.setTimeout(() => setOcrStatus(null), 2600);
      }
    },
    [call],
  );

  // Integrazione nativa Drag and Drop Tauri per catturare i path POSIX reali da macOS Finder
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let isCancelled = false;

    import('@tauri-apps/api/webview')
      .then(({ getCurrentWebview }) => {
        if (isCancelled) return;
        return getCurrentWebview().onDragDropEvent((event) => {
          if (event.payload.type === 'over' || event.payload.type === 'enter') {
            setIsDraggingOver(true);
          } else if (event.payload.type === 'leave') {
            setIsDraggingOver(false);
          } else if (event.payload.type === 'drop') {
            setIsDraggingOver(false);
            const droppedPaths = event.payload.paths || [];
            if (droppedPaths.length > 0) {
              const droppedItems: ShelfItem[] = droppedPaths.map((fullPath) => {
                const name = fullPath.split('/').pop() || fullPath;
                const ext = name.split('.').pop()?.toLowerCase() || '';
                return {
                  item_id: `shelf-native-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                  name,
                  path: fullPath,
                  size_bytes: 0,
                  size_human: 'Nativo',
                  added_at: Date.now(),
                  file_type: getFileTypeFromExt(ext),
                };
              });
              setItems((prev) => [...droppedItems, ...prev]);
            }
          }
        });
      })
      .then((unlistenFn) => {
        if (isCancelled) {
          unlistenFn?.();
        } else {
          unlisten = unlistenFn;
        }
      })
      .catch((err) => {
        console.debug('[PocketShelf] Listener drag-drop nativo Tauri non disponibile:', err);
      });

    return () => {
      isCancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  // Rimuovi singolo file con il tasto 'X' (specifica consolidata con l'utente)
  const handleRemoveFile = useCallback((itemId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setItems((prev) => prev.filter((i) => i.item_id !== itemId));
  }, []);

  // Gestione Drop di file reali da macOS Finder (fallback HTML5 DataTransfer)
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const newItems: ShelfItem[] = Array.from(e.dataTransfer.files).map((f) => {
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        const fileType = getFileTypeFromExt(ext);
        const sizeHuman = formatBytes(f.size);

        return {
          item_id: `shelf-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: f.name,
          path: (f as unknown as { path?: string }).path || f.name,
          size_bytes: f.size,
          size_human: sizeHuman,
          added_at: Date.now(),
          file_type: fileType,
        };
      });

      setItems((prev) => [...newItems, ...prev]);
    }
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };

  const triggerAirDrop = (file?: ShelfItem) => {
    const targetFile = file || items[0];
    if (!targetFile) return;
    setIsSendingAirDrop(true);
    onAirDrop?.(targetFile);
    window.setTimeout(() => setIsSendingAirDrop(false), 1400);
  };

  const triggerHelpMemoria = (file?: ShelfItem) => {
    const targetFile = file || items[0];
    if (!targetFile) return;
    onHelpMemoria?.(targetFile);
  };

  const getFileIcon = (type: ShelfItem['file_type']) => {
    switch (type) {
      case 'image':
        return <ImageIcon size={14} className="text-cyan-400" />;
      case 'audio':
        return <Music size={14} className="text-emerald-400" />;
      case 'pdf':
        return <FileText size={14} className="text-red-400" />;
      case 'archive':
        return <Archive size={14} className="text-amber-400" />;
      default:
        return <File size={14} className="text-white/70" />;
    }
  };

  return (
    <div
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      className={`flex items-center justify-between gap-3 w-full h-full px-4 py-2 transition-all ${
        isDraggingOver ? 'bg-blue-500/10 border-blue-400/40' : ''
      } ${className}`}
    >
      {v2Enabled && v2Radial ? (
        /* ── VERSIONE 2.0: LAUNCHY RADIAL MENU + ZONA CMD+C + PDF/TXT/MD + MAC HEALTH A DESTRA ── */
        <>
          {/* Ruota Radiale Circolare a 6 Azioni attorno al File */}
          <div className="relative flex h-full w-32 shrink-0 items-center justify-center rounded-2xl border border-sky-400/35 bg-gradient-to-b from-sky-500/15 to-black/40 p-1">
            <svg viewBox="0 0 130 130" className="h-24 w-24 overflow-visible">
              <circle
                cx="65"
                cy="65"
                r="47"
                fill="none"
                stroke="rgba(56,189,248,0.35)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              {[
                { label: 'AirDrop', angle: -90, color: '#38bdf8' },
                { label: 'PDF/MD', angle: -30, color: '#34d399' },
                { label: 'ZIP %', angle: 30, color: '#fbbf24' },
                { label: 'Colloca', angle: 90, color: '#a78bfa' },
                { label: 'OCR AI', angle: 150, color: '#f472b6' },
                { label: 'Cmd+C', angle: 210, color: '#60a5fa' },
              ].map((node) => {
                const rad = (node.angle * Math.PI) / 180;
                const nx = 65 + Math.cos(rad) * 47;
                const ny = 65 + Math.sin(rad) * 47;
                const isSel = selectedRadialAction === node.label;
                return (
                  <g
                    key={node.label}
                    onClick={() => {
                      setSelectedRadialAction(node.label);
                      if (node.label === 'AirDrop') triggerAirDrop();
                      if (node.label === 'OCR AI' && items[0]) void handleOcrFile(items[0]);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={nx}
                      cy={ny}
                      r={isSel ? 15 : 13}
                      fill={isSel ? node.color : '#0f172a'}
                      stroke={node.color}
                      strokeWidth="1.6"
                    />
                    <text
                      x={nx}
                      y={ny + 3}
                      textAnchor="middle"
                      fill={isSel ? '#000' : '#fff'}
                      fontSize="7.2"
                      fontWeight="800"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
              <circle cx="65" cy="65" r="21" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="65" y="63" textAnchor="middle" fill="#fff" fontSize="7.5" fontWeight="900">
                {items[0] ? items[0].name.slice(0, 8) : 'DROP'}
              </text>
              <text x="65" y="72" textAnchor="middle" fill="#38bdf8" fontSize="6.5" fontWeight="700">
                {selectedRadialAction}
              </text>
            </svg>
          </div>

          {/* Centro V2: Zona Cmd+C + Formato Conversione PDF/TXT/MD + Slider Compressione + Coda File */}
          <div className="flex h-full min-w-0 flex-1 flex-col justify-between gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1 text-[10px] font-extrabold text-sky-300">
                <Sparkles size={11} />
                <span>Launchy Radial Shelf V2 ({items.length})</span>
              </span>
              <div className="flex items-center gap-1">
                {(['PDF', 'TXT', 'MD'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setTargetFormat(fmt)}
                    className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold transition cursor-pointer ${
                      targetFormat === fmt
                        ? 'bg-emerald-400 text-black'
                        : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
                <span className="ml-1 text-[9px] font-mono text-amber-300">ZIP {compressPct}%</span>
                <input
                  type="range"
                  min={20}
                  max={95}
                  value={compressPct}
                  onChange={(e) => setCompressPct(Number(e.target.value))}
                  className="h-1 w-12 accent-amber-400 cursor-pointer"
                />
              </div>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 items-center justify-between rounded-xl border border-dashed border-sky-400/30 bg-white/[0.03] px-3 text-[10.5px] text-white/65">
                <span className="flex items-center gap-1.5">
                  <Copy size={12} className="text-sky-300" />
                  <span>Zona ⌘C Appunti & Drop File → Clicca un nodo sulla ruota radiale</span>
                </span>
                <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[9px] font-bold text-sky-200">
                  {targetFormat} · {selectedRadialAction}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none">
                {items.map((file) => (
                  <div
                    key={file.item_id}
                    className="group relative flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-400/30 bg-white/10 px-2.5 py-1 text-xs text-white"
                  >
                    {getFileIcon(file.file_type)}
                    <div className="flex max-w-[110px] min-w-0 flex-col">
                      <span className="truncate text-[10.5px] font-bold">{file.name}</span>
                      <span className="text-[8.5px] text-emerald-300">
                        → {targetFormat} ({compressPct}%)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveFile(file.item_id, e)}
                      className="ml-1 rounded-full p-0.5 text-white/60 hover:bg-red-500/80 hover:text-white"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Destra: Mac Health Studio (Richiesto nei tuoi fogli) */}
          <button
            type="button"
            onClick={() => triggerHelpMemoria()}
            title="Invia a Mac Health Studio"
            className="relative flex h-full w-28 shrink-0 flex-col items-center justify-center rounded-2xl border border-emerald-400/35 bg-gradient-to-b from-emerald-500/20 to-sky-500/5 transition-all hover:border-emerald-400/70 active:scale-95 cursor-pointer group"
          >
            <BookOpen size={22} className="mb-1 text-emerald-300 transition-transform group-hover:scale-110" />
            <span className="text-[10px] font-extrabold text-white">Mac Health</span>
            <span className="text-[8.5px] text-emerald-300/85">APFS · M4</span>
          </button>
        </>
      ) : (
        /* ── VERSIONE 1.0 ORIGINALE ── */
        <>
      {/* Bersaglio Sinistro: AirDrop Concentric Radar (IMG_0157.PNG) */}
      <button
        type="button"
        onClick={() => triggerAirDrop()}
        title="Invia al volo tramite Apple AirDrop nativo"
        className="relative flex flex-col items-center justify-center w-28 h-full rounded-xl bg-gradient-to-b from-[#0a84ff]/20 to-[#0a84ff]/5 border border-[#0a84ff]/30 hover:border-[#0a84ff]/60 transition-all cursor-pointer group active:scale-95 shrink-0 overflow-hidden"
      >
        <svg
          width="42"
          height="42"
          viewBox="0 0 120 120"
          fill="none"
          className="transition-transform group-hover:scale-105"
        >
          <circle cx="60" cy="60" r="50" stroke="#0A84FF" strokeOpacity="0.3" strokeWidth="2" />
          <circle cx="60" cy="60" r="36" stroke="#0A84FF" strokeOpacity="0.5" strokeWidth="2.5" />
          <circle cx="60" cy="60" r="22" stroke="#0A84FF" strokeOpacity="0.75" strokeWidth="3" />
          <circle cx="60" cy="60" r="10" fill="#0A84FF" />
          <path d="M60 48L44 76H76L60 48Z" fill="#0A84FF" />
        </svg>
        <span className="text-[10px] font-bold text-white mt-1">
          {isSendingAirDrop ? 'Invio in corso...' : 'AirDrop'}
        </span>
      </button>

      {/* Area Centrale: Elenco File Pocket Shelf con Stack Counter, Phone Inbox & OCR */}
      <div className="flex-1 flex flex-col justify-between h-full min-w-0">
        <div className="flex items-center justify-between text-[10px] text-white/60 mb-1 gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-white/85 flex items-center gap-1 truncate">
              <Layers size={11} className="text-sky-300 shrink-0" />
              <span>Pocket Shelf</span>
              {items.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[9px] font-bold tabular-nums">
                  {items.length}
                </span>
              )}
            </span>
            {ocrStatus && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[9px] font-semibold truncate">
                {ocrStatus}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowPhoneInbox((prev) => !prev);
              void loadPhoneInbox();
            }}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-semibold transition-colors cursor-pointer shrink-0 ${
              showPhoneInbox
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : 'bg-white/10 border-white/15 text-white/75 hover:text-white'
            }`}
            title="File ricevuti dal telefono via Tailscale/ASUS"
          >
            <Smartphone size={10} />
            <span>Phone Inbox ({phoneInbox.length})</span>
          </button>
        </div>

        {showPhoneInbox ? (
          phoneInbox.length === 0 ? (
            <div className="flex items-center justify-between flex-1 rounded-lg border border-dashed border-emerald-400/25 px-3 text-white/55 text-[10px]">
              <span>Nessun file in ~/Downloads/JLauncherOS_PhoneInbox</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPhoneInbox(false);
                }}
                className="text-sky-300 hover:underline cursor-pointer"
              >
                Torna alla Shelf
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
              {phoneInbox.map((pItem) => (
                <div
                  key={pItem.item_id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-white shrink-0 text-xs"
                >
                  <Smartphone size={12} className="text-emerald-300 shrink-0" />
                  <div className="flex flex-col min-w-0 max-w-[115px]">
                    <span className="truncate font-medium text-[10.5px]">{pItem.name}</span>
                    <span className="text-[8.5px] text-emerald-200/75 truncate">
                      {pItem.sender || 'Tailscale'} · {pItem.size_human}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const ext = pItem.name.split('.').pop()?.toLowerCase() || '';
                      setItems((prev) => [
                        {
                          item_id: pItem.item_id,
                          name: pItem.name,
                          path: pItem.path,
                          size_bytes: 0,
                          size_human: pItem.size_human,
                          added_at: Date.now(),
                          file_type: getFileTypeFromExt(ext),
                        },
                        ...prev.filter((x) => x.item_id !== pItem.item_id),
                      ]);
                      setShowPhoneInbox(false);
                    }}
                    className="px-1.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[9px] font-semibold cursor-pointer"
                    title="Sposta nella Pocket Shelf"
                  >
                    +Shelf
                  </button>
                </div>
              ))}
            </div>
          )
        ) : items.length === 0 ? (
          <div className="flex items-center justify-center flex-1 rounded-lg border border-dashed border-white/15 text-white/40 text-[11px]">
            Trascina qui i file dal Finder o apri Phone Inbox
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
            {items.map((file) => (
              <div
                key={file.item_id}
                className="group relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-white shrink-0 shadow-sm transition-all text-xs"
              >
                {getFileIcon(file.file_type)}
                <div className="flex flex-col min-w-0 max-w-[110px]">
                  <span className="truncate font-medium text-[11px]">{file.name}</span>
                  <span className="text-[9px] text-white/50">{file.size_human}</span>
                </div>

                {file.file_type === 'image' && (
                  <button
                    type="button"
                    disabled={ocrBusyId === file.item_id}
                    onClick={(e) => void handleOcrFile(file, e)}
                    aria-label={`Estrai testo OCR da ${file.name}`}
                    className="ml-0.5 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-[9px] font-bold text-sky-200 cursor-pointer disabled:opacity-50"
                    title="Estrai testo OCR locale (macOS Vision)"
                  >
                    <ScanText size={10} />
                    <span>{ocrBusyId === file.item_id ? '...' : 'OCR'}</span>
                  </button>
                )}

                {/* Tasto 'X' di rimozione rapida (richiesto esplicitamente dall'utente) */}
                <button
                  type="button"
                  onClick={(e) => handleRemoveFile(file.item_id, e)}
                  aria-label={`Rimuovi ${file.name} dalla shelf`}
                  className="ml-0.5 p-0.5 rounded-full hover:bg-red-500/80 text-white/60 hover:text-white transition-colors"
                  title="Rimuovi dalla shelf"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bersaglio Destro: Mac Health Studio */}
      <button
        type="button"
        onClick={() => triggerHelpMemoria()}
        title="Invia a Mac Health Studio"
        className="relative flex flex-col items-center justify-center w-28 h-full rounded-xl bg-gradient-to-b from-[#0a84ff]/20 to-sky-500/5 border border-[#0a84ff]/30 hover:border-[#0a84ff]/60 transition-all cursor-pointer group active:scale-95 shrink-0"
      >
        <BookOpen size={24} className="text-sky-300 transition-transform group-hover:scale-110 mb-1" />
        <span className="text-[10px] font-bold text-white">Mac Health</span>
      </button>
        </>
      )}
    </div>
  );
});

PocketShelf.displayName = 'PocketShelf';
export default PocketShelf;
