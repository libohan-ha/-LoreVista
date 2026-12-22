import { useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * Inspired by Animate UI RippleButton + Motion Primitives spring tap feedback.
 */
interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface RippleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  rippleColor?: string;
}

export function RippleButton({
  children,
  className,
  rippleColor = 'rgba(255, 250, 240, 0.38)',
  onClick,
  disabled,
  ...rest
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.4;
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;
    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev, { id, x, y, size }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 560);
    onClick?.(e);
  };

  return (
    <button
      {...rest}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        'relative overflow-hidden select-none active:scale-[0.98] transition-transform duration-150',
        className,
      )}
    >
      <span className="relative z-[1] inline-flex items-center justify-center gap-1.5 w-full">
        {children}
      </span>
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            aria-hidden="true"
            initial={{ scale: 0, opacity: 0.7 }}
            animate={{ scale: 1.5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.54, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'absolute',
              left: r.x,
              top: r.y,
              width: r.size,
              height: r.size,
              borderRadius: '9999px',
              background: rippleColor,
              pointerEvents: 'none',
            }}
          />
        ))}
      </AnimatePresence>
    </button>
  );
}
