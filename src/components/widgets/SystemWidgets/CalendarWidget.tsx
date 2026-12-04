import { memo, useEffect, useMemo, useState, type FC } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Moon,
  Sparkles,
  BookOpen,
  Clock,
  AlertCircle,
} from 'lucide-react';
import type { CalendarWidgetStyle, WidgetConfig, WidgetSize } from '~types';
import {
  getFocusStatus,
  getUniHubUpcomingEvents,
  launchApp,
  type FocusStatus,
  type UniCalendarEvent,
} from '@/services/tauriBridge';
import { useVisibilityPause } from '@/context/VisibilityPauseContext';
import { useLauncherState } from '@/context/LauncherStateContext';
import {
  getMessages,
  formatMonthName,
  formatShortMonth,
  formatShortWeekday,
  type LaunchMeLang,
} from '@/i18n/launchmeLocale';

interface CalendarWidgetProps {
  widget: WidgetConfig;
  size?: WidgetSize;
}

const LOCALE_MAP: Record<LaunchMeLang, string> = {
  it: 'it-IT',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
};

function getWeekdayInitials(localeTag: string): string[] {
  // 2024-01-01 is a Monday
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(2024, 0, 1 + i);
    return new Intl.DateTimeFormat(localeTag, { weekday: 'narrow' }).format(d).toUpperCase();
  });
}

