import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { mangaThumbUrl } from '../api';
import {
  BACKDROP_PRESETS,
  decideForImage,
  recallBackdrop,
  recallInk,
  recallTint,
  rememberBackdrop,
  rememberInk,
  rememberTint,
  type BackdropId,
  type GlassInk,
} from '../glass';

interface Props {
  coverImage?: string | null;
  onInkChange?: (ink: GlassInk, density: number) => void;
  /** 隐藏自带的「背景」按钮：设置已并入统一的设置面板 */
  hideTrigger?: boolean;
  /** 由外部控制面板开关 */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const PRESET_STYLES: Record<Exclude<BackdropId, 'cover' | 'none'>, string> = {
  'ink-wash':
    'radial-gradient(60% 70% at 20% 25%, oklch(72% 0.09 28 / 0.55) 0%, transparent 60%), radial-gradient(55% 65% at 80% 70%, oklch(45% 0.06 250 / 0.5) 0%, transparent 62%), radial-gradient(50% 50% at 60% 10%, oklch(80% 0.07 85 / 0.5) 0%, transparent 58%)',
  'paper-grain':
    'radial-gradient(70% 60% at 30% 30%, oklch(90% 0.03 85 / 0.9) 0%, transparent 65%), radial-gradient(60% 70% at 75% 75%, oklch(78% 0.05 60 / 0.75) 0%, transparent 65%)',
};

/** 背景与浓度的设置控件：聊天页和统一设置面板共用 */
export function BackdropControls() {
  const [backdrop, setBackdrop] = useState<BackdropId>(recallBackdrop);
  const [tint, setTint] = useState(recallTint);
  return (
    <>
      <div className="space-y-1">
        {BACKDROP_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              setBackdrop(preset.id);
              rememberBackdrop(preset.id);
            }}
            className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
              backdrop === preset.id
                ? 'bg-violet-600 text-[oklch(97%_0.02_85)]'
                : 'text-gray-300 hover:bg-gray-800'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        <label className="text-xs font-medium text-gray-300">玻璃浓度 {tint.toFixed(2)}</label>
        <input
          type="range"
          min={0}
          max={1.5}
          step={0.05}
          value={tint}
          aria-label="玻璃浓度"
          onChange={(e) => {
            const next = Number(e.target.value);
            setTint(next);
            rememberTint(next);
            window.dispatchEvent(new Event('lorevista:tint'));
          }}
          className="w-full"
        />
      </div>
    </>
  );
}

export default function ChatBackdrop({ coverImage, onInkChange, hideTrigger, open, onOpenChange }: Props) {
  const [backdrop, setBackdrop] = useState<BackdropId>(recallBackdrop);
  const [tint, setTint] = useState(recallTint);
  const [innerOpen, setInnerOpen] = useState(false);
  const pickerOpen = open ?? innerOpen;
  const setPickerOpen = (next: boolean | ((v: boolean) => boolean)) => {
    const value = typeof next === 'function' ? next(pickerOpen) : next;
    onOpenChange ? onOpenChange(value) : setInnerOpen(value);
  };
  const imgRef = useRef<HTMLImageElement>(null);
  const lastInk = useRef<GlassInk | null>(recallInk());

  const coverUrl = coverImage ? mangaThumbUrl(coverImage, 1280) : null;

  // 背景换了就重新采样，决定墨色和浓度。
  useEffect(() => {
    if (backdrop !== 'cover' || !coverUrl) {
      // 读不到像素的渐变或纯色：按主题选墨色，用较浓的底色。
      const ink: GlassInk = backdrop === 'none' ? 'dark' : lastInk.current ?? 'dark';
      onInkChange?.(ink, backdrop === 'none' ? 0.6 : 1);
      return;
    }
    const img = imgRef.current;
    if (!img) return;
    const apply = () => {
      const decision = decideForImage(img, lastInk.current);
      lastInk.current = decision.ink;
      rememberInk(decision.ink);
      onInkChange?.(decision.ink, decision.density);
    };
    if (img.complete && img.naturalWidth > 0) apply();
    else img.addEventListener('load', apply, { once: true });
  }, [backdrop, coverUrl, onInkChange]);

  return (
    <>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {backdrop === 'cover' && coverUrl && (
          <img
            ref={imgRef}
            src={coverUrl}
            alt=""
            data-glisse-backdrop=""
            className="h-full w-full object-cover scale-110 blur-2xl saturate-75"
          />
        )}
        {backdrop !== 'cover' && backdrop !== 'none' && (
          <div className="h-full w-full" style={{ background: PRESET_STYLES[backdrop] }} />
        )}
        {/* 压一层纸色，让背景退到文字后面 */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, oklch(97.5% 0.008 85 / 0.82) 0%, oklch(97.5% 0.008 85 / 0.7) 50%, oklch(97.5% 0.008 85 / 0.84) 100%)',
          }}
        />
      </div>

      {/* 背景与浓度设置 */}
      {hideTrigger ? null : (
      <div className="absolute bottom-16 right-4 z-20">
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="lg-surface flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px]"
          aria-label="聊天背景设置"
          title="聊天背景"
        >
          <ImageIcon size={12} />
          背景
        </button>
        {pickerOpen && (
          <div className="lg-surface absolute right-0 top-full mt-1.5 w-44 rounded-xl p-2">
            <div className="mb-1 px-1 text-[10px] lg-ink-2">背景</div>
            {BACKDROP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setBackdrop(preset.id);
                  rememberBackdrop(preset.id);
                }}
                className="lg-row block w-full rounded-lg px-2 py-1.5 text-left text-xs"
                data-selected={backdrop === preset.id}
              >
                {preset.label}
              </button>
            ))}
            <div className="mb-1 mt-2 px-1 text-[10px] lg-ink-2">玻璃浓度 {tint.toFixed(2)}</div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={tint}
              aria-label="玻璃浓度"
              onChange={(e) => {
                const next = Number(e.target.value);
                setTint(next);
                rememberTint(next);
               window.dispatchEvent(new Event('lorevista:tint'));
              }}
              className="w-full"
            />
          </div>
        )}
      </div>
      )}
    </>
  );
}
