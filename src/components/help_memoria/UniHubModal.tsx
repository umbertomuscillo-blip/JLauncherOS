import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  ExternalLink,
  GraduationCap,
  ListTodo,
  Mic,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useIPCBridge } from '@/context/IPCBridgeContext';
import { useLauncherDispatch } from '@/context/LauncherStateContext';
import { useAppleStyleSwitchStore } from '@/stores/useAppleStyleSwitchStore';
import {
  getUniHubStudyTasks,
  getUniHubUpcomingEvents,
  launchApp,
  saveUniHubStudyTasks,
  syncUniHubToAppleCalendar,
  type UniCalendarEvent,
  type UniStudyTaskBridge,
} from '@/services/tauriBridge';

const UNIHUB_LAUNCH_SCRIPT = '/Users/umbertomuscillo/Developer/UniHubITPS/bin/launch_unihub.sh';

export interface UniStudyTask {
  id: string;
  course: string;
  title: string;
  details?: string;
  done: boolean;
  priority?: 'high' | 'medium' | 'low';
  createdAt?: string;
}

interface UniHubStateResponse {
  state?: {
    studyTasks?: UniStudyTask[];
  };
}

const ITPS_COURSES = [
  { name: 'Programmazione I (C)', prof: 'Prof. Colizzi', status: 'Lun/Ven 14:00 · Flowchart + Blueprint' },
  { name: 'Programmazione II (Java)', prof: 'Canale L-Z', status: '1° Esonero 11/16 · 2° Esonero 15/01/2027' },
  { name: 'Reti di Calcolatori', prof: 'Gruppo G34', status: 'RetiCalc-2627 · Scadenza TCP 02/12/2026' },
  { name: 'Basi di Dati', prof: 'Prof.ssa Lisi', status: 'SQL01_2026 + Algebra Relazionale 3NF/BCNF' },
  { name: 'Statistica', prof: 'Prof. Crismale', status: '32 PDF + 80 tracce esame' },
  { name: 'Analisi Matematica', prof: 'Prof.ssa Vaira', status: '15 Teoremi + Serie/Integrali/Taylor' },
  { name: 'Matematica Discreta', prof: 'Canale L-Z', status: 'Induzione + Grafi & Relazioni' },
  { name: 'Linguaggi di Programmazione', prof: 'Canale M-Z', status: 'Pumping Lemma & Grammatiche' },
] as const;

