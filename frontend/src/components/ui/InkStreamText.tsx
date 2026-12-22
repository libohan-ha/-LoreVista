import { useState } from 'react';

type Chunk = { id: number; text: string };

// 只给最近这么多段新字做渗墨动画，更早的合并成普通文字，避免一章几千个 span。
const ANIMATED_TAIL = 24;

/**
 * 流式输出的文字：每次新到的那一小段淡入，已经显示的字不再动。
 */
export function InkStreamText({ text }: { text: string }) {
  const [state, setState] = useState<{ seen: string; base: string; chunks: Chunk[] }>({
    seen: '',
    base: '',
    chunks: [],
  });

  // 根据上一次渲染的结果推导新状态（React 官方的「上一次 props」写法）。
  if (text !== state.seen) {
    let base = state.base;
    let chunks = state.chunks;
    if (text.startsWith(state.seen)) {
      chunks = [...chunks, { id: state.seen.length, text: text.slice(state.seen.length) }];
    } else {
      // 文本被整段替换（换章、重来）：直接显示，不做动画。
      base = text;
      chunks = [];
    }
    if (chunks.length > ANIMATED_TAIL) {
      const settled = chunks.slice(0, chunks.length - ANIMATED_TAIL);
      base += settled.map((c) => c.text).join('');
      chunks = chunks.slice(chunks.length - ANIMATED_TAIL);
    }
    setState({ seen: text, base, chunks });
  }

  return (
    <>
      {state.base}
      {state.chunks.map((c) => (
        <span key={c.id} className="ink-text-in">{c.text}</span>
      ))}
    </>
  );
}
