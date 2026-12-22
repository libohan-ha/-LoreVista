import { useEffect, useRef, useState } from 'react';
import { Send, Image, Square, MessageSquare, FileText, Save, Copy, Check, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { BorderBeam } from 'border-beam';
import { ThinkingOrb } from 'thinking-orbs';
import { chatStream, importNovel, type Chapter } from '../api';
import ChatBackdrop from './ChatBackdrop';
import { recallTint, type GlassInk } from '../glass';
import { AnimatedPillTabs } from './ui/AnimatedPillTabs';
import { RippleButton } from './ui/RippleButton';
import { TextShimmer } from './ui/TextShimmer';
import { InkStreamText } from './ui/InkStreamText';

type Mode = 'chat' | 'import';
const MAX_IMPORT_CHARS = 50000;

interface Props {
  chapter: Chapter | null;
  coverImage?: string | null;
  onMessageSent?: () => void;
  onChapterRefresh?: (chapterId: number) => void;
  onGoToManga?: () => void;
}

export default function ChatPanel({ chapter, coverImage, onMessageSent, onChapterRefresh, onGoToManga }: Props) {
  const [glassInk, setGlassInk] = useState<GlassInk>('dark');
  const [glassDensity, setGlassDensity] = useState(1);
  const [tintScale, setTintScale] = useState(recallTint);

  // 用户在设置里改了玻璃浓度，跨组件同步过来。
  useEffect(() => {
    const onStorage = () => setTintScale(recallTint());
    window.addEventListener('storage', onStorage);
    window.addEventListener('lorevista:tint', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('lorevista:tint', onStorage);
    };
  }, []);
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState('');
  const [mode, setMode] = useState<Mode>('chat');
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [copiedMessageKey, setCopiedMessageKey] = useState<string | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamingChapterIdRef = useRef<number | null>(null);
  const copyResetRef = useRef<number | null>(null);
  const userScrolledUp = useRef(false);
  const source = chapter?.content_source ?? null;
  const isImportLocked = source === 'import';
  const isChatLocked = source === 'chat' || (!!chapter && !source && chapter.messages.length > 0);

  const autoResize = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  useEffect(() => {
    // Abort any in-progress stream when switching chapters
    if (abortRef.current) {
      const abortedChapterId = streamingChapterIdRef.current;
      abortRef.current.abort();
      abortRef.current = null;
      if (abortedChapterId !== null) {
        window.setTimeout(() => onChapterRefresh?.(abortedChapterId), 500);
      }
    }
    streamingChapterIdRef.current = null;
    if (chapter) {
      setMessages(chapter.messages.map((m) => ({ role: m.role, content: m.content })));
      setImportText(chapter.content_source === 'import' ? chapter.novel_content || '' : '');
      setMode(chapter.content_source === 'import' ? 'import' : 'chat');
    } else {
      setMessages([]);
      setImportText('');
      setMode('chat');
    }
    setImportError('');
    setStreamContent('');
    setStreaming(false);
  }, [chapter?.id]);

  // Auto-scroll only if user hasn't scrolled up.
  // Use instant scroll during streaming to avoid animation fighting with user scroll.
  useEffect(() => {
    if (!userScrolledUp.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: streaming ? 'instant' : 'smooth' });
    }
  }, [messages, streamContent]);

  // Reset scroll lock when user sends a new message
  useEffect(() => {
    userScrolledUp.current = false;
  }, [messages.length]);

  // Detect manual scroll
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const handleScroll = () => {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      userScrolledUp.current = !atBottom;
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => () => {
    if (copyResetRef.current !== null) window.clearTimeout(copyResetRef.current);
  }, []);

  const handleCopyMessage = async (content: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = content;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('Copy failed');
      }
      setCopiedMessageKey(key);
      if (copyResetRef.current !== null) window.clearTimeout(copyResetRef.current);
      copyResetRef.current = window.setTimeout(() => setCopiedMessageKey(null), 1600);
    } catch {
      setCopiedMessageKey(null);
    }
  };

  const handleSend = () => {
    if (!input.trim() || !chapter || streaming || isImportLocked) return;
    const userMsg = { role: 'user', content: input.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    setStreaming(true);
    setStreamContent('');

    let accumulated = '';
    streamingChapterIdRef.current = chapter.id;
    abortRef.current = chatStream(
      chapter.id,
      userMsg.content,
      (token) => {
        accumulated += token;
        setStreamContent(accumulated);
      },
      (fullContent) => {
        abortRef.current = null;
        streamingChapterIdRef.current = null;
        setMessages((prev) => [...prev, { role: 'assistant', content: fullContent }]);
        setStreamContent('');
        setStreaming(false);
        onMessageSent?.();
      },
      (err) => {
        abortRef.current = null;
        streamingChapterIdRef.current = null;
        setMessages((prev) => [...prev, { role: 'assistant', content: `错误: ${err}` }]);
        setStreamContent('');
        setStreaming(false);
      },
    );
  };

  const handleAbort = () => {
    const abortedChapterId = streamingChapterIdRef.current;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    streamingChapterIdRef.current = null;
    if (streamContent) {
      setMessages((prev) => [...prev, { role: 'assistant', content: streamContent + '\n\n[已中止]' }]);
    }
    setStreamContent('');
    setStreaming(false);
    window.setTimeout(() => {
      if (abortedChapterId !== null) {
        onChapterRefresh?.(abortedChapterId);
      } else {
        onMessageSent?.();
      }
    }, 500);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleImportSave = async () => {
    if (!chapter || importing || isChatLocked) return;
    const text = importText.trim();
    if (!text) {
      setImportError('请输入小说内容');
      return;
    }
    if (text.length > MAX_IMPORT_CHARS) {
      setImportError(`内容过长，请控制在 ${MAX_IMPORT_CHARS} 字以内（当前 ${text.length} 字）`);
      return;
    }
    setImporting(true);
    setImportError('');
    try {
      const updated = await importNovel(chapter.id, text);
      setMessages(updated.messages.map((m) => ({ role: m.role, content: m.content })));
      setImportText(updated.novel_content || text);
      onChapterRefresh?.(chapter.id);
    } catch (err: any) {
      setImportError(err.message || '保存失败');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="relative flex flex-col h-full bg-gray-950 overflow-hidden"
      data-glass={glassInk === 'light' ? 'light' : undefined}
      style={{ '--lg-tint-a': (0.08 + 0.16 * glassDensity) * tintScale } as React.CSSProperties}
    >
      <ChatBackdrop
        coverImage={coverImage}
        hideTrigger
        onInkChange={(ink, density) => {
          setGlassInk(ink);
          setGlassDensity(density);
        }}
      />
      {/* Header with mode tabs */}
      <div className="relative z-10 px-5 py-2.5 border-b border-[color-mix(in_oklch,var(--ink)_12%,transparent)] flex items-center justify-between gap-3 studio-bar">
        <div className="flex items-center gap-2 shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          <h2 className="text-sm font-semibold text-[var(--ink)] tracking-wide">
            第 {chapter?.chapter_number ?? '–'} 话
          </h2>
          <span className="hidden sm:inline text-[11px] text-[var(--muted)]">· 剧情工作台</span>
        </div>
        <AnimatedPillTabs
          layoutId="chat-mode-tabs"
          value={mode}
          onChange={setMode}
          items={[
            {
              id: 'chat',
              label: 'AI 对话',
              icon: <MessageSquare size={12} />,
              disabled: streaming || isImportLocked,
            },
            {
              id: 'import',
              label: '粘贴小说',
              icon: <FileText size={12} />,
              disabled: streaming || isChatLocked,
            },
          ]}
        />
      </div>

      {mode === 'import' ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-5 pt-4 pb-2 text-xs text-gray-500 leading-relaxed shrink-0">
            {isImportLocked
              ? '本话已导入小说，不能再使用 AI 对话。右侧「漫画」面板可继续生成分镜与漫画图片。'
              : isChatLocked
                ? '本话已使用 AI 对话创作，不能再粘贴小说。请新建下一话后导入已有小说。'
                : '将你已有的小说内容粘贴到下方，保存后本话将锁定为「粘贴小说」模式。'}
          </div>
          <div className="flex-1 px-5 pb-3 min-h-0">
            <textarea
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                if (importError) setImportError('');
              }}
              disabled={isImportLocked || isChatLocked}
              placeholder={`粘贴小说全文…（最长 ${MAX_IMPORT_CHARS} 字）`}
              className="w-full h-full bg-gray-900 border border-gray-800 rounded-lg p-3 text-sm text-gray-200
                         placeholder-gray-600 resize-none outline-none focus:border-violet-600 transition-colors disabled:opacity-70
                         font-mono leading-relaxed"
            />
          </div>
          <div className="px-5 pb-4 shrink-0 flex items-center justify-between gap-3">
            <div className="text-xs text-gray-500">
              {importText.length.toLocaleString()} / {MAX_IMPORT_CHARS.toLocaleString()} 字
              {importError && <span className="ml-3 text-red-400">{importError}</span>}
            </div>
            <button
              onClick={handleImportSave}
              disabled={!chapter || importing || isImportLocked || isChatLocked || !importText.trim()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg
                         bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)]
                         disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Save size={13} />
              {isImportLocked ? '已导入' : importing ? '保存中…' : '保存小说'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Messages */}
          <div ref={scrollContainerRef} className="relative z-[1] flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {messages.length === 0 && !streaming && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center justify-center h-full text-center px-6"
              >
                <div className="studio-card rounded-3xl px-7 py-6 max-w-sm flex flex-col items-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-950/90 border border-violet-600/20">
                    <ThinkingOrb state="breathing" size={32} theme="light" color="#c83e2b" />
                  </div>
                  <p className="text-sm font-serif-sc font-semibold text-gray-100">开始这一话的剧情共创</p>
                  <p className="mt-1.5 text-xs text-gray-500 leading-relaxed">
                    描述场景、人物或冲突，AI 会为你写出生动的小说段落，随后右侧可一键转为漫画分镜。
                  </p>
                </div>
              </motion.div>
            )}
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`group/msg flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex max-w-[84%] flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className={`mb-1 flex items-center gap-1.5 px-1 text-[10px] font-medium text-gray-500 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    {msg.role === 'assistant' && <Sparkles size={10} className="text-violet-500" />}
                    <span>{msg.role === 'user' ? '作者' : 'LoreVista 执笔'}</span>
                  </div>
                  <div
                    className={`relative max-w-full px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'rounded-2xl rounded-br-sm bg-[var(--ink)] text-[var(--paper)] shadow-sm'
                        : 'lg-surface rounded-xl rounded-bl-sm font-serif-sc text-[15px] leading-[1.9] border border-[color-mix(in_oklch,var(--ink)_12%,transparent)] border-l-2 border-l-[var(--accent)]/60'
                    }`}
                  >
                    {msg.content}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage(msg.content, `message-${i}`)}
                    className="mt-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-gray-500 opacity-65 group-hover/msg:opacity-100 hover:bg-gray-800/80 hover:text-gray-100 transition-all"
                    title="复制这条消息"
                  >
                    {copiedMessageKey === `message-${i}` ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    {copiedMessageKey === `message-${i}` ? '已复制' : '复制'}
                  </button>
                </div>
              </motion.div>
            ))}
            {streaming && !streamContent && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex justify-start"
              >
                <div className="lg-surface relative flex items-center gap-3 px-4 py-3 rounded-2xl rounded-bl-sm border border-violet-500/25 shadow-sm">
                  <ThinkingOrb state="composing" size={32} theme="light" color="#c83e2b" />
                  <div className="flex flex-col">
                    <TextShimmer className="text-sm">AI 构思剧情中…</TextShimmer>
                    <span className="text-[11px] text-gray-500">正在组织场景描写与对白</span>
                  </div>
                </div>
              </motion.div>
            )}
            {streaming && streamContent && (
              <div className="flex justify-start">
                <div className="flex max-w-[84%] flex-col items-start">
                  <div className="mb-1 flex items-center gap-1.5 px-1 text-[10px] font-medium text-violet-500">
                    <ThinkingOrb state="weaving" size={20} theme="light" color="#c83e2b" />
                    <TextShimmer>正在执笔…</TextShimmer>
                  </div>
                  <div className="lg-surface relative max-w-full px-4 py-3 rounded-2xl rounded-bl-sm font-serif-sc text-[15px] leading-[1.85] whitespace-pre-wrap border border-violet-500/25 shadow-sm">
                    <InkStreamText text={streamContent} />
                    <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-violet-500 animate-pulse rounded-sm" />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage(streamContent, 'streaming-message')}
                    className="mt-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-gray-500 hover:bg-gray-800 hover:text-gray-100"
                    title="复制当前内容"
                  >
                    {copiedMessageKey === 'streaming-message' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    {copiedMessageKey === 'streaming-message' ? '已复制' : '复制'}
                  </button>
                </div>
              </div>
            )}
            {/* Mobile: Go to manga button */}
            {onGoToManga && messages.length > 0 && !streaming && (
              <div className="flex justify-center py-3">
                <RippleButton
                  onClick={onGoToManga}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl
                         bg-[var(--paper)] hover:bg-[var(--paper-2)] text-[var(--ink)] border border-[color-mix(in_oklch,var(--ink)_18%,transparent)]
                         transition-colors"
                >
                  <Image size={14} className="text-[var(--accent)]" />
                  查看漫画 / 生成分镜
                </RippleButton>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="relative z-10 px-4 py-3 border-t border-[color-mix(in_oklch,var(--ink)_12%,transparent)] studio-bar">
            <BorderBeam
              size="md"
              colorVariant="sunset"
              theme="light"
              active={inputFocused || streaming}
              duration={streaming ? 2.6 : 4.8}
              borderRadius={16}
              strength={streaming ? 0.65 : 0.4}
              glowSize={0.65}
            >
              <div className="studio-card relative flex items-end gap-2 rounded-2xl px-3.5 py-2.5 transition-all">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setInput(e.target.value);
                    autoResize(e.target);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="描述你的小说想法…（Enter 发送）"
                  title="Enter 发送，Shift+Enter 换行"
                  disabled={isImportLocked}
                  rows={1}
                  className="flex-1 min-w-0 bg-transparent text-sm text-[var(--ink)] placeholder-[var(--muted)] resize-none outline-none disabled:opacity-50 py-1"
                  style={{ maxHeight: '160px', overflow: 'auto' }}
                />
                {streaming ? (
                  <RippleButton
                    onClick={handleAbort}
                    className="p-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-[oklch(97%_0.02_85)] transition-colors shrink-0"
                    title="停止生成"
                  >
                    <Square size={15} />
                  </RippleButton>
                ) : (
                  <RippleButton
                    onClick={handleSend}
                    disabled={!input.trim() || isImportLocked}
                    className="p-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-deep)] text-[var(--accent-ink)] disabled:opacity-30
                           disabled:cursor-not-allowed transition-colors shrink-0"
                    title="发送"
                  >
                    <Send size={15} />
                  </RippleButton>
                )}
              </div>
            </BorderBeam>
          </div>
        </>
      )}
    </div>
  );
}
