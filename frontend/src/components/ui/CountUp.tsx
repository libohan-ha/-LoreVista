import { useEffect } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';

/** 数字从旧值滚到新值。参考 Animate UI 的 Counting Number。 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const mv = useMotionValue(0);
  const rounded = useTransform(mv, (v) => Math.round(v).toString());
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [mv, value]);
  return <motion.span className={className}>{rounded}</motion.span>;
}
