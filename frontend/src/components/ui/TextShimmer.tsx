import { cn } from '../../lib/utils';

/**
 * Inspired by Motion Primitives TextShimmer.
 * Sweeping luminous sheen across status text while AI generates story or storyboard.
 */
interface TextShimmerProps {
  children: string;
  className?: string;
}

export function TextShimmer({ children, className }: TextShimmerProps) {
  return (
    <span className={cn('text-shimmer inline-block font-medium', className)}>
      {children}
    </span>
  );
}