export const UniHubModal: React.FC = () => {
  const dispatch = useLauncherDispatch();
  const { call, subscribe, status: ipcStatus } = useIPCBridge();
  const [subTab, setSubTab] = useState<'tasks' | 'overview' | 'courses' | 'desktop'>('tasks');
  const [events, setEvents] = useState<UniCalendarEvent[]>([]);
  const [studyTasks, setStudyTasks] = useState<UniStudyTask[]>([]);
  const [newTaskCourse, setNewTaskCourse] = useState<string>(ITPS_COURSES[0].name);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDetails, setNewTaskDetails] = useState('');
  const [taskFeedback, setTaskFeedback] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [isRecordingLecture, setIsRecordingLecture] = useState(false);
  const [lectureSecs, setLectureSecs] = useState(0);
  const [lectureBusy, setLectureBusy] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!isRecordingLecture) return;
    const id = window.setInterval(() => setLectureSecs((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecordingLecture]);

  const handleToggleLectureRecording = async () => {
    if (isRecordingLecture) {
      setIsRecordingLecture(false);
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        const noteTask: UniStudyTask = {
          id: `lecture-${Date.now()}`,
          course: newTaskCourse,
          title: `Appunti Lezione (${Math.floor(lectureSecs / 60)}m ${(lectureSecs % 60).toString().padStart(2, '0')}s)`,
          details: 'Sessione registrata con UniHub Whisper Copilot',
          done: false,
          priority: 'high',
          createdAt: new Date().toISOString(),
        };
        await persistStudyTasks([noteTask, ...studyTasks]);
        setTaskFeedback('Nota lezione salvata in unihub_state.json');
      }
      return;
    }

    setLectureSecs(0);
    audioChunksRef.current = [];
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setLectureBusy(true);
          let transcriptText = 'Trascrizione audio pronta per revisione';
          try {
            const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            const buffer = await blob.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            let binary = '';
            for (let i = 0; i < bytes.length; i += 1) {
              binary += String.fromCharCode(bytes[i]!);
            }
            const b64 = window.btoa(binary);
            if (ipcStatus === 'CONNECTED') {
              const res = await call<{ text?: string }>('system.transcribeAudio', {
                audio_base64: b64,
                filename: `lezione_${Date.now()}.webm`,
                language: 'it',
              });
              if (res.result?.text?.trim()) {
                transcriptText = res.result.text.trim();
              }
            }
          } catch {
            // fallback nota locale senza perdere la registrazione
          } finally {
            audioChunksRef.current = [];
            const noteTask: UniStudyTask = {
              id: `lecture-${Date.now()}`,
              course: newTaskCourse,
              title: `Lezione ${newTaskCourse.split(' ')[0]} · ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`,
              details: transcriptText.slice(0, 260),
              done: false,
              priority: 'high',
              createdAt: new Date().toISOString(),
            };
            await persistStudyTasks([noteTask, ...studyTasks]);
            setTaskFeedback('Lezione trascritta e salvata in unihub_state.json');
            setLectureBusy(false);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(1000);
        setIsRecordingLecture(true);
      } else {
        setIsRecordingLecture(true);
      }
    } catch {
      setTaskFeedback('Microfono non disponibile: modalità timer appunti avviata');
      setIsRecordingLecture(true);
    }
  };

  useEffect(() => {
    let active = true;
    void getUniHubUpcomingEvents().then((evs) => {
      if (active) setEvents(evs);
    });
    return () => {
      active = false;
    };
  }, []);

  const refreshStudyTasks = useCallback(async () => {
    try {
      const localTasks = await getUniHubStudyTasks();
      if (localTasks.length > 0) {
        setStudyTasks(localTasks);
      }
    } catch {
      // Fallback al daemon Python
    }
    if (ipcStatus === 'CONNECTED') {
      try {
        const { result } = await call<UniHubStateResponse>('unihub.getState');
        if (Array.isArray(result?.state?.studyTasks)) {
          setStudyTasks(result.state.studyTasks);
        }
      } catch {
        // Già caricato via Tauri
      }
    }
  }, [call, ipcStatus]);

  useEffect(() => {
    let active = true;
    void refreshStudyTasks();
    const unsub = subscribe('event.unihub.stateUpdated', (params: { state?: { studyTasks?: UniStudyTask[] } }) => {
      if (active && Array.isArray(params?.state?.studyTasks)) {
        setStudyTasks(params.state.studyTasks);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [refreshStudyTasks, subscribe]);

  const persistStudyTasks = useCallback(
    async (nextTasks: UniStudyTask[]) => {
      setStudyTasks(nextTasks);
      try {
        await saveUniHubStudyTasks(nextTasks as UniStudyTaskBridge[]);
      } catch {
        setTaskFeedback('Errore salvataggio locale su unihub_state.json');
      }
      if (ipcStatus === 'CONNECTED') {
        try {
          await call('unihub.saveState', { studyTasks: nextTasks });
        } catch {
          // Salvato comunque via Tauri
        }
      }
    },
    [call, ipcStatus],
  );

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    const task: UniStudyTask = {
      id: `task-${Date.now()}`,
      course: newTaskCourse,
      title,
      details: newTaskDetails.trim() || undefined,
      done: false,
      priority: 'medium',
      createdAt: new Date().toISOString(),
    };
    setNewTaskTitle('');
    setNewTaskDetails('');
    setTaskFeedback('Task salvata');
    void persistStudyTasks([task, ...studyTasks]);
  };

  const handleToggleTask = (id: string) => {
    const next = studyTasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    void persistStudyTasks(next);
  };

  const handleDeleteTask = (id: string) => {
    const next = studyTasks.filter((t) => t.id !== id);
    void persistStudyTasks(next);
  };

  const handleStartFocusOnTask = async (task: UniStudyTask) => {
    try {
      await call('unihub.startStudySession', {
        course: task.course,
        topic: task.title,
        duration_minutes: 50,
        mode: 'STUDY',
      });
      setTaskFeedback(`Focus Studio avviato (50m): ${task.title}`);
    } catch {
      setTaskFeedback('Connetti il daemon Python per avviare il Focus Studio');
    }
  };

  const pendingCount = studyTasks.filter((t) => !t.done).length;
  const windowMode = useAppleStyleSwitchStore((s) => s.windowMode);

  const handleClose = () => {
    dispatch({ type: 'SET_UNIHUB_MODAL_OPEN', open: false });
  };

  const handleSyncCalendar = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const added = await syncUniHubToAppleCalendar();
      setSyncResult(added > 0 ? `+${added} eventi scritti su Calendario Apple` : 'Calendario Apple già allineato');
    } catch {
      setSyncResult('Errore durante la sincronizzazione con Calendario Apple');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Università UniBa ITPS"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-2xl animate-in fade-in duration-150"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 340, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className={`ios27-sheet ${
          windowMode === 'visionos26' ? 'apple-window-visionos' : 'apple-window-macos'
        } w-full max-w-[1040px] h-[82vh] flex flex-col gap-4 p-6 text-[var(--ink-primary)] select-none overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3 shrink-0">
          <div className="flex items-center gap-3">
            {windowMode === 'macos27' && (
              <div className="flex items-center gap-2 mr-1">
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Chiudi"
                  className="h-3 w-3 rounded-full bg-[#ff5f57] hover:brightness-110 cursor-pointer"
                />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]" />
              </div>
            )}
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
              <GraduationCap size={20} className="text-sky-300" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">Università · UniBa ITPS (Canale L-Z)</h2>
              <p className="text-xs text-white/60">
                Donato Umberto Muscillo · Matricola 852562 · 21/60 CFU superati (Media 28.8)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {syncResult && <span className="text-xs text-emerald-300 font-medium">{syncResult}</span>}
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncCalendar()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
              <span>Carica Impegni in Calendario Apple</span>
            </button>
            <button
              type="button"
              onClick={() => void launchApp(UNIHUB_LAUNCH_SCRIPT)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-xs font-bold shadow cursor-pointer"
            >
              <Rocket size={12} />
              <span>Lancia UniHub ITPS</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi"
              className="ios27-pill p-1.5 text-white/60 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Sottomenu Università */}
        <div className="ios27-card grid grid-cols-4 gap-2 p-1.5 text-xs font-medium shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('tasks')}
            className={`ios27-pill flex items-center justify-center gap-2 py-2 cursor-pointer ${
              subTab === 'tasks' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
            }`}
          >
            <ListTodo size={14} />
            <span>Task di Studio</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[10px] font-bold tabular-nums">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('overview')}
            className={`ios27-pill flex items-center justify-center gap-2 py-2 cursor-pointer ${
              subTab === 'overview' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
            }`}
          >
            <Calendar size={14} />
            <span>Impegni & Scadenze</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('courses')}
            className={`ios27-pill flex items-center justify-center gap-2 py-2 cursor-pointer ${
              subTab === 'courses' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
            }`}
          >
            <BookOpen size={14} />
            <span>Corsi & Esami ITPS</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('desktop')}
            className={`ios27-pill flex items-center justify-center gap-2 py-2 cursor-pointer ${
              subTab === 'desktop' ? 'ios27-pill--active' : 'text-white/60 hover:text-white'
            }`}
          >
            <ExternalLink size={14} />
            <span>App Standalone UniHub</span>
          </button>
        </div>

        {/* Contenuto Sottomenu */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {subTab === 'tasks' && (
            <div className="flex flex-col gap-3">
              {/* Registratore Lezioni UniBa (Meetily / Whisper Copilot) */}
              <div className="ios27-card flex items-center justify-between gap-3 px-4 py-2.5 border border-sky-400/20 bg-sky-500/[0.06]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isRecordingLecture ? 'bg-rose-500/25 text-rose-300 animate-pulse' : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    <Mic size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      Registratore Lezione UniBa (Whisper)
                    </div>
                    <div className="text-[11px] text-white/55 truncate tabular-nums">
                      {lectureBusy
                        ? 'Trascrizione e salvataggio in unihub_state.json...'
                        : isRecordingLecture
                        ? `Registrazione attiva su ${newTaskCourse} · ${Math.floor(lectureSecs / 60)
                            .toString()
                            .padStart(2, '0')}:${(lectureSecs % 60).toString().padStart(2, '0')}`
                        : 'Registra la lezione offline e salva il riepilogo nei task del corso selezionato'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={lectureBusy}
                  onClick={() => void handleToggleLectureRecording()}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50 ${
                    isRecordingLecture
                      ? 'bg-rose-500 hover:bg-rose-500/90 text-white'
                      : 'bg-white/12 hover:bg-white/20 text-white border border-white/15'
                  }`}
                >
                  {isRecordingLecture ? <Square size={11} /> : <Mic size={12} />}
                  <span>{isRecordingLecture ? 'Stop & Salva' : 'Registra Lezione'}</span>
                </button>
              </div>

              <form onSubmit={handleAddTask} className="ios27-card flex flex-col gap-2.5 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={newTaskCourse}
                    onChange={(e) => setNewTaskCourse(e.target.value)}
                    aria-label="Corso"
                    className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white outline-none"
                  >
                    {ITPS_COURSES.map((c) => (
                      <option key={c.name} value={c.name} className="bg-zinc-900 text-white">
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Nuova task di studio (es. Lezione 2: Coding 2 → 4)..."
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/40 outline-none focus:border-sky-400/60"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-xs font-bold cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Aggiungi Task</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={newTaskDetails}
                  onChange={(e) => setNewTaskDetails(e.target.value)}
                  placeholder="Note opzionali (es. file sorgenti, esercizi a mano, prerequisito prima di if)..."
                  className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white/80 placeholder:text-white/35 outline-none focus:border-sky-400/40"
                />
                {taskFeedback && (
                  <div className="text-[11px] text-emerald-300 font-medium">{taskFeedback}</div>
                )}
              </form>

              {studyTasks.length === 0 ? (
                <div className="ios27-card p-6 text-center text-xs text-white/55">
                  Nessuna task di studio salvata in ~/University_ITPS/unihub_state.json.
                </div>
              ) : (
                studyTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`ios27-card flex items-center justify-between gap-4 p-4 transition-opacity ${
                      task.done ? 'opacity-55' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task.id)}
                      className="flex items-start gap-3 min-w-0 text-left cursor-pointer flex-1"
                    >
                      {task.done ? (
                        <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle size={18} className="text-sky-300 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-sky-300">{task.course}</span>
                          {task.priority === 'high' && !task.done && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[10px] font-bold">
                              Priorità
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-sm font-bold text-white ${
                            task.done ? 'line-through text-white/60' : ''
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.details && (
                          <div className="text-xs text-white/65 mt-0.5">{task.details}</div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {!task.done && (
                        <button
                          type="button"
                          onClick={() => void handleStartFocusOnTask(task)}
                          title="Avvia Focus Studio 50 min"
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-semibold cursor-pointer"
                        >
                          <Play size={12} />
                          <span>Focus 50m</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task.id)}
                        aria-label="Elimina task"
                        className="ios27-pill p-1.5 text-white/45 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'overview' && (
            <div className="flex flex-col gap-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="ios27-card flex items-center justify-between gap-4 p-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{ev.course}</div>
                    <div className="text-xs text-white/70 truncate">{ev.title}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-200 text-xs font-semibold tabular-nums">
                      {ev.dayLabel} · {ev.timeSlot}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {subTab === 'courses' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ITPS_COURSES.map((c) => (
                <div key={c.name} className="ios27-card flex flex-col gap-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{c.name}</span>
                    <span className="text-[11px] font-semibold text-sky-300">{c.prof}</span>
                  </div>
                  <span className="text-xs text-white/65">{c.status}</span>
                </div>
              ))}
            </div>
          )}

          {subTab === 'desktop' && (
            <div className="ios27-card flex flex-col items-center justify-center gap-4 p-8 text-center h-full">
              <GraduationCap size={42} className="text-sky-300" />
              <div className="space-y-1 max-w-md">
                <h3 className="text-base font-bold">UniHub ITPS Standalone</h3>
                <p className="text-xs text-white/65">
                  Avvia l&apos;applicazione desktop completa di UniHub ITPS in background su Apple Silicon M4 senza aprire file nell&apos;editor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void launchApp(UNIHUB_LAUNCH_SCRIPT)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0a84ff] hover:bg-[#0a84ff]/90 text-sm font-bold shadow-lg cursor-pointer"
              >
                <Rocket size={15} />
                <span>Lancia UniHub ITPS</span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default UniHubModal;
