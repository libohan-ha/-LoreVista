import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { loadSakuga, type SakugaTag } from '../sakuga';

function useSakuga(tag: SakugaTag) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadSakuga(tag).then(
      () => alive && setReady(true),
      () => alive && setReady(false),
    );
    return () => {
      alive = false;
    };
  }, [tag]);
  return ready;
}

type ButtonProps = {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'secondary';
  disabled?: boolean;
  done?: boolean;
  className?: string;
  title?: string;
};

export function SakugaButton({
  children,
  onClick,
  variant,
  disabled,
  done,
  className,
  title,
}: ButtonProps) {
  const ready = useSakuga('sakuga-button');
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current as any;
    if (el) el.disabled = !!disabled;
  }, [ready, disabled]);

  useEffect(() => {
    const el = ref.current as any;
    if (el && done) el.done?.(0);
  }, [ready, done]);

  if (!ready) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={className}
        title={title}
      >
        {children}
      </button>
    );
  }

  return (
    <sakuga-button
      ref={ref}
      variant={variant}
      class={className}
      title={title}
      onClick={onClick}
    >
      {children}
    </sakuga-button>
  );
}

type ProgressProps = {
  value: number;
  label?: string;
  className?: string;
};

export function SakugaProgress({ value, label, className }: ProgressProps) {
  const ready = useSakuga('sakuga-progress');
  const ref = useRef<HTMLElement>(null);
  const clamped = Math.min(1, Math.max(0, value));

  useEffect(() => {
    const el = ref.current as any;
    if (el) el.set(clamped);
  }, [ready, clamped]);

  if (!ready) {
    return (
      <div className={className}>
        <div className="h-3 w-full bg-gray-800">
          <div className="h-full bg-violet-600" style={{ width: `${clamped * 100}%` }} />
        </div>
      </div>
    );
  }

  return <sakuga-progress ref={ref} label={label} class={className} />;
}

type ToastProps = {
  message: string | null;
  kind?: 'ok' | 'error';
  onDismiss?: () => void;
  duration?: number;
};

export function SakugaToast({ message, kind = 'ok', onDismiss, duration = 2.6 }: ToastProps) {
  const ready = useSakuga('sakuga-toast');
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current as any;
    if (!el) return;
    if (!message) {
      el.hide?.();
      return;
    }
    el.show(message);
    // 组件的图标固定是对勾，报错时换成警示符。
    const icon = el.shadowRoot?.querySelector('.ic');
    if (icon) {
      icon.innerHTML =
        kind === 'error'
          ? '<svg viewBox="0 0 20 20"><path d="M10 4.5v7.5"/><path d="M10 15.5v.2"/></svg>'
          : '<svg viewBox="0 0 20 20"><path d="M3.5 10.5l4.5 4.5 8.5-10"/></svg>';
      icon.style.background = kind === 'error' ? 'var(--accent-deep)' : 'var(--accent)';
    }
  }, [ready, message, kind]);

  // 组件自己到时间会收起，但不发事件，这里轮询 open 状态同步给 React。
  useEffect(() => {
    const el = ref.current as any;
    if (!el || !message) return;
    const timer = setInterval(() => {
      if (!el.open) {
        clearInterval(timer);
        onDismiss?.();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [ready, message, onDismiss]);

  if (!ready) {
    return message ? (
      <div className="fixed bottom-6 left-6 z-50 border border-gray-100 bg-gray-950 px-4 py-2.5 text-sm font-semibold">
        {message}
      </div>
    ) : null;
  }

  return (
    <sakuga-toast
      ref={ref}
      duration={duration}
      style={{ position: 'fixed', left: '24px', bottom: '24px', zIndex: 60 }}
    />
  );
}

type InputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label: string;
  className?: string;
};

export function SakugaInput({ value, onChange, placeholder, label, className }: InputProps) {
  const ready = useSakuga('sakuga-input');
  const ref = useRef<HTMLElement>(null);

  // sakuga-input 是原生 input，受控值要在元素上设，React 的 value 属性它不认。
  useEffect(() => {
    const el = ref.current as any;
    if (el && el.value !== value) el.value = value;
  }, [ready, value]);

  useEffect(() => {
    const el = ref.current as any;
    if (!el) return;
    const handler = () => onChange(el.value);
    el.addEventListener('input', handler);
    return () => el.removeEventListener('input', handler);
  }, [ready, onChange]);

  if (!ready) {
    return (
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={className}
      />
    );
  }

  return (
    <sakuga-input
      ref={ref}
      label={label}
      placeholder={placeholder}
      class={className}
    />
  );
}

type TabsProps = {
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
};

export function SakugaTabs({ items, value, onChange, label, className }: TabsProps) {
  const ready = useSakuga('sakuga-tabs');
  const ref = useRef<HTMLElement>(null);
  const index = Math.max(0, items.findIndex((item) => item.value === value));

  useEffect(() => {
    const el = ref.current as any;
    if (el && el.selected !== index) el.selected = index;
  }, [ready, index]);

  useEffect(() => {
    const el = ref.current as any;
    if (!el) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.value) onChange(detail.value);
    };
    el.addEventListener('change', handler);
    return () => el.removeEventListener('change', handler);
  }, [ready, onChange]);

  if (!ready) {
    return (
      <div className={className} role="tablist" aria-label={label}>
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={item.value === value}
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <sakuga-tabs ref={ref} label={label} class={className}>
      {items.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </sakuga-tabs>
  );
}
