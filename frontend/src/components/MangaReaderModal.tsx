import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Moon,
  Rows3,
  Sun,
  X,
  BookOpen,
} from 'lucide-react';
import { mangaImageUrl } from '../api';

export interface ReaderImageItem {
  image_number: number;
  image_path: string;
  prompt?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  storyTitle?: string;
  chapterNumber?: number;
  totalChapters?: number;
  hasPrevChapter?: boolean;
  hasNextChapter?: boolean;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  images: ReaderImageItem[];
  imageVersions?: Record<number, number>;
}

type LayoutMode = 'strip' | 'single';
type ReaderTheme = 'ink' | 'paper';

export function MangaReaderModal({
  open,
  onClose,
  storyTitle,
  chapterNumber,
  totalChapters,
  hasPrevChapter,
  hasNextChapter,
  onPrevChapter,
  onNextChapter,
  images,
  imageVersions = {},
}: Props) {
  const [layout, setLayout] = useState<LayoutMode>('strip');
  const [theme, setTheme] = useState<ReaderTheme>('ink');
  const [pageIdx, setPageIdx] = useState(0);
  const [prevChapterKey, setPrevChapterKey] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const chapterKey = `${chapterNumber ?? ''}-${images.length}`;
  if (chapterKey !== prevChapterKey) {
    setPrevChapterKey(chapterKey);
    setPageIdx(0);
  }

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [open, chapterNumber]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (layout === 'single') {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          setPageIdx((i) => Math.max(0, i - 1));
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
          e.preventDefault();
          setPageIdx((i) => Math.min(Math.max(0, images.length - 1), i + 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, layout, images.length, onClose]);

  const isInk = theme === 'ink';
  const safeIdx = Math.min(pageIdx, Math.max(0, images.length - 1));
  const currentImg = images[safeIdx];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className={`fixed inset-0 z-50 flex flex-col transition-colors duration-300 ${
            isInk ? 'bg-[#151210] text-[#f4efe6]' : 'bg-[var(--paper)] text-[var(--ink)]'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="沉浸阅读模式"
        >
          {/* Top bar */}
          <header
            className={`shrink-0 h-14 px-3 sm:px-6 flex items-center justify-between gap-3 border-b backdrop-blur-md transition-colors ${
              isInk
                ? 'bg-[#151210]/85 border-white/10'
                : 'bg-[color-mix(in_oklch,var(--paper)_88%,transparent)] border-[color-mix(in_oklch,var(--ink)_12%,transparent)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)] shrink-0">
                <BookOpen size={14} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {storyTitle && (
                    <span className="font-serif-sc text-sm font-semibold truncate max-w-[140px] sm:max-w-[240px]">
                      {storyTitle}
                    </span>
                  )}
                  <span className={`text-xs shrink-0 tabular-nums ${isInk ? 'text-white/60' : 'text-[var(--muted)]'}`}>
                    第 {chapterNumber ?? '–'} 话
                    {totalChapters ? ` / 共 ${totalChapters} 话` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Layout toggle */}
              <div
                className={`inline-flex rounded-lg p-0.5 border text-xs ${
                  isInk
                    ? 'bg-white/5 border-white/10'
                    : 'bg-[var(--paper-2)] border-[color-mix(in_oklch,var(--ink)_12%,transparent)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setLayout('strip')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                    layout === 'strip'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : isInk
                        ? 'text-white/65 hover:text-white'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                  title="条漫连看"
                >
                  <Rows3 size={13} />
                  <span className="hidden sm:inline">条漫</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('single')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                    layout === 'single'
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : isInk
                        ? 'text-white/65 hover:text-white'
                        : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                  title="单页翻看"
                >
                  <Columns2 size={13} />
                  <span className="hidden sm:inline">单页</span>
                </button>
              </div>

              {/* Theme toggle */}
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'ink' ? 'paper' : 'ink'))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  isInk
                    ? 'border-white/12 bg-white/5 text-white/80 hover:bg-white/10'
                    : 'border-[color-mix(in_oklch,var(--ink)_14%,transparent)] bg-[var(--paper-2)] text-[var(--ink)] hover:bg-[var(--paper-3)]'
                }`}
                title={isInk ? '切换为宣纸浅底' : '切换为暗墨深底'}
              >
                {isInk ? <Sun size={13} /> : <Moon size={13} />}
                <span className="hidden sm:inline">{isInk ? '宣纸' : '暗墨'}</span>
              </button>

              {/* Close */}
              <button
                type="button"
                onClick={onClose}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  isInk
                    ? 'border-white/12 bg-white/5 text-white/80 hover:bg-white/12'
                    : 'border-[color-mix(in_oklch,var(--ink)_14%,transparent)] bg-[var(--paper-2)] text-[var(--ink)] hover:bg-[var(--paper-3)]'
                }`}
                title="退出阅读模式 (Esc)"
              >
                <X size={14} />
                <span className="hidden sm:inline">退出</span>
              </button>
            </div>
          </header>

          {/* Body */}
          {images.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
              <p className="font-serif-sc text-lg font-semibold mb-2">
                第 {chapterNumber ?? '–'} 话还没有生成漫画
              </p>
              <p className={`text-xs mb-6 ${isInk ? 'text-white/55' : 'text-[var(--muted)]'}`}>
                可以先翻到其他话，或退出阅读模式去画本话分镜。
              </p>
              <div className="flex items-center gap-3">
                {hasPrevChapter && onPrevChapter && (
                  <button
                    type="button"
                    onClick={onPrevChapter}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-medium transition-colors ${
                      isInk
                        ? 'border-white/15 bg-white/5 hover:bg-white/10'
                        : 'border-[color-mix(in_oklch,var(--ink)_18%,transparent)] hover:bg-[var(--paper-2)]'
                    }`}
                  >
                    <ChevronLeft size={14} />
                    上一话
                  </button>
                )}
                {hasNextChapter && onNextChapter && (
                  <button
                    type="button"
                    onClick={onNextChapter}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold hover:bg-[var(--accent-deep)] transition-colors"
                  >
                    下一话
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>
            </div>
          ) : layout === 'strip' ? (
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 sm:px-6 py-8">
              <div className="mx-auto max-w-[760px]">
                {/* Chapter title card */}
                <div className="mb-8 text-center">
                  <div className={`text-[11px] tracking-[0.26em] uppercase ${isInk ? 'text-white/45' : 'text-[var(--muted)]'}`}>
                    {storyTitle || 'LoreVista'}
                  </div>
                  <h2 className="mt-1.5 font-serif-sc text-2xl sm:text-3xl font-bold tracking-wide">
                    第 {chapterNumber ?? '–'} 话
                  </h2>
                  <div className="mx-auto mt-3 h-[2px] w-10 bg-[var(--accent)]" />
                </div>

                {/* Vertical comic panels */}
                <div className="space-y-4">
                  {images.map((item) => (
                    <figure key={item.image_number} className="relative">
                      <img
                        src={mangaImageUrl(item.image_path, imageVersions[item.image_number])}
                        alt={`第 ${chapterNumber ?? ''} 话 第 ${item.image_number} 格`}
                        className={`block w-full h-auto ${
                          isInk
                            ? 'shadow-[0_16px_48px_-16px_rgba(0,0,0,0.85)]'
                            : 'border border-[color-mix(in_oklch,var(--ink)_14%,transparent)] shadow-[0_14px_34px_-16px_rgba(28,20,14,0.28)]'
                        }`}
                        loading="lazy"
                        decoding="async"
                      />
                    </figure>
                  ))}
                </div>

                {/* End-of-chapter footer */}
                <div className="mt-12 pb-8 flex flex-col items-center gap-5">
                  <div className={`text-xs tracking-widest ${isInk ? 'text-white/45' : 'text-[var(--muted)]'}`}>
                    — 第 {chapterNumber ?? '–'} 话完 · 共 {images.length} 格 —
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={!hasPrevChapter || !onPrevChapter}
                      onClick={onPrevChapter}
                      className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border text-xs font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
                        isInk
                          ? 'border-white/15 bg-white/5 hover:bg-white/12'
                          : 'border-[color-mix(in_oklch,var(--ink)_18%,transparent)] hover:bg-[var(--paper-2)]'
                      }`}
                    >
                      <ChevronLeft size={14} />
                      上一话
                    </button>
                    {hasNextChapter && onNextChapter ? (
                      <button
                        type="button"
                        onClick={onNextChapter}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-deep)] text-[var(--accent-ink)] text-xs font-semibold transition-colors"
                      >
                        阅读下一话
                        <ChevronRight size={14} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onClose}
                        className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border text-xs font-medium transition-colors ${
                          isInk
                            ? 'border-white/15 bg-white/5 hover:bg-white/12'
                            : 'border-[color-mix(in_oklch,var(--ink)_18%,transparent)] hover:bg-[var(--paper-2)]'
                        }`}
                      >
                        返回画板
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Single-page mode */
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="relative flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 select-none">
                {currentImg && (
                  <motion.img
                    key={`${chapterNumber}-${currentImg.image_number}`}
                    initial={{ opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22 }}
                    src={mangaImageUrl(currentImg.image_path, imageVersions[currentImg.image_number])}
                    alt={`第 ${chapterNumber ?? ''} 话 第 ${currentImg.image_number} 格`}
                    className={`max-h-full max-w-full object-contain ${
                      isInk
                        ? 'shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]'
                        : 'border border-[color-mix(in_oklch,var(--ink)_16%,transparent)] shadow-[0_20px_50px_-16px_rgba(28,20,14,0.3)]'
                    }`}
                  />
                )}
                {/* Side tap zones */}
                {safeIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                    aria-label="上一格"
                    className={`absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full flex items-center justify-center border backdrop-blur-sm transition-colors ${
                      isInk
                        ? 'bg-black/45 border-white/15 text-white hover:bg-black/70'
                        : 'bg-[var(--paper)]/85 border-[color-mix(in_oklch,var(--ink)_16%,transparent)] text-[var(--ink)] hover:bg-[var(--paper-2)]'
                    }`}
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}
                {safeIdx < images.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setPageIdx((i) => Math.min(images.length - 1, i + 1))}
                    aria-label="下一格"
                    className={`absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full flex items-center justify-center border backdrop-blur-sm transition-colors ${
                      isInk
                        ? 'bg-black/45 border-white/15 text-white hover:bg-black/70'
                        : 'bg-[var(--paper)]/85 border-[color-mix(in_oklch,var(--ink)_16%,transparent)] text-[var(--ink)] hover:bg-[var(--paper-2)]'
                    }`}
                  >
                    <ChevronRight size={20} />
                  </button>
                )}
              </div>

              {/* Single-page bottom control bar */}
              <div
                className={`shrink-0 h-14 px-4 sm:px-6 border-t flex items-center justify-between gap-3 text-xs ${
                  isInk
                    ? 'bg-[#151210]/90 border-white/10'
                    : 'bg-[var(--paper)] border-[color-mix(in_oklch,var(--ink)_12%,transparent)]'
                }`}
              >
                <button
                  type="button"
                  disabled={!hasPrevChapter || !onPrevChapter}
                  onClick={onPrevChapter}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg disabled:opacity-30 hover:text-[var(--accent)] transition-colors"
                >
                  <ChevronLeft size={14} />
                  上一话
                </button>
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="font-semibold">
                    {safeIdx + 1} / {images.length}
                  </span>
                  <span className={`hidden sm:inline ${isInk ? 'text-white/40' : 'text-[var(--muted)]'}`}>
                    （方向键翻页）
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!hasNextChapter || !onNextChapter}
                  onClick={onNextChapter}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg disabled:opacity-30 hover:text-[var(--accent)] transition-colors"
                >
                  下一话
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
