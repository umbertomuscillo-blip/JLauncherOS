import { FC, memo, useState, useCallback, useEffect } from 'react';
import { X, BookOpen, FileText, Image as ImageIcon, Music, Archive, File } from 'lucide-react';
import type { ShelfItem } from '@/types/ipc_schema';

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

export const PocketShelf: FC<PocketShelfProps> = memo(({ onAirDrop, onHelpMemoria, className = '' }) => {
  const [items, setItems] = useState<ShelfItem[]>([
    {
      item_id: 'sample-1',
      name: 'Fisica_Esercizi_Cinematica.pdf',
      path: '~/Downloads/Fisica_Esercizi_Cinematica.pdf',
      size_bytes: 2450000,
      size_human: '2.4 MB',
      added_at: Date.now(),
      file_type: 'pdf',
    },
  ]);
  const [isSendingAirDrop, setIsSendingAirDrop] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);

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

      {/* Area Centrale: Elenco File Pocket Shelf con Tasto 'X' per ciascun elemento */}
      <div className="flex-1 flex flex-col justify-between h-full min-w-0">
        <div className="flex items-center justify-between text-[10px] text-white/60 mb-1">
          <span className="font-semibold text-white/80">Pocket Shelf ({items.length})</span>
          <span className="text-[9px]">Trascina qui i tuoi file</span>
        </div>

        {items.length === 0 ? (
          <div className="flex items-center justify-center flex-1 rounded-lg border border-dashed border-white/15 text-white/40 text-[11px]">
            Nessun file nella shelf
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

                {/* Tasto 'X' di rimozione rapida (richiesto esplicitamente dall'utente) */}
                <button
                  type="button"
                  onClick={(e) => handleRemoveFile(file.item_id, e)}
                  aria-label={`Rimuovi ${file.name} dalla shelf`}
                  className="ml-1 p-0.5 rounded-full hover:bg-red-500/80 text-white/60 hover:text-white transition-colors"
                  title="Rimuovi dalla shelf"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bersaglio Destro: Help Memoria (Pipeline Didattica) */}
      <button
        type="button"
        onClick={() => triggerHelpMemoria()}
        title="Invia a Help Memoria per analisi didattica"
        className="relative flex flex-col items-center justify-center w-28 h-full rounded-xl bg-gradient-to-b from-purple-500/20 to-indigo-500/5 border border-purple-500/30 hover:border-purple-500/60 transition-all cursor-pointer group active:scale-95 shrink-0"
      >
        <BookOpen size={24} className="text-purple-300 transition-transform group-hover:scale-110 mb-1" />
        <span className="text-[10px] font-bold text-white">Help Memoria</span>
      </button>
    </div>
  );
});

PocketShelf.displayName = 'PocketShelf';
export default PocketShelf;
