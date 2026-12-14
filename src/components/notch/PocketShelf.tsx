import { FC, memo, useState, useCallback, useEffect } from 'react';
import {
  Copy,
  ExternalLink,
  Trash2,
  ClipboardPaste,
  FileText,
  Link2,
  Type,
  Image as ImageIcon,
  File,
  Check,
} from 'lucide-react';
import type { ShelfItem } from '@/types/ipc_schema';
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

type EssentialShelfKind = 'file' | 'link' | 'text';

interface EssentialShelfEntry {
  id: string;
  kind: EssentialShelfKind;
  title: string;
  subtitle: string;
  content: string;
  fileType?: ShelfItem['file_type'];
}

const SHELF_STORAGE_KEY = 'jlauncheros_essential_shelf_v1';

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'Link';
  }
}

function isLikelyUrl(text: string): boolean {
  const trimmed = text.trim();
  return /^https?:\/\/\S+$/i.test(trimmed);
}

function loadSavedEntries(): EssentialShelfEntry[] {
  try {
    const params = new URLSearchParams(window.location.search);
    if (import.meta.env.DEV && (params.get('devState') === 'shelf_sample' || (window as Window & { __DEV_SHELF_SAMPLE__?: boolean }).__DEV_SHELF_SAMPLE__)) {
      return [
        {
          id: 'dev-1',
          kind: 'file',
          title: '8. Ereditarieta.pdf',
          subtitle: 'PDF · 1.8 MB',
          content: '~/University_ITPS/Prog2/8. Ereditarieta.pdf',
          fileType: 'pdf',
        },
        {
          id: 'dev-2',
          kind: 'link',
          title: 'github.com/umbertomuscillo-blip/JLauncherOS',
          subtitle: 'Link · github.com',
          content: 'https://github.com/umbertomuscillo-blip/JLauncherOS',
        },
        {
          id: 'dev-3',
          kind: 'text',
          title: 'Appunto rapido: verificare scadenza Reti G34',
          subtitle: 'Testo · 43 caratteri',
          content: 'Appunto rapido: verificare scadenza Reti G34',
        },
      ];
    }
    const raw = localStorage.getItem(SHELF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, 6);
    }
  } catch {
    // ignore storage error
  }
  return [];
}

