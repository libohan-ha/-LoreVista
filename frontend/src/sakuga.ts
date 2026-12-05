type SakugaTag =
  | 'sakuga-button'
  | 'sakuga-progress'
  | 'sakuga-input'
  | 'sakuga-tabs'
  | 'sakuga-toast'
  | 'sakuga-tooltip';

const FILES: Record<SakugaTag, string> = {
  'sakuga-button': 'button',
  'sakuga-progress': 'progress',
  'sakuga-input': 'input',
  'sakuga-tabs': 'tabs',
  'sakuga-toast': 'toast',
  'sakuga-tooltip': 'tooltip',
};

const loading = new Map<string, Promise<void>>();

function loadScript(name: string): Promise<void> {
  const existing = loading.get(name);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `/sakuga-vfx/${name}.js`;
    script.onload = () => resolve();
    script.onerror = () => {
      loading.delete(name);
      reject(new Error(`加载 ${name}.js 失败`));
    };
    document.head.appendChild(script);
  });
  loading.set(name, promise);
  return promise;
}

let themeApplied = false;

// 特效配色默认是紫/粉，这里改成项目里的朱红与纸墨色。
function applyTheme() {
  if (themeApplied) return;
  const fx = (window as any).SakugaFX;
  if (!fx?.P) return;
  themeApplied = true;
  Object.assign(fx.P, {
    fill: '#fbf7ee',
    shade: '#f6cdc0',
    line: '#c8442b',
    accent: '#d93a22',
    ink: '#2b2520',
    sfx: ['#2b2520', '#fbf7ee'],
  });
}

export function loadSakuga(...tags: SakugaTag[]): Promise<void> {
  return Promise.all(tags.map((tag) => loadScript(FILES[tag]))).then(() => {
    applyTheme();
  });
}

export type { SakugaTag };
