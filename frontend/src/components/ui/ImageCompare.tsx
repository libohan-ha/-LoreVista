import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronsLeftRight } from 'lucide-react';

/**
 * 新旧两张图叠在一起，拖中间的竖线左右对比。左边是旧图，右边是新图。
 * 参考 Motion Primitives 的 Image Comparison。
 */
export function ImageCompare({ before, after, alt }: { before: string; after: string; alt: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(50);
  const [dragging, setDragging] = useState(false);

  const moveTo = (clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setPos(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    moveTo(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) moveTo(e.clientX);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); setPos((p) => Math.max(0, p - 5)); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setPos((p) => Math.min(100, p + 5)); }
  };

  return (
    <div
      ref={boxRef}
      className="relative select-none touch-none cursor-ew-resize overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 新图垫底，决定容器高度 */}
      <img src={after} alt={`${alt}（新）`} className="block w-full object-contain" draggable={false} />
      {/* 旧图盖在上面，只露出左边 pos% */}
      <img
        src={before}
        alt={`${alt}（旧）`}
        className="absolute inset-0 h-full w-full object-contain bg-gray-900"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        draggable={false}
      />
      <span className="pointer-events-none absolute left-3 bottom-3 rounded bg-black/70 px-2 py-0.5 text-[10px] text-white">旧</span>
      <span className="pointer-events-none absolute right-3 bottom-3 rounded bg-violet-600 px-2 py-0.5 text-[10px] text-white">新</span>
      <div
        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
        style={{ left: `${pos}%` }}
      >
        <div
          role="slider"
          tabIndex={0}
          aria-label="拖动对比新旧图"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(pos)}
          onKeyDown={onKeyDown}
          className="focus-ring absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-md"
        >
          <ChevronsLeftRight size={16} />
        </div>
      </div>
    </div>
  );
}
