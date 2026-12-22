import { useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { cn } from '../../lib/utils';

/**
 * Inspired by Aceternity UI 3D Card Effect + React Bits TiltedCard + GlareHover.
 * Provides smooth perspective tilt, subtle cursor-tracking paper specular sheen,
 * and layered depth without heavy WebGL overhead.
 */
interface TiltedBookCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glareColor?: string;
}

export function TiltedBookCard({
  children,
  className,
  maxTilt = 8,
  glareColor = 'rgba(255, 252, 245, 0.55)',
}: TiltedBookCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * maxTilt * 2;
    const ry = (px - 0.5) * maxTilt * 2;
    setTransform(`perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(1.018, 1.018, 1.018)`);
    setGlare({ x: px * 100, y: py * 100, opacity: 1 });
  };

  const handleLeave = () => {
    setTransform('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)');
    setGlare((g) => ({ ...g, opacity: 0 }));
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn('relative will-change-transform', className)}
      style={{
        transform,
        transition: glare.opacity ? 'transform 120ms cubic-bezier(0.2, 0, 0, 1)' : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        transformStyle: 'preserve-3d',
      }}
    >
      {children}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: glare.opacity * 0.65,
          background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, ${glareColor} 0%, transparent 62%)`,
          mixBlendMode: 'overlay',
        }}
      />
    </div>
  );
}