export const CalendarWidget: FC<CalendarWidgetProps> = memo(({ widget, size = widget.size }) => {
  const { isAnimationPaused } = useVisibilityPause();
  const { theme } = useLauncherState();
  const lang: LaunchMeLang = (theme.language as LaunchMeLang) || 'it';
  const localeTag = LOCALE_MAP[lang] ?? 'it-IT';
  const msg = getMessages(lang);
  const weekdays = useMemo(() => getWeekdayInitials(localeTag), [localeTag]);
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const today = useMemo(() => new Date(), []);
  const [focusState, setFocusState] = useState<FocusStatus>({
    is_dnd_active: false,
    mode_name: 'Normale',
    is_silenced: false,
  });

  // Polling a basso consumo per lo stato Full Immersion / Focus di macOS (ogni 45s)
  useEffect(() => {
    if (isAnimationPaused) return;

    let isMounted = true;
    const checkFocus = async () => {
      try {
        const res = await getFocusStatus();
        if (isMounted) setFocusState(res);
      } catch (err) {
        console.warn('[CalendarWidget] Lettura focus status fallita:', err);
      }
    };

    void checkFocus();
    const interval = window.setInterval(checkFocus, 45000);
    return () => {
      isMounted = false;
      window.clearInterval(interval);
    };
  }, [isAnimationPaused]);

  const [uniEvents, setUniEvents] = useState<UniCalendarEvent[]>([]);

  useEffect(() => {
    let active = true;
    void getUniHubUpcomingEvents().then((evs) => {
      if (active) setUniEvents(evs);
    });
    return () => {
      active = false;
    };
  }, []);

  const style: CalendarWidgetStyle = (widget.settings?.style as CalendarWidgetStyle) || 'month';
  const openAppleCalendar = () => {
    void launchApp('/System/Applications/Calendar.app');
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthName = formatMonthName(currentDate, lang).toUpperCase();

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentDate(new Date(year, month + 1, 1));
  };

  // Costruisci le celle della griglia mensile
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Lunedì = 0

  const calendarDays = useMemo(() => {
    const list: Array<{ day: number; isCurrentMonth: boolean; isToday: boolean }> = [];

    // Giorni del mese precedente
    const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      list.push({
        day: prevMonthDays - i,
        isCurrentMonth: false,
        isToday: false,
      });
    }

    // Giorni del mese corrente
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday =
        today.getDate() === d &&
        today.getMonth() === month &&
        today.getFullYear() === year;

      list.push({
        day: d,
        isCurrentMonth: true,
        isToday,
      });
    }

    // Completa la griglia a 35 o 42 celle
    const totalSlots = list.length <= 35 ? 35 : 42;
    const remaining = totalSlots - list.length;
    for (let n = 1; n <= remaining; n++) {
      list.push({
        day: n,
        isCurrentMonth: false,
        isToday: false,
      });
    }

    return list;
  }, [year, month, firstDayIndex, daysInMonth, today]);

  // ───────────────────────── 0. SECRETARY & STUDY SUITE STYLE (#2.4) ─────────────────────────
  if (style === 'secretary') {
    const studyDispense = [
      { id: 'd1', title: 'Fisica 1 - Cinematica & Vettori', progress: 85, date: 'Oggi 10:30' },
      { id: 'd2', title: 'Chimica - Stechiometria & Gas', progress: 60, date: 'Ieri 16:45' },
      { id: 'd3', title: 'Analisi 1 - Limiti e Continuità', progress: 40, date: '3 nov' },
    ];

    const urgentTasks = [
      { id: 'u1', title: 'Consegna Esercizi Fisica', due: 'Oggi 18:00', urgent: true },
    ];

    if (size === '1x1') {
      return (
        <div className="relative w-full h-full flex flex-col justify-between p-2.5 rounded-3xl bg-neutral-900/88 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none">
          <div className="flex items-center justify-between gap-1 min-w-0">
            <Sparkles size={12} className="text-purple-400 shrink-0" />
            <span className="text-[10px] font-bold truncate flex-1">Secretary</span>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                focusState.is_dnd_active ? 'bg-indigo-400' : 'bg-emerald-400'
              }`}
            />
          </div>
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/25 p-2 min-w-0">
            <div className="text-[9px] font-mono uppercase text-amber-300 font-bold">Urgente</div>
            <div className="text-[11px] font-semibold text-white truncate mt-0.5">{urgentTasks[0]?.title}</div>
          </div>
          <div className="text-[9px] font-mono text-white/55 truncate">
            {studyDispense.length} dispense · {focusState.mode_name}
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-900/85 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none">
        {/* Header con Stato Full Immersion macOS */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-1.5">
            <Sparkles size={13} className="text-purple-400" />
            <span className="text-xs font-bold text-white tracking-wide">JARVIS Secretary</span>
          </div>

          <div
            className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              focusState.is_dnd_active
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
            }`}
            title={
              focusState.is_dnd_active
                ? 'Full Immersion di macOS attiva: avvisi vocali soppressi (musica preservata)'
                : 'Modalità normale'
            }
          >
            {focusState.is_dnd_active ? <Moon size={10} /> : <CheckCircle2 size={10} />}
            <span>{focusState.is_dnd_active ? 'Full Immersion' : 'Focus Libero'}</span>
          </div>
        </div>

        {/* Sezione Task Urgenti */}
        <div className="flex flex-col gap-1 my-1">
          <div className="flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider text-amber-400/90 font-bold">
            <AlertCircle size={10} />
            <span>Priorità Urgente</span>
          </div>
          {urgentTasks.map((task) => (
            <div
              key={task.id}
              className="flex items-center justify-between p-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs"
            >
              <span className="font-semibold text-white/95 truncate">{task.title}</span>
              <span className="text-[10px] font-mono text-amber-300 shrink-0 font-bold">{task.due}</span>
            </div>
          ))}
        </div>

        {/* Sezione Help Memoria: Cronologia Dispense Studiate con Barra Avanzamento */}
        <div className="flex flex-col gap-1.5 flex-1 min-h-0 py-1 border-t border-white/10">
          <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-wider text-purple-300 font-bold">
            <div className="flex items-center gap-1">
              <BookOpen size={10} />
              <span>Help Memoria • Dispense</span>
            </div>
            <span className="text-[9px] text-white/40">Progresso</span>
          </div>

          <div className="flex flex-col gap-1.5 overflow-y-auto pr-0.5 scrollbar-none">
            {studyDispense.map((item) => (
              <div key={item.id} className="flex flex-col gap-1 p-1.5 rounded-xl bg-white/5 border border-white/5">
                <div className="flex items-center justify-between text-[11px] leading-tight">
                  <span className="font-medium text-white/90 truncate">{item.title}</span>
                  <span className="text-[9px] font-mono text-purple-300 font-bold shrink-0">{item.progress}%</span>
                </div>
                {/* Barra di avanzamento studio */}
                <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 to-indigo-400 rounded-full"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <div className="flex items-center gap-1 text-[8px] text-white/40 font-mono">
                  <Clock size={8} />
                  <span>{item.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[9px] text-white/40 pt-1 border-t border-white/5 font-mono">
          <span>JARVIS Mark VII</span>
          <span className="text-emerald-400 font-medium">Orchestrazione attiva</span>
        </div>
      </div>
    );
  }

  // ───────────────────────── 1. AGENDA STYLE (#2.3: 1x1 con eventi visibili + 2x2 bilanciato) ─────────────────────────
  if (style === 'agenda') {
    const todayNum = today.getDate();
    const todayWeekday = today.toLocaleDateString(localeTag, { weekday: 'long' }).toUpperCase();
    const todayMonth = today.toLocaleDateString(localeTag, { month: 'long', year: 'numeric' }).toUpperCase();

    const agendaItems =
      uniEvents.length > 0
        ? uniEvents.slice(0, size === '2x2' ? 5 : 3).map((ev, idx) => ({
            time: `${ev.dayLabel} ${ev.timeSlot.split('-')[0]?.trim() ?? ''}`.trim(),
            title: `${ev.course} · ${ev.title}`,
            color: idx === 0 ? 'bg-[#FF3B30]' : idx === 1 ? 'bg-amber-400' : 'bg-sky-400',
          }))
        : [{ time: 'Oggi', title: 'Nessun impegno pianificato', color: 'bg-emerald-400' }];

    if (size === '1x1') {
      const first = agendaItems[0]!;
      return (
        <div
          onClick={openAppleCalendar}
          title="Apri Calendario Apple"
          className="relative w-full h-full flex flex-col justify-between p-2.5 rounded-3xl bg-neutral-900/85 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-extrabold uppercase text-[#FF3B30]">{todayWeekday.slice(0, 3)}</span>
            <span className="text-lg font-black tabular-nums leading-none">{todayNum}</span>
          </div>
          <div className="flex flex-col gap-1 min-w-0 my-auto">
            {agendaItems.slice(0, 2).map((item, i) => (
              <div key={i} className="flex items-center gap-1.5 rounded-lg bg-white/8 px-1.5 py-1 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.color}`} />
                <span className="text-[10px] font-semibold truncate">{item.title}</span>
              </div>
            ))}
          </div>
          <span className="text-[9px] font-mono text-white/55 truncate">{first.time}</span>
        </div>
      );
    }

    return (
      <div
        onClick={openAppleCalendar}
        title="Apri Calendario Apple"
        className="relative w-full h-full flex flex-col justify-between p-3.5 rounded-3xl bg-neutral-900/80 backdrop-blur-2xl border border-white/20 hover:border-white/35 shadow-2xl overflow-hidden text-white select-none cursor-pointer transition-colors"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
          <span className="text-xs font-semibold text-white/90 flex items-center gap-1.5">
            <CalendarIcon size={13} className="text-[#FF3B30]" />
            Agenda UniBa
          </span>
          <span className="text-[10px] text-rose-300 font-mono font-semibold truncate">{todayMonth}</span>
        </div>

        <div className={`flex ${size === '2x2' ? 'flex-col gap-2.5 my-2 flex-1 min-h-0' : 'items-center gap-3 my-auto py-1'}`}>
          <div
            className={`flex ${
              size === '2x2' ? 'flex-row items-center justify-between px-3 py-1.5' : 'flex-col items-center justify-center min-w-[66px]'
            } rounded-2xl overflow-hidden bg-[#1c1c1e] border border-white/15 shadow-inner shrink-0`}
          >
            <div className={`${size === '2x2' ? 'px-2 py-0.5 rounded-md' : 'w-full py-0.5'} bg-[#FF3B30] text-center text-[8.5px] font-extrabold tracking-widest text-white`}>
              {todayWeekday.slice(0, 3)}
            </div>
            <span className={`${size === '2x2' ? 'text-2xl' : 'text-3xl py-2'} font-black tracking-tighter leading-none tabular-nums`}>
              {todayNum}
            </span>
          </div>

          <div className="flex-1 flex flex-col gap-1.5 min-w-0 justify-center">
            {agendaItems.map((item, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-white/5 border border-white/5 text-xs"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.color}`} />
                  <span className="truncate font-medium text-white/90">{item.title}</span>
                </div>
                <span className="text-[10px] text-white/55 font-mono shrink-0">{item.time}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-between items-center text-[10px] text-white/45 pt-1 border-t border-white/5 font-mono">
          <span>{todayWeekday}</span>
          <span className="flex items-center gap-1 text-emerald-400 font-medium">
            <CheckCircle2 size={11} /> {focusState.mode_name}
          </span>
        </div>
      </div>
    );
  }

  // ───────────────────────── 2. DOT MATRIX STYLE (#2.1 distinto da Month!) ─────────────────────────
  if (style === 'dot_matrix') {
    const nextEv = uniEvents[0];
    return (
      <div
        onClick={openAppleCalendar}
        title="Apri Calendario Apple (Dot Matrix)"
        className="relative w-full h-full flex flex-col justify-between p-3 rounded-3xl bg-[#0d0f14]/92 backdrop-blur-2xl border border-white/20 shadow-2xl overflow-hidden text-white select-none cursor-pointer"
      >
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#FF3B30] shadow-[0_0_8px_#FF3B30] shrink-0" />
            <span className="text-[11px] font-mono font-bold tracking-wider uppercase truncate">
              {formatShortMonth(currentDate, lang)} {year}
            </span>
          </div>
          <span className="text-[11px] font-mono font-black text-rose-400 tabular-nums shrink-0">
            {today.getDate()}
          </span>
        </div>

        {/* Matrice a pallini Nothing/Apple Watch style */}
        <div className={`grid ${size === '2x1' ? 'grid-cols-11 gap-1.5 my-auto' : 'grid-cols-7 gap-1.5 my-auto'}`}>
          {calendarDays.slice(0, size === '2x1' ? 33 : 35).map((d, idx) => (
            <div key={idx} className="flex items-center justify-center">
              <span
                title={d.isCurrentMonth ? `${d.day} ${formatShortMonth(currentDate, lang)}` : undefined}
                className={`rounded-full transition-all ${
                  d.isToday
                    ? 'w-2.5 h-2.5 bg-[#FF3B30] shadow-[0_0_8px_rgba(255,59,48,0.9)] ring-2 ring-white/40'
                    : d.isCurrentMonth
                      ? size === '1x1'
                        ? 'w-1.5 h-1.5 bg-white/55'
                        : 'w-2 h-2 bg-white/55'
                      : 'w-1.5 h-1.5 bg-white/12'
                }`}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10 text-[9.5px] font-mono text-white/70 min-w-0">
          <span className="truncate">
            {nextEv ? `${nextEv.course} · ${nextEv.timeSlot.split('-')[0]}` : `${today.getDate()} ${formatShortMonth(today, lang)}`}
          </span>
          {size !== '1x1' && <span className="text-rose-300 shrink-0">DOTS</span>}
        </div>
      </div>
    );
  }

  // ───────────────────────── 2. APPLE CALENDAR + MONTH GRID STYLE ─────────────────────────
  if (size === '1x1') {
    return (
      <div
        onClick={openAppleCalendar}
        title="Apri Calendario Apple"
        className="relative w-full h-full flex flex-col overflow-hidden rounded-3xl bg-[#1c1c1e]/90 backdrop-blur-2xl border border-white/20 hover:border-white/35 shadow-2xl text-white select-none cursor-pointer transition-colors"
      >
        <div className="flex items-center justify-between px-3 py-1 bg-[#FF3B30] text-white shrink-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider">
            {formatShortWeekday(today, lang)}
          </span>
          <span className="text-[10px] font-bold uppercase opacity-95">
            {formatShortMonth(today, lang)}
          </span>
        </div>
        <div className="flex flex-col items-center justify-center flex-1">
          <span className="text-4xl font-black leading-none tabular-nums">{today.getDate()}</span>
        </div>
      </div>
    );
  }

  if (size === '2x1') {
    const nextEv = uniEvents[0];
    return (
      <div
        onClick={openAppleCalendar}
        title="Apri Calendario Apple"
        className="relative w-full h-full flex overflow-hidden rounded-3xl bg-[#1c1c1e]/90 backdrop-blur-2xl border border-white/20 hover:border-white/35 shadow-2xl text-white select-none cursor-pointer transition-colors"
      >
        <div className="flex flex-col w-[92px] shrink-0 border-r border-white/10">
          <div className="px-2.5 py-1 bg-[#FF3B30] text-center text-[10px] font-extrabold uppercase tracking-wider">
            {formatShortWeekday(today, lang)} · {formatShortMonth(today, lang)}
          </div>
          <div className="flex items-center justify-center flex-1">
            <span className="text-4xl font-black leading-none tabular-nums">{today.getDate()}</span>
          </div>
        </div>
        <div className="flex-1 flex flex-col justify-between p-3 min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
            Prossimo Impegno
          </span>
          {nextEv ? (
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{nextEv.course}</div>
              <div className="text-[10.5px] text-white/65 truncate">{nextEv.title}</div>
              <div className="text-[10px] text-amber-300 font-mono mt-0.5">
                {nextEv.dayLabel} · {nextEv.timeSlot}
              </div>
            </div>
          ) : (
            <div className="text-xs text-white/60">Nessun impegno imminente</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={openAppleCalendar}
      title="Apri Calendario Apple"
      className="relative w-full h-full flex flex-col justify-between p-3 rounded-3xl bg-neutral-900/85 backdrop-blur-2xl border border-white/20 hover:border-white/35 shadow-2xl overflow-hidden text-white select-none cursor-pointer transition-colors"
    >
      {/* Month & Navigation Header */}
      <div className="flex items-center justify-between pb-1">
        <span className="text-xs font-bold text-white tracking-wide flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#FF3B30]" />
          {monthName} <span className="text-white/50 font-mono font-normal">{year}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
            title="Mese precedente"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors cursor-pointer"
            title="Mese successivo"
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-semibold text-white/45 mb-0.5 font-mono">
        {weekdays.map((w, idx) => (
          <span key={idx}>{w}</span>
        ))}
      </div>

      {/* Perpetual Month Days Grid */}
      <div className="grid grid-cols-7 gap-0.5 text-center flex-1">
        {calendarDays.slice(0, 35).map((d, index) => (
          <div
            key={index}
            className={`flex items-center justify-center rounded-lg text-[11px] font-medium h-5 transition-all tabular-nums ${
              d.isToday
                ? 'bg-[#FF3B30] text-white font-bold shadow-md shadow-rose-500/40 scale-105 z-10'
                : d.isCurrentMonth
                ? 'text-white/90 hover:bg-white/10'
                : 'text-white/20'
            }`}
          >
            {d.day}
          </div>
        ))}
      </div>

      {/* Footer Info con Prossimo Impegno */}
      <div className="flex justify-between items-center text-[9.5px] text-white/60 pt-1 border-t border-white/10 gap-2">
        <span className="truncate">
          {uniEvents[0]
            ? `${uniEvents[0].dayLabel} · ${uniEvents[0].course}`
            : `${msg.today}: ${today.getDate()} ${formatShortMonth(today, lang)}`}
        </span>
        <span className="text-rose-300 font-mono shrink-0">{year}</span>
      </div>
    </div>
  );
});

CalendarWidget.displayName = 'CalendarWidget';
export default CalendarWidget;
