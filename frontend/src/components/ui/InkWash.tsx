import { useId } from 'react';

/**
 * 等图时铺在空格子里的墨晕。active 时墨更浓、带一点朱红，表示「正在画这一格」；
 * 否则是很淡的慢速墨晕，表示「排队中」。
 */
export function InkWash({ active }: { active: boolean }) {
  const filterId = `ink-roughen-${useId().replace(/:/g, '')}`;
  return (
    <div className="ink-wash" data-active={active ? 'true' : 'false'} aria-hidden="true">
      <svg width="0" height="0" className="absolute">
        <filter id={filterId}>
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="38" />
        </filter>
      </svg>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} style={{ filter: `url(#${filterId}) blur(6px)` }} />
      ))}
    </div>
  );
}
