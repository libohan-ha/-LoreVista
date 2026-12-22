import { motion } from 'motion/react';
import { cn } from '../../lib/utils';

/**
 * Inspired by React Bits BlurText & Motion Primitives TextEffect.
 * Smooth character/segment blur-in reveal with zero layout shift.
 */
interface BlurTextProps {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
}

export function BlurText({
  text,
  className,
  delay = 0,
  stagger = 0.032,
}: BlurTextProps) {
  const chars = Array.from(text);
  return (
    <span className={cn('inline-flex flex-wrap', className)} aria-label={text}>
      {chars.map((char, idx) => (
        <motion.span
          key={`${char}-${idx}`}
          aria-hidden="true"
          initial={{ opacity: 0, filter: 'blur(8px)', y: 6 }}
          animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
          transition={{
            duration: 0.45,
            delay: delay + idx * stagger,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block"
        >
          {char === ' ' ? ' ' : char}
        </motion.span>
      ))}
    </span>
  );
}