export const PocketShelf: FC<PocketShelfProps> = memo(({ className = '' }) => {
  const { call, isAuthenticated } = useIPCBridge();
  const [entries, setEntries] = useState<EssentialShelfEntry[]>(loadSavedEntries);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (import.meta.env.DEV && (params.get('devState') === 'shelf_sample' || (window as Window & { __DEV_SHELF_SAMPLE__?: boolean }).__DEV_SHELF_SAMPLE__)) return;
      localStorage.setItem(SHELF_STORAGE_KEY, JSON.stringify(entries.slice(0, 6)));
    } catch {
      // ignore storage error
    }
  }, [entries]);

  const showTempStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2000);
  }, []);

  const addEntry = useCallback((entry: EssentialShelfEntry) => {
    setEntries((prev) => [entry, ...prev.filter((e) => e.content !== entry.content)].slice(0, 6));
  }, []);

  const handlePasteClipboard = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        showTempStatus('Appunti vuoti');
        return;
      }
      if (isLikelyUrl(text)) {
        const domain = extractDomain(text);
        addEntry({
          id: `clip-${Date.now()}`,
          kind: 'link',
          title: text.replace(/^https?:\/\//, '').slice(0, 48),
          subtitle: `Link · ${domain}`,
          content: text,
        });
      } else {
        addEntry({
          id: `clip-${Date.now()}`,
          kind: 'text',
          title: text.slice(0, 52),
          subtitle: `Testo · ${text.length} caratteri`,
          content: text,
        });
      }
    } catch {
      showTempStatus('Permesso appunti negato');
    }
  }, [addEntry, showTempStatus]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingOver(false);

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        Array.from(e.dataTransfer.files)
          .slice(0, 4)
          .forEach((file, idx) => {
            const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
            const fType = getFileTypeFromExt(ext);
            const typeLabel =
              fType === 'pdf'
                ? 'PDF'
                : fType === 'image'
                  ? 'Immagine'
                  : fType === 'doc'
                    ? 'Documento'
                    : 'File';
            const nativePath = (file as File & { path?: string }).path || file.name;
            addEntry({
              id: `file-${Date.now()}-${idx}`,
              kind: 'file',
              title: file.name,
              subtitle: `${typeLabel} · ${formatBytes(file.size)}`,
              content: nativePath,
              fileType: fType,
            });
          });
        return;
      }

      const droppedUri =
        e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
      const text = droppedUri.trim();
      if (!text) return;

      if (isLikelyUrl(text)) {
        const domain = extractDomain(text);
        addEntry({
          id: `link-${Date.now()}`,
          kind: 'link',
          title: text.replace(/^https?:\/\//, '').slice(0, 48),
          subtitle: `Link · ${domain}`,
          content: text,
        });
      } else {
        addEntry({
          id: `text-${Date.now()}`,
          kind: 'text',
          title: text.slice(0, 52),
          subtitle: `Testo · ${text.length} caratteri`,
          content: text,
        });
      }
    },
    [addEntry],
  );

  const handleCopy = useCallback(
    async (entry: EssentialShelfEntry) => {
      try {
        await navigator.clipboard.writeText(entry.content);
        setCopiedId(entry.id);
        window.setTimeout(() => setCopiedId((cur) => (cur === entry.id ? null : cur)), 1500);
      } catch {
        showTempStatus('Copia non riuscita');
      }
    },
    [showTempStatus],
  );

  const handleOpen = useCallback(
    async (entry: EssentialShelfEntry) => {
      if (entry.kind === 'link') {
        window.open(entry.content, '_blank', 'noopener,noreferrer');
        return;
      }
      if (entry.kind === 'file' && isAuthenticated && entry.content.startsWith('/')) {
        try {
          await call('launcher.launchApp', { path: entry.content });
          return;
        } catch {
          // fallback copy
        }
      }
      await handleCopy(entry);
    },
    [call, handleCopy, isAuthenticated],
  );

  const handleRemove = useCallback((id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const renderIcon = (entry: EssentialShelfEntry) => {
    if (entry.kind === 'link') return <Link2 size={14} className="text-sky-300 shrink-0" />;
    if (entry.kind === 'text') return <Type size={14} className="text-emerald-300 shrink-0" />;
    if (entry.fileType === 'image') return <ImageIcon size={14} className="text-purple-300 shrink-0" />;
    if (entry.fileType === 'pdf' || entry.fileType === 'doc') {
      return <FileText size={14} className="text-amber-300 shrink-0" />;
    }
    return <File size={14} className="text-white/75 shrink-0" />;
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className={`flex flex-col gap-2 w-full h-full bg-black/95 rounded-2xl p-2.5 border transition-colors select-none ${
        isDraggingOver ? 'border-sky-400/70 bg-sky-950/20' : 'border-white/10'
      } ${className}`}
    >
      {/* Header essenziale: titolo + Incolla dagli appunti */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-white/90 tracking-tight">Shelf</span>
          {statusMsg && <span className="text-[10px] text-amber-300 truncate">{statusMsg}</span>}
        </div>
        <button
          type="button"
          onClick={() => void handlePasteClipboard()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-[10px] font-medium text-white/90 transition-colors cursor-pointer shrink-0"
        >
          <ClipboardPaste size={11} />
          <span>Incolla dagli appunti</span>
        </button>
      </div>

      {/* Lista elementi (max 4 visibili) oppure vuoto onesto */}
      {entries.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-3 text-center">
          <p className="text-[11.5px] font-medium text-white/75">
            Trascina qui file, testo o link
          </p>
          <p className="text-[9.5px] text-white/40 mt-0.5">
            Oppure usa &ldquo;Incolla dagli appunti&rdquo; per salvarli al volo
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto pr-0.5 min-h-0">
          {entries.slice(0, 4).map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.08] border border-white/10 transition-colors min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-7 h-7 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                  {renderIcon(entry)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-white truncate leading-tight">
                    {entry.title}
                  </p>
                  <p className="text-[9.5px] text-white/50 truncate leading-tight">
                    {entry.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy(entry)}
                  title="Copia"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] text-[9.5px] font-medium text-white/85 cursor-pointer transition-colors"
                >
                  {copiedId === entry.id ? (
                    <Check size={10} className="text-emerald-300" />
                  ) : (
                    <Copy size={10} />
                  )}
                  <span>{copiedId === entry.id ? 'Copiato' : 'Copia'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpen(entry)}
                  title="Apri"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] text-[9.5px] font-medium text-white/85 cursor-pointer transition-colors"
                >
                  <ExternalLink size={10} />
                  <span>Apri</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(entry.id)}
                  title="Rimuovi"
                  className="p-1 rounded-lg bg-white/[0.05] hover:bg-red-500/25 text-white/55 hover:text-red-300 cursor-pointer transition-colors"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

PocketShelf.displayName = 'PocketShelf';
export default PocketShelf;
