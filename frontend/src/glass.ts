// 玻璃要随背后的内容调整墨色与浓度。
// 背景读不到（跨域图片）时，按主题选墨色并用较浓的底色。

export type GlassInk = 'light' | 'dark';

const LS_INK = 'lorevista.glassInk';
const LS_TINT = 'lorevista.glassTint';

type Sample = { lum: number; chroma: number };

const luminance = (r: number, g: number, b: number) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

// 画面亮度低于这条线用浅色字。保留 ±0.05 的余量，避免在临界处来回跳。
const INK_LINE = 0.5;
const INK_BAND = 0.05;

function sampleFromImage(img: HTMLImageElement): Sample | null {
  const w = 5;
  const h = 3;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const points: Sample[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      points.push({ lum: luminance(r, g, b), chroma: (max - min) / 255 });
    }
    if (points.length < 5) return null;
    // 去掉两个最暗和两个最亮的点再平均，避免被高光或暗角带偏。
    const sorted = [...points].sort((a, b) => a.lum - b.lum);
    const kept = sorted.slice(2, sorted.length - 2);
    const lum = kept.reduce((sum, p) => sum + p.lum, 0) / kept.length;
    const chroma = kept.reduce((sum, p) => sum + p.chroma, 0) / kept.length;
    const texture = sorted[sorted.length - 1].lum - sorted[0].lum;
    return { lum, chroma: Math.max(chroma, texture) };
  } catch {
    // 跨域图片读不到像素
    return null;
  }
}

export type GlassDecision = {
  ink: GlassInk;
  // 0 最薄，1 最浓
  density: number;
};

export function decideForImage(img: HTMLImageElement | null, lastInk: GlassInk | null): GlassDecision {
  if (!img) return { ink: lastInk ?? 'dark', density: 1 };
  const sample = sampleFromImage(img);
  if (!sample) return { ink: lastInk ?? 'dark', density: 1 };

  let ink: GlassInk;
  if (lastInk === 'light' && sample.lum < INK_LINE + INK_BAND) ink = 'light';
  else if (lastInk === 'dark' && sample.lum > INK_LINE - INK_BAND) ink = 'dark';
  else ink = sample.lum < INK_LINE ? 'light' : 'dark';

  // 背景越接近墨色自身的亮度、纹理越多、颜色越艳，玻璃就要越浓。
  const inkLum = ink === 'light' ? 1 : 0;
  const closeness = 1 - Math.abs(sample.lum - inkLum);
  const density = Math.min(1, Math.max(0, 0.55 * closeness + 0.7 * sample.chroma));
  return { ink, density };
}

export function rememberInk(ink: GlassInk) {
  try {
    localStorage.setItem(LS_INK, ink);
  } catch {}
}

export function recallInk(): GlassInk | null {
  try {
    const value = localStorage.getItem(LS_INK);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

// 用户可调的底色浓度：1 是设计值，0 到 1.5。
export function recallTint(): number {
  try {
    const raw = localStorage.getItem(LS_TINT);
    if (raw === null) return 1;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 && value <= 1.5 ? value : 1;
  } catch {
    return 1;
  }
}

export function rememberTint(value: number) {
  try {
    localStorage.setItem(LS_TINT, String(value));
  } catch {}
}

// 背景可选的种类：默认是小说封面，也可以换成内置的几种。
export const BACKDROP_PRESETS = [
  { id: 'cover', label: '小说封面' },
  { id: 'ink-wash', label: '水墨晕染' },
  { id: 'paper-grain', label: '纸纹' },
  { id: 'none', label: '纯色' },
] as const;

export type BackdropId = (typeof BACKDROP_PRESETS)[number]['id'];

const LS_BACKDROP = 'lorevista.chatBackdrop';

export function recallBackdrop(): BackdropId {
  try {
    const value = localStorage.getItem(LS_BACKDROP) as BackdropId | null;
    return BACKDROP_PRESETS.some((p) => p.id === value) ? (value as BackdropId) : 'cover';
  } catch {
    return 'cover';
  }
}

export function rememberBackdrop(id: BackdropId) {
  try {
    localStorage.setItem(LS_BACKDROP, id);
  } catch {}
}
