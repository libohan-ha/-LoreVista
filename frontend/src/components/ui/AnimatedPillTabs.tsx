import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * Inspired by Cult UI Direction-Aware Tabs & Motion Primitives AnimatedBackground.
 * Smooth spring-physics shared pill indicator between tabs.
 */
export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface AnimatedPillTabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function AnimatedPillTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  className,
  size = 'sm',
}: AnimatedPillTabsProps<T>) {
  return (
    <div
      className={cn(
        'relative inline-flex items-center rounded-xl p-1 border border-[var(--rule)] bg-[var(--paper-2)]/90 shadow-inner',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-200 select-none',
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'flex-1 px-3.5 py-2 text-sm',
              active
                ? 'text-[var(--accent-ink)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-35 disabled:cursor-not-allowed',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-lg bg-[var(--accent)] shadow-[0_4px_14px_-4px_rgba(196,60,40,0.55)]"
              />
            )}
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
