import { useId } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Plus } from 'lucide-react';
import type { Story } from '../api';
import { InkWash } from './ui/InkWash';

export interface FeaturedWork {
  story: Story;
  chapterCount: number;
  imageCount: number;
  /** 最多 5 张分镜缩略图地址 */
  images: string[];
}

interface Props {
  featured: FeaturedWork | null;
  onContinue: (story: Story) => void;
  onNew: () => void;
}

// 一页漫画的五个格子（viewBox 100×125），格子之间留 3 个单位的斜缝。
const PANELS: { points: [number, number][]; tilt: number }[] = [
  { points: [[0, 0], [100, 0], [100, 34], [0, 40]], tilt: -2 },
  { points: [[0, 43], [46, 40.4], [40, 82], [0, 82]], tilt: 2 },
  { points: [[49, 40.2], [100, 37], [100, 82], [43, 82]], tilt: -1.5 },
  { points: [[0, 85], [62, 85], [56, 125], [0, 125]], tilt: 1.5 },
  { points: [[65, 85], [100, 85], [100, 125], [59, 125]], tilt: -2 },
];

const bbox = (pts: [number, number][]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

const EASE = [0.22, 1, 0.36, 1] as const;

function MangaPage({ images }: { images: string[] }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="-1 -1 102 127" className="block h-full w-full overflow-visible" role="img" aria-label="最近作品的分镜">
      <defs>
        {PANELS.map((p, i) => (
          <clipPath key={i} id={`${uid}-clip-${i}`}>
            <polygon points={p.points.map((pt) => pt.join(',')).join(' ')} />
          </clipPath>
        ))}
      </defs>
      {PANELS.map((p, i) => {
        const box = bbox(p.points);
        const src = images[i];
        return (
          <motion.g
            key={i}
            initial={{ opacity: 0, y: -6, rotate: p.tilt * 3, scale: 1.06 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.35 + i * 0.12, ease: EASE }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <g clipPath={`url(#${uid}-clip-${i})`}>
              <rect {...box} fill="var(--paper-2)" />
              {src && (
                <image
                  href={src}
                  {...box}
                  preserveAspectRatio="xMidYMid slice"
                  className="lv-panel-img"
                />
              )}
            </g>
            <polygon
              points={p.points.map((pt) => pt.join(',')).join(' ')}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={0.9}
              strokeLinejoin="round"
            />
          </motion.g>
        );
      })}
    </svg>
  );
}

export function ShelfHero({ featured, onContinue, onNew }: Props) {
  const images = featured?.images ?? [];
  const hasImages = images.length > 0;

  return (
    <section className="relative grid items-center gap-10 pt-6 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-6 lg:pt-10 lg:pb-20">
      {/* 左：一句话 + 下一步 */}
      <div className="relative z-10">
        <h1 className="font-brush text-[clamp(60px,8.6vw,124px)] whitespace-nowrap leading-[0.98] text-[var(--ink)] tracking-[-0.01em]">
          {['把故事', '画成漫画'].map((line, i) => (
            <motion.span
              key={line}
              className="block w-fit"
              initial={{ clipPath: 'inset(0 100% 0 0)', opacity: 0.4 }}
              animate={{ clipPath: 'inset(0 0% 0 0)', opacity: 1 }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.28, ease: [0.65, 0, 0.35, 1] }}
            >
              {line}
            </motion.span>
          ))}
        </h1>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.75, ease: EASE }}
          className="mt-6 max-w-md text-[15px] leading-relaxed text-[var(--ink-2)]"
        >
          和 AI 一起写小说，它会拆成分镜，再一格一格画出来。
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.9, ease: EASE }}
          className="mt-8 flex flex-wrap items-center gap-3"
        >
          {featured ? (
            <button
              type="button"
              onClick={() => onContinue(featured.story)}
              className="lv-cta group inline-flex items-center gap-3 rounded-full bg-[var(--accent)] py-3 pl-6 pr-3 text-[15px] font-semibold text-[var(--accent-ink)]"
            >
              <span className="max-w-[16em] truncate">继续《{featured.story.title}》</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-ink)] text-[var(--accent)] transition-transform duration-300 group-hover:translate-x-1">
                <ArrowRight size={16} />
              </span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onNew}
            className={featured
              ? 'inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_oklch,var(--ink)_22%,transparent)] px-5 py-3 text-[15px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--paper-2)]'
              : 'lv-cta inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-[15px] font-semibold text-[var(--accent-ink)]'}
          >
            <Plus size={16} />
            新建小说
          </button>
        </motion.div>
        {featured && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 1.05 }}
            className="mt-4 text-xs text-[var(--muted)] tabular-nums"
          >
            共 {featured.chapterCount} 话 · {featured.imageCount} 张分镜图
          </motion.p>
        )}
      </div>

      {/* 右：最近作品摊开的一页漫画（可点击直接继续） */}
      <div
        role={featured ? 'button' : undefined}
        tabIndex={featured ? 0 : undefined}
        onClick={featured ? () => onContinue(featured.story) : undefined}
        onKeyDown={
          featured
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onContinue(featured.story);
                }
              }
            : undefined
        }
        aria-label={featured ? `打开《${featured.story.title}》继续创作` : undefined}
        className={`group/page relative mx-auto w-full max-w-[460px] lg:max-w-[500px] lg:justify-self-end focus-ring rounded-[3px] ${
          featured ? 'cursor-pointer' : ''
        }`}
      >
        <div aria-hidden="true" className="lv-speedlines" />
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, rotate: 0 }}
          animate={{ opacity: 1, rotate: 5 }}
          transition={{ duration: 0.8, delay: 0.25, ease: EASE }}
          className="absolute inset-0 translate-x-3 translate-y-2 rounded-[3px] bg-[var(--paper-2)] shadow-[0_24px_48px_-20px_rgba(28,20,14,0.35)] transition-transform duration-500 group-hover/page:translate-x-4 group-hover/page:translate-y-3"
        />
        <motion.div
          initial={{ opacity: 0, rotate: -6, y: 24 }}
          animate={{ opacity: 1, rotate: -2, y: 0 }}
          whileHover={featured ? { rotate: -0.8, y: -4 } : undefined}
          transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
          className="relative aspect-[100/125] rounded-[3px] bg-[oklch(99%_0.004_85)] p-[4.5%] shadow-[0_34px_70px_-24px_rgba(28,20,14,0.45),0_6px_16px_-6px_rgba(28,20,14,0.12)]"
        >
          {hasImages ? (
            <MangaPage images={images} />
          ) : (
            <div className="relative h-full w-full overflow-hidden border-[1.5px] border-[var(--ink)] bg-[var(--paper-2)]">
              <InkWash active={false} />
              <p className="absolute inset-x-0 bottom-6 text-center text-xs text-[var(--muted)]">第一张分镜会出现在这里</p>
            </div>
          )}
          {featured && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-[var(--ink)]/85 px-3 py-1 text-[11px] font-medium text-[var(--paper)] opacity-0 translate-y-1 transition-all duration-250 group-hover/page:opacity-100 group-hover/page:translate-y-0"
            >
              继续《{featured.story.title}》
              <ArrowRight size={11} />
            </span>
          )}
        </motion.div>

        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <filter id="lv-seal-rough">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" />
          </filter>
        </svg>
        {featured && (
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 1.8, rotate: -2 }}
            animate={{ opacity: 0.92, scale: 1, rotate: -9 }}
            transition={{ type: 'spring', stiffness: 520, damping: 22, delay: 1.15 }}
            className="lv-seal font-brush absolute -left-2 bottom-[14%] sm:-left-8"
          >
            连载中
          </motion.div>
        )}
      </div>
    </section>
  );
}
