import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Sparkles, Star } from 'lucide-react';
import type { VoxelThreeRoleColors, VoxelVerseStyleId } from './voxelVerseThemes';

export interface VoxelVerseStageProps {
  styleId: VoxelVerseStyleId;
  fontFamily: string;
  colors: VoxelThreeRoleColors;
  words: string[];
  activeWordIndex: number;
  lineKey: string;
  nextLineText?: string;
}

const SPRING_SNAP = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.75 };
const SPRING_BOUNCE = { type: 'spring' as const, stiffness: 460, damping: 20, mass: 0.7 };

export const VoxelVerseStage: React.FC<VoxelVerseStageProps> = ({
  styleId,
  fontFamily,
  colors,
  words,
  activeWordIndex,
  lineKey,
  nextLineText,
}) => {
  const safeIdx = Math.max(0, Math.min(activeWordIndex, Math.max(0, words.length - 1)));
  const activeWord = words[safeIdx] ?? '';
  const prevWord = safeIdx > 0 ? words[safeIdx - 1] ?? '' : '';
  const prevPrevWord = safeIdx > 1 ? words[safeIdx - 2] ?? '' : '';
  const nextWord = safeIdx < words.length - 1 ? words[safeIdx + 1] ?? '' : '';
  const contextLine = words.slice(0, safeIdx).join(' ');
  const motionKey = `${lineKey}-${safeIdx}-${activeWord}`;

  const renderShape = () => {
    switch (styleId) {
      case 'ship':
        return (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <span className="min-h-[24px] text-lg font-medium tracking-tight" style={{ color: colors.supporting }}>
              {prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, y: 22, scale: 0.88 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -22, scale: 0.9 }}
                transition={SPRING_SNAP}
                style={{
                  backgroundColor: colors.highlight,
                  color: colors.inkOnHighlight,
                }}
                className="rounded-2xl px-7 py-2.5 text-4xl sm:text-5xl font-extrabold tracking-tight shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            <span className="min-h-[24px] text-lg font-medium tracking-tight" style={{ color: colors.supporting }}>
              {nextWord || '\u00A0'}
            </span>
          </div>
        );

      case 'portal':
        return (
          <div className="flex w-full max-w-lg flex-col items-center gap-3">
            <div className="flex w-full justify-end pr-6">
              <span
                className="rounded-full border border-white/15 bg-white/8 px-4 py-1 text-sm font-medium backdrop-blur-md"
                style={{ color: colors.supporting }}
              >
                {prevPrevWord || '\u00A0'}
              </span>
            </div>
            <div className="flex w-full items-center justify-start gap-2 pl-4">
              <span
                className="rounded-full border border-white/15 bg-white/10 px-5 py-1.5 text-lg font-semibold backdrop-blur-md"
                style={{ color: colors.text }}
              >
                {prevWord || '...'}
              </span>
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.84, x: -14 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9, x: 14 }}
                transition={SPRING_SNAP}
                className="flex items-center gap-2.5"
              >
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full border"
                  style={{ borderColor: colors.highlight, color: colors.highlight }}
                >
                  <ArrowUpRight className="h-4 w-4" />
                </span>
                <span
                  style={{
                    backgroundColor: colors.highlight,
                    color: colors.inkOnHighlight,
                  }}
                  className="rounded-full px-8 py-3 text-4xl sm:text-5xl font-extrabold tracking-tight shadow-2xl"
                >
                  {activeWord}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'orbit':
        return (
          <div className="relative flex h-64 w-full max-w-xl items-center justify-center">
            {/* Ellisse orbitale */}
            <div
              className="pointer-events-none absolute h-36 w-[88%] rounded-[50%] border"
              style={{
                borderColor: `${colors.supporting}`,
                transform: 'rotate(-8deg)',
              }}
            />
            <span
              className="absolute left-12 top-10 text-base font-medium"
              style={{ color: colors.supporting }}
            >
              {prevWord}
            </span>
            <span
              className="absolute right-10 bottom-12 text-base font-medium"
              style={{ color: colors.supporting }}
            >
              {nextWord}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.78, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.82, rotate: 6 }}
                transition={SPRING_SNAP}
                style={{ color: colors.highlight }}
                className="relative z-10 text-5xl sm:text-6xl font-extrabold tracking-tight drop-shadow-[0_10px_28px_rgba(0,0,0,0.6)]"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'reel':
        return (
          <div className="flex flex-col items-center justify-center gap-2 text-center">
            <span className="min-h-[22px] text-sm font-medium tracking-wide" style={{ color: colors.supporting }}>
              {prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, y: 28, rotateX: 35 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                exit={{ opacity: 0, y: -28, rotateX: -35 }}
                transition={SPRING_SNAP}
                style={{ color: colors.highlight }}
                className="text-5xl sm:text-6xl font-light italic tracking-tight"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            <span className="min-h-[22px] text-sm font-medium tracking-wide" style={{ color: colors.supporting }}>
              {nextWord || '\u00A0'}
            </span>
          </div>
        );

      case 'elastic':
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <span
              className="min-h-[28px] text-xl font-semibold -rotate-2"
              style={{ color: colors.supporting }}
            >
              {contextLine || prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.72, rotate: -8 }}
                animate={{ opacity: 1, scale: 1, rotate: -3 }}
                exit={{ opacity: 0, scale: 0.85, rotate: 2 }}
                transition={SPRING_BOUNCE}
                className="relative"
              >
                <div
                  style={{
                    backgroundColor: colors.highlight,
                    color: colors.inkOnHighlight,
                  }}
                  className="rounded-xl px-8 py-3 text-4xl sm:text-5xl font-black tracking-tight shadow-2xl"
                >
                  {activeWord}
                </div>
                <Sparkles
                  className="absolute -right-6 -top-4 h-5 w-5"
                  style={{ color: colors.highlight }}
                />
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'fable':
        return (
          <div className="flex w-full max-w-lg flex-col gap-3 px-6">
            <div className="flex items-center gap-2 self-start text-lg" style={{ color: colors.supporting }}>
              <span className="h-2.5 w-2.5 rounded-full bg-current opacity-70" />
              <span>{prevPrevWord || prevWord || '\u00A0'}</span>
            </div>
            <div className="self-center text-2xl font-medium" style={{ color: colors.text }}>
              {prevWord || '\u00A0'}
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, x: 18, y: 10 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={SPRING_SNAP}
                className="flex flex-col items-end gap-2 self-end"
              >
                <span
                  style={{ color: colors.highlight }}
                  className="text-4xl sm:text-5xl font-bold tracking-tight"
                >
                  {activeWord}
                </span>
                <Star className="h-7 w-7 fill-current" style={{ color: colors.highlight }} />
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'visual':
        return (
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="text-lg font-medium" style={{ color: colors.supporting }}>
              {prevPrevWord || '\u00A0'}
            </span>
            <span className="text-2xl font-semibold" style={{ color: colors.text }}>
              {prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, y: 16, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14 }}
                transition={SPRING_SNAP}
                className="flex items-center gap-2.5 text-5xl sm:text-6xl font-extrabold tracking-tight"
                style={{ color: colors.highlight }}
              >
                <Star className="h-7 w-7 fill-current shrink-0" />
                <span>{activeWord}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'surge':
        return (
          <div className="flex w-full max-w-xl flex-col items-center gap-4 text-center">
            <span className="min-h-[28px] text-xl font-medium" style={{ color: colors.supporting }}>
              {contextLine || prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, y: 20, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -18 }}
                transition={SPRING_SNAP}
                style={{ color: colors.highlight }}
                className="text-5xl sm:text-6xl font-black tracking-tight"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            <svg viewBox="0 0 320 26" className="h-6 w-72 overflow-visible">
              <path
                d="M 4 14 Q 80 2 160 14 T 316 14"
                fill="none"
                stroke={colors.highlight}
                strokeWidth="2.6"
                strokeLinecap="round"
                opacity="0.9"
              />
              <path
                d="M 18 20 Q 95 9 168 20 T 305 20"
                fill="none"
                stroke={colors.supporting}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        );

      case 'echo':
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="min-h-[26px] text-lg font-medium" style={{ color: colors.supporting }}>
              {contextLine || prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.08 }}
                transition={SPRING_SNAP}
                className="relative"
              >
                {/* Copie fantasma outline dietro */}
                <span
                  aria-hidden
                  style={{
                    WebkitTextStroke: `1.5px ${colors.supporting}`,
                    color: 'transparent',
                  }}
                  className="pointer-events-none absolute -top-3 left-3 text-5xl sm:text-6xl font-black tracking-tight opacity-60"
                >
                  {activeWord}
                </span>
                <span
                  aria-hidden
                  style={{
                    WebkitTextStroke: `1.5px ${colors.highlight}`,
                    color: 'transparent',
                  }}
                  className="pointer-events-none absolute -top-1.5 left-1.5 text-5xl sm:text-6xl font-black tracking-tight opacity-75"
                >
                  {activeWord}
                </span>
                <span
                  style={{ color: colors.highlight }}
                  className="relative z-10 text-5xl sm:text-6xl font-black tracking-tight"
                >
                  {activeWord}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'halo':
        return (
          <div className="relative flex h-64 w-64 items-center justify-center">
            <div
              className="pointer-events-none absolute inset-2 rounded-full border-2 opacity-65"
              style={{
                borderColor: colors.highlight,
                boxShadow: `0 0 36px ${colors.highlight}44`,
              }}
            />
            <div
              className="pointer-events-none absolute inset-6 rounded-full border opacity-35"
              style={{ borderColor: colors.supporting }}
            />
            <span
              className="absolute -top-2 text-sm font-medium tracking-wide"
              style={{ color: colors.supporting }}
            >
              {prevWord}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                transition={SPRING_SNAP}
                style={{
                  color: colors.highlight,
                  textShadow: `0 0 28px ${colors.highlight}88`,
                }}
                className="relative z-10 text-4xl sm:text-5xl font-black tracking-tight"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
          </div>
        );

      case 'cascade':
        return (
          <div className="flex w-full max-w-lg flex-col gap-3.5 px-6">
            <div className="flex items-center gap-3 self-start">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/55">
                Gradino 1
              </span>
              <span className="text-lg font-semibold" style={{ color: colors.supporting }}>
                {prevPrevWord || '\u00A0'}
              </span>
            </div>
            <div
              className="ml-10 self-start rounded-r-xl border-l-[3px] border-b-2 bg-white/[0.04] px-4 py-1.5 text-2xl font-bold backdrop-blur-md"
              style={{ borderColor: colors.supporting, color: colors.text }}
            >
              {prevWord || '...'}
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, x: -24, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 18, y: -12, scale: 0.92 }}
                transition={SPRING_SNAP}
                style={{
                  color: '#ffffff',
                  borderColor: colors.highlight,
                  background: `linear-gradient(135deg, ${colors.highlight}38, rgba(15,23,42,0.72))`,
                  boxShadow: `0 18px 44px ${colors.highlight}44`,
                }}
                className="ml-20 self-start rounded-2xl border-2 px-7 py-2.5 text-4xl sm:text-5xl font-black tracking-tight"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            {nextWord && (
              <div
                className="ml-32 self-start text-sm font-semibold opacity-55"
                style={{ color: colors.supporting }}
              >
                ↳ {nextWord}
              </div>
            )}
          </div>
        );

      case 'starboy':
        return (
          <div className="relative flex w-full max-w-xl flex-col items-center justify-center gap-3 py-6 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl opacity-55 blur-2xl"
              style={{
                background: `radial-gradient(circle, ${colors.highlight}55 0%, transparent 72%)`,
              }}
            />
            <span className="text-base font-semibold uppercase tracking-widest" style={{ color: colors.supporting }}>
              {contextLine || prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.78, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.12, y: -16 }}
                transition={SPRING_BOUNCE}
                style={{
                  color: '#ffffff',
                  textShadow: `0 0 28px ${colors.highlight}, 0 0 58px ${colors.highlight}`,
                }}
                className="relative z-10 text-5xl sm:text-6xl font-black uppercase tracking-tight"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            <span className="text-sm font-medium tracking-wide opacity-65" style={{ color: colors.supporting }}>
              {nextWord || '\u00A0'}
            </span>
          </div>
        );

      case 'prism':
        return (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <span className="text-lg font-medium" style={{ color: colors.supporting }}>
              {prevWord || '\u00A0'}
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.85, rotate: -2 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9, rotate: 2 }}
                transition={SPRING_SNAP}
                style={{
                  color: '#ffffff',
                  textShadow: '-2.5px 0 rgba(56,189,248,0.92), 2.5px 0 rgba(251,146,60,0.92)',
                }}
                className="rounded-2xl border border-white/25 bg-white/10 px-8 py-3 text-5xl sm:text-6xl font-black tracking-tight backdrop-blur-xl"
              >
                {activeWord}
              </motion.div>
            </AnimatePresence>
            <span className="text-base font-medium" style={{ color: colors.supporting }}>
              {nextWord || '\u00A0'}
            </span>
          </div>
        );

      case 'matrix':
        return (
          <div className="flex flex-col items-center justify-center gap-4 text-center">
            <span className="text-sm font-semibold uppercase tracking-widest" style={{ color: colors.supporting }}>
              {prevWord || '\u00A0'}
            </span>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {Array.from(activeWord).map((ch, idx) => (
                <motion.span
                  key={`${motionKey}-${idx}`}
                  initial={{ opacity: 0, y: 18, scale: 0.75 }}
                  animate={{ opacity: 1, y: Math.sin(idx * 0.9) * 6, scale: 1 }}
                  transition={{ ...SPRING_BOUNCE, delay: idx * 0.025 }}
                  style={{
                    backgroundColor: `${colors.highlight}26`,
                    borderColor: colors.highlight,
                    color: '#ffffff',
                  }}
                  className="inline-flex h-14 min-w-[42px] items-center justify-center rounded-xl border px-2.5 text-3xl sm:text-4xl font-black shadow-lg"
                >
                  {ch}
                </motion.span>
              ))}
            </div>
            <span className="text-sm font-medium" style={{ color: colors.supporting }}>
              {nextWord || '\u00A0'}
            </span>
          </div>
        );

      case 'scatter':
        return (
          <div className="relative flex h-60 w-full max-w-lg flex-col justify-between p-4">
            <div className="flex items-center justify-between text-lg font-medium" style={{ color: colors.supporting }}>
              <span>{prevWord}</span>
              <span>{prevPrevWord}</span>
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={motionKey}
                initial={{ opacity: 0, scale: 0.85, rotate: -3 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={SPRING_SNAP}
                className="relative self-center border-2 px-6 py-2.5"
                style={{ borderColor: colors.highlight }}
              >
                <Star
                  className="absolute -right-3 -top-3 h-5 w-5 fill-current"
                  style={{ color: colors.highlight }}
                />
                <span
                  style={{ color: colors.highlight }}
                  className="text-4xl sm:text-5xl font-extrabold tracking-tight"
                >
                  {activeWord}
                </span>
              </motion.div>
            </AnimatePresence>
            <div className="self-end text-sm font-medium" style={{ color: colors.supporting }}>
              {nextWord}
            </div>
          </div>
        );
    }
  };

  return (
    <div
      style={{ fontFamily }}
      className="relative z-10 flex h-full w-full flex-col items-center justify-center px-6 pb-14 text-center"
    >
      <div className="flex w-full max-w-2xl items-center justify-center [&>*]:max-w-full">
        {renderShape()}
      </div>
      {nextLineText && (
        <p
          className="mt-8 max-w-lg text-center text-xs sm:text-sm font-medium tracking-wide opacity-60 leading-snug"
          style={{ color: colors.supporting }}
        >
          {nextLineText}
        </p>
      )}
    </div>
  );
};
