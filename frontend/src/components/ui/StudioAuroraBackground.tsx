import { cn } from '../../lib/utils';

/**
 * Inspired by Aceternity UI AuroraBackground & React Bits SoftAurora.
 * Warm parchment-studio ambient light veil: vermilion mist, warm amber sunlight,
 * and subtle halftone studio grid — keeps the "Paper & Ink" identity while eliminating flatness.
 */
interface StudioAuroraBackgroundProps {
  className?: string;
  intensity?: 'subtle' | 'hero';
}

export function StudioAuroraBackground({
  className,
  intensity = 'hero',
}: StudioAuroraBackgroundProps) {
  const isHero = intensity === 'hero';
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none fixed inset-0 -z-10 overflow-hidden', className)}
    >
      {/* Subtle drifting warm washes */}
      <div
        className="aurora-blob-1 absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full blur-[90px]"
        style={{
          background: isHero
            ? 'radial-gradient(circle, rgba(214, 72, 48, 0.16) 0%, rgba(235, 145, 78, 0.08) 48%, transparent 72%)'
            : 'radial-gradient(circle, rgba(214, 72, 48, 0.08) 0%, transparent 70%)',
        }}
      />
      <div
        className="aurora-blob-2 absolute top-[18%] -right-28 h-[460px] w-[460px] rounded-full blur-[95px]"
        style={{
          background: isHero
            ? 'radial-gradient(circle, rgba(217, 152, 74, 0.16) 0%, rgba(186, 118, 72, 0.06) 52%, transparent 72%)'
            : 'radial-gradient(circle, rgba(217, 152, 74, 0.08) 0%, transparent 70%)',
        }}
      />
      <div
        className="aurora-blob-3 absolute -bottom-40 left-[32%] h-[420px] w-[560px] rounded-full blur-[100px]"
        style={{
          background: isHero
            ? 'radial-gradient(circle, rgba(114, 134, 168, 0.10) 0%, rgba(214, 72, 48, 0.06) 55%, transparent 72%)'
            : 'radial-gradient(circle, rgba(114, 134, 168, 0.06) 0%, transparent 70%)',
        }}
      />

      {/* Editorial manga drafting dot grid */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(44, 34, 28, 0.11) 1px, transparent 0)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse 85% 70% at 50% 20%, #000 35%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 85% 70% at 50% 20%, #000 35%, transparent 100%)',
        }}
      />
    </div>
  );
}
