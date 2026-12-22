import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, BookOpenText, Trash2, Home, MessageSquare, Image, PanelLeftClose, PanelLeftOpen, KeyRound, ExternalLink, X, Eye, EyeOff, Settings } from 'lucide-react';
import ChatPanel from './components/ChatPanel';
import MangaPanel from './components/MangaPanel';
import HomePage from './components/HomePage';
import { SakugaInput } from './components/Sakuga';
import { motion, AnimatePresence } from 'motion/react';
import { ClickSpark } from './components/ui/ClickSpark';
import { AnimatedPillTabs } from './components/ui/AnimatedPillTabs';
import { RippleButton } from './components/ui/RippleButton';
import {
  listChapters,
  listStories,
  createNextChapter,
  deleteChapter,
  getChapter,
  type Story,
  type Chapter,
  getApiKeySettings,
  getOpenAIProfiles,
  getActiveOpenAIProfileId,
  saveApiKeySettings,
  saveOpenAIProfiles,
  clearApiKeySettings,
  DEEPSEEK_USAGE_URL,
  type LLMProvider,
  type OpenAIProfile,
  listLlmModels,
  type ImageProfile,
  getImageProfiles,
  getActiveImageProfileId,
  saveImageProfiles,
} from './api';

type View = 'home' | 'editor';
type MobileTab = 'chat' | 'manga';
type SettingsTab = 'llm' | 'image';

const LS_STORY_ID = 'lorevista.currentStoryId';
const LS_CHAPTER_ID = 'lorevista.currentChapterId';
const LS_CHAPTER_IDX = 'lorevista.currentChapterIdx';
const MOBILE_BREAKPOINT = 1024;

function chapterHash(chapterNumber: number) {
  return `chapter-${chapterNumber}`;
}

function parseChapterNumberHash(): number | null {
  const raw = window.location.hash.replace(/^#/, '');
  const match = raw.match(/^chapter-(\d+)$/);
  return match ? Number(match[1]) : null;
}

function replaceHash(hash: string) {
  const next = `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ''}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState(null, '', next);
  }
}

function useIsMobile() {
  const read = () =>
    window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`).matches;
  const [isMobile, setIsMobile] = useState(read);

  useEffect(() => {
    const widthMq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);
    const touchMq = window.matchMedia('(pointer: coarse)');
    const anyTouchMq = window.matchMedia('(any-pointer: coarse)');
    let frame = 0;
    const sync = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setIsMobile(read()));
    };
    widthMq.addEventListener('change', sync);
    touchMq.addEventListener('change', sync);
    anyTouchMq.addEventListener('change', sync);
    window.addEventListener('orientationchange', sync);
    window.addEventListener('resize', sync);
    return () => {
      window.cancelAnimationFrame(frame);
      widthMq.removeEventListener('change', sync);
      touchMq.removeEventListener('change', sync);
      anyTouchMq.removeEventListener('change', sync);
      window.removeEventListener('orientationchange', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  return isMobile;
}

function SecretInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className: string;
}) {
  const [visible, setVisible] = useState(false);
  const displayValue = visible ? value : '*'.repeat(value.length);
  const reveal = () => setVisible(true);
  return (
    <div className="relative">
      <input
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        data-lpignore="true"
        data-1p-ignore="true"
        name={`lorevista-secret-${placeholder}`}
        value={displayValue}
        onFocus={reveal}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${className} pr-10 font-mono`}
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:text-gray-200"
        title={visible ? '隐藏 API Key' : '显示 API Key'}
        aria-label={visible ? '隐藏 API Key' : '显示 API Key'}
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

function ApiKeySettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('llm');
  const [deepseekApiKey, setDeepseekApiKey] = useState('');
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [customApiKey, setCustomApiKey] = useState('');
  const [imageProfiles, setImageProfiles] = useState<ImageProfile[]>([]);
  const [activeImageProfileId, setActiveImageProfileId] = useState('');
  const [llmProvider, setLlmProvider] = useState<LLMProvider>('deepseek');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState('');
  const [openaiProfiles, setOpenaiProfiles] = useState<OpenAIProfile[]>([]);
  const [activeOpenaiProfileId, setActiveOpenaiProfileId] = useState('');
  const [modelList, setModelList] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelError, setModelError] = useState('');
  const modelRequestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setSettingsTab('llm');
    modelRequestRef.current?.abort();
    setFetchingModels(false);
    const settings = getApiKeySettings();
    setDeepseekApiKey(settings.deepseekApiKey);
    setCustomBaseUrl(settings.customBaseUrl);
    setCustomApiKey(settings.customApiKey);
    setImageProfiles(getImageProfiles());
    setActiveImageProfileId(getActiveImageProfileId());
    setLlmProvider(settings.llmProvider);
    setOpenaiBaseUrl(settings.openaiBaseUrl);
    setOpenaiApiKey(settings.openaiApiKey);
    setOpenaiModel(settings.openaiModel);
    const profiles = getOpenAIProfiles();
    const savedActiveId = getActiveOpenAIProfileId();
    const activeProfile = profiles.find((profile) => profile.id === savedActiveId)
      || profiles.find((profile) => profile.baseUrl === settings.openaiBaseUrl && profile.apiKey === settings.openaiApiKey);
    setOpenaiProfiles(profiles);
    setActiveOpenaiProfileId(activeProfile?.id || '');
    if (activeProfile) {
      setOpenaiBaseUrl(activeProfile.baseUrl);
      setOpenaiApiKey(activeProfile.apiKey);
      setOpenaiModel(activeProfile.model);
    }
    setModelList([]);
    setModelError('');
  }, [open]);

  const loadModels = useCallback(async (signal: AbortSignal) => {
    setFetchingModels(true);
    setModelError('');
    try {
      const result = await listLlmModels(
        {
          llmProvider,
          openaiBaseUrl,
          openaiApiKey,
          openaiModel,
        },
        signal,
      );
      if (signal.aborted) return;
      setModelList(result.models);
      const nextModel = result.models.includes(openaiModel) ? openaiModel : (result.models[0] || '');
      setOpenaiModel(nextModel);
    } catch (err: unknown) {
      if (signal.aborted) return;
      setModelError(err instanceof Error ? err.message : '拉取模型列表失败');
      setModelList([]);
    } finally {
      if (!signal.aborted) setFetchingModels(false);
    }
  }, [llmProvider, openaiBaseUrl, openaiApiKey, openaiModel]);

  const handleFetchModels = useCallback(() => {
    modelRequestRef.current?.abort();
    const controller = new AbortController();
    modelRequestRef.current = controller;
    void loadModels(controller.signal);
  }, [loadModels]);

  const selectOpenAIProfile = (profileId: string) => {
    setActiveOpenaiProfileId(profileId);
    const profile = openaiProfiles.find((item) => item.id === profileId);
    setOpenaiBaseUrl(profile?.baseUrl || '');
    setOpenaiApiKey(profile?.apiKey || '');
    setOpenaiModel(profile?.model || '');
    setModelList([]);
    setModelError('');
  };

  const selectImageProfile = (profileId: string) => {
    setActiveImageProfileId(profileId);
    const profile = imageProfiles.find((item) => item.id === profileId);
    setCustomBaseUrl(profile?.baseUrl || '');
    setCustomApiKey(profile?.apiKey || '');
  };

  if (!open) return null;

  const handleSave = () => {
    let nextProfiles = openaiProfiles;
    let activeProfileId = activeOpenaiProfileId;
    if (llmProvider === 'openai_compat' && openaiBaseUrl.trim() && openaiApiKey.trim()) {
      activeProfileId = activeProfileId || `openai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const profile: OpenAIProfile = {
        id: activeProfileId,
        baseUrl: openaiBaseUrl.trim(),
        apiKey: openaiApiKey.trim(),
        model: openaiModel.trim(),
      };
      nextProfiles = [profile, ...openaiProfiles.filter((item) => item.id !== activeProfileId)];
      saveOpenAIProfiles(nextProfiles, activeProfileId);
    }
    if (customBaseUrl.trim() && customApiKey.trim()) {
      const imgProfileId = activeImageProfileId || `image-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const imgProfile: ImageProfile = { id: imgProfileId, baseUrl: customBaseUrl.trim(), apiKey: customApiKey.trim() };
      const nextImageProfiles = [imgProfile, ...imageProfiles.filter((item) => item.id !== imgProfileId)];
      saveImageProfiles(nextImageProfiles, imgProfileId);
    }
    saveApiKeySettings({ deepseekApiKey, imageProvider: 'custom', customBaseUrl, customApiKey, llmProvider, openaiBaseUrl, openaiApiKey, openaiModel });
    onClose();
  };

  const handleClear = () => {
    if (!window.confirm('确定要清除已保存的 API Key 吗？')) return;
    clearApiKeySettings();
    setDeepseekApiKey('');
    setCustomBaseUrl('');
    setCustomApiKey('');
    setImageProfiles([]);
    setActiveImageProfileId('');
    setLlmProvider('deepseek');
    setOpenaiBaseUrl('');
    setOpenaiApiKey('');
    setOpenaiModel('');
    setOpenaiProfiles([]);
    setActiveOpenaiProfileId('');
    setModelList([]);
    modelRequestRef.current?.abort();
  };

  const handleDeleteOpenAIProfile = () => {
    if (!activeOpenaiProfileId) return;
    const nextProfiles = openaiProfiles.filter((profile) => profile.id !== activeOpenaiProfileId);
    const nextActive = nextProfiles[0];
    saveOpenAIProfiles(nextProfiles, nextActive?.id || '');
    saveApiKeySettings({
      deepseekApiKey,
      imageProvider: 'custom',
      customBaseUrl,
      customApiKey,
      llmProvider,
      openaiBaseUrl: nextActive?.baseUrl || '',
      openaiApiKey: nextActive?.apiKey || '',
      openaiModel: nextActive?.model || '',
    });
    setOpenaiProfiles(nextProfiles);
    selectOpenAIProfile(nextActive?.id || '');
  };

  const handleDeleteImageProfile = () => {
    if (!activeImageProfileId) return;
    const nextProfiles = imageProfiles.filter((profile) => profile.id !== activeImageProfileId);
    const nextActive = nextProfiles[0];
    saveImageProfiles(nextProfiles, nextActive?.id || '');
    saveApiKeySettings({
      deepseekApiKey,
      imageProvider: 'custom',
      customBaseUrl: nextActive?.baseUrl || '',
      customApiKey: nextActive?.apiKey || '',
      llmProvider,
      openaiBaseUrl,
      openaiApiKey,
      openaiModel,
    });
    setImageProfiles(nextProfiles);
    selectImageProfile(nextActive?.id || '');
  };

  const hasAny = !!(deepseekApiKey || customApiKey || (llmProvider === 'openai_compat' ? openaiApiKey : ''));

  const openaiFields = llmProvider === 'openai_compat';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg rounded-2xl studio-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-950 text-violet-500">
              <KeyRound size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-gray-50">API Key 设置</h2>
              <p className="text-[11px] text-gray-500">仅保存在当前浏览器本地</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-xl p-1.5 text-gray-500 hover:bg-gray-800 hover:text-gray-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <AnimatedPillTabs
            layoutId="apikey-settings-tabs"
            size="md"
            className="w-full"
            value={settingsTab}
            onChange={setSettingsTab}
            items={[
              { id: 'llm', label: '对话模型', icon: <MessageSquare size={14} /> },
              { id: 'image', label: '图片生成服务', icon: <Image size={14} /> },
            ]}
          />

          {settingsTab === 'llm' && (
          <>
          {llmProvider === 'deepseek' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-medium text-gray-300">DeepSeek API Key</label>
              <a
                href={DEEPSEEK_USAGE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-violet-300 hover:text-violet-200"
              >
                充值 / 用量
                <ExternalLink size={12} />
              </a>
            </div>
            <SecretInput
              value={deepseekApiKey}
              onChange={setDeepseekApiKey}
              placeholder="sk-..."
              className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-sm text-gray-100 outline-none focus:border-violet-500"
            />
            <p className="text-xs text-gray-500">用于 AI 对话、生成小说正文和生成分镜。</p>
          </div>
          )}

          {/* LLM Provider Selection */}
          <div className="space-y-3">
            <label className="text-xs font-medium text-gray-300">对话/分镜模型服务</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  modelRequestRef.current?.abort();
                  setFetchingModels(false);
                  setLlmProvider('deepseek');
                }}
                className={`min-w-0 rounded-lg border p-3 text-left transition-colors ${llmProvider === 'deepseek' ? 'border-violet-500 bg-violet-500/10' : 'border-gray-800 bg-gray-900 hover:border-gray-700'}`}
              >
                <div className="text-sm font-medium text-gray-100">DeepSeek 官方</div>
                <div className="mt-1 text-xs font-semibold text-violet-300">使用 DeepSeek API</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  modelRequestRef.current?.abort();
                  setFetchingModels(false);
                  setLlmProvider('openai_compat');
                }}
                className={`min-w-0 rounded-lg border p-3 text-left transition-colors ${llmProvider === 'openai_compat' ? 'border-sky-500 bg-sky-500/10' : 'border-gray-800 bg-gray-900 hover:border-gray-700'}`}
              >
                <div className="text-sm font-medium text-gray-100">OpenAI 兼容中转</div>
                <div className="mt-1 text-xs font-semibold text-sky-300">自定义 Base URL + Model</div>
              </button>
            </div>

            {openaiFields && (
              <div className="space-y-3 rounded-lg border border-gray-800 bg-gray-900/60 p-3">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-300">已保存的中转配置</label>
                  <div className="flex items-center gap-2">
                    <select
                      value={activeOpenaiProfileId}
                      onChange={(e) => selectOpenAIProfile(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-sky-500"
                    >
                      <option value="">新建中转配置</option>
                      {openaiProfiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>{profile.baseUrl}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleDeleteOpenAIProfile}
                      disabled={!activeOpenaiProfileId}
                      className="shrink-0 rounded-lg border border-gray-700 p-2 text-gray-400 hover:border-rose-700 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                      title="删除当前中转配置"
                      aria-label="删除当前中转配置"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500">点击底部“保存”会记录当前 URL、Key 和模型，下次可直接切换。</p>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-300">Base URL</label>
                  <SakugaInput
                    label="Base URL"
                    value={openaiBaseUrl}
                    onChange={(value) => {
                      setOpenaiBaseUrl(value);
                      setModelList([]);
                      setModelError('');
                    }}
                    placeholder="https://api.openai.com 或中转地址"
                    className="w-full"
                  />
                  <p className="text-[11px] text-gray-500">填写支持 OpenAI chat/completions 接口的中转地址，会自动补全 /v1。</p>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-300">API Key</label>
                  <SecretInput
                    value={openaiApiKey}
                    onChange={(value) => {
                      setOpenaiApiKey(value);
                      setModelList([]);
                      setModelError('');
                    }}
                    placeholder="sk-..."
                    className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-sky-500"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-gray-300">Model</label>
                    {modelList.length > 0 && (
                      <span className="text-[11px] text-gray-500">共 {modelList.length} 个模型</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={modelList.includes(openaiModel) ? openaiModel : ''}
                      onChange={(e) => setOpenaiModel(e.target.value)}
                      disabled={fetchingModels || modelList.length === 0}
                      className="min-w-0 flex-1 appearance-none rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-sky-500 disabled:opacity-50"
                    >
                      {modelList.length === 0 && !fetchingModels ? (
                        <option value="">请先填写 Base URL 和 API Key，再点击拉取</option>
                      ) : (
                        modelList.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={handleFetchModels}
                      disabled={fetchingModels || !openaiBaseUrl.trim() || !openaiApiKey.trim()}
                      className="shrink-0 rounded-lg border border-sky-700 px-3 py-2 text-xs font-medium text-sky-300 hover:border-sky-500 hover:text-sky-200 disabled:cursor-not-allowed disabled:border-gray-800 disabled:text-gray-600"
                    >
                      {fetchingModels ? '拉取中...' : '拉取'}
                    </button>
                  </div>
                  {modelError && <p className="text-[11px] text-red-400">{modelError}</p>}
                  <p className="text-[11px] text-gray-500">填写 Base URL 和 API Key 后，点击右侧按钮从 /models 端点拉取模型。</p>
                </div>
              </div>
            )}
          </div>
          </>
          )}

          {settingsTab === 'image' && (
          <div className="space-y-3">
            <label className="text-xs font-medium text-gray-300">图片生成服务</label>
            <div className="rounded-lg border border-indigo-500/40 bg-indigo-500/5 p-3 text-sm font-medium text-gray-100">自定义中转站</div>
            <div className="space-y-3 rounded-lg border border-gray-800 bg-gray-900/60 p-3">
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-300">已保存的中转配置</label>
                <div className="flex items-center gap-2">
                  <select value={activeImageProfileId} onChange={(e) => selectImageProfile(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-sm text-gray-100 outline-none focus:border-indigo-500">
                    <option value="">新建中转配置</option>
                    {imageProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.baseUrl}</option>)}
                  </select>
                  <button type="button" onClick={handleDeleteImageProfile} disabled={!activeImageProfileId} className="shrink-0 rounded-lg border border-gray-700 p-2 text-gray-400 hover:border-rose-700 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40" title="删除当前中转配置" aria-label="删除当前中转配置"><Trash2 size={15} /></button>
                </div>
                <p className="text-[11px] text-gray-500">点击底部“保存”会记录当前 Base URL 和 Key，下次可直接切换。</p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3"><label className="text-xs font-medium text-gray-300">中转站 Base URL</label><span className="text-xs text-indigo-300">OpenAI 兼容</span></div>
                <input type="url" value={customBaseUrl} onChange={(e) => setCustomBaseUrl(e.target.value)} placeholder="https://your-gateway.com/v1" className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-sm text-gray-100 outline-none focus:border-indigo-500" />
                <label className="text-xs font-medium text-gray-300">API Key</label>
                <SecretInput value={customApiKey} onChange={setCustomApiKey} placeholder="填入中转站 API Key" className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-sm text-gray-100 outline-none focus:border-indigo-500" />
                <p className="text-xs leading-relaxed text-gray-500">使用 gpt-image-2，支持单张和多张垫图。Base URL 可填写 https://example.com 或 https://example.com/v1。</p>
              </div>
            </div>
          </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-800 px-5 py-4">
          <button
            onClick={handleClear}
            disabled={!hasAny}
            className="rounded-lg px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:cursor-not-allowed disabled:text-gray-600 disabled:hover:bg-transparent"
          >
            清除已保存
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-xl px-4 py-2 text-sm text-gray-400 hover:bg-gray-800 hover:text-gray-100 transition-colors">
              取消
            </button>
            <RippleButton onClick={handleSave} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-[oklch(97%_0.02_85)] shadow-[0_6px_16px_-6px_rgba(196,60,40,0.55)] hover:bg-violet-700 transition-colors">
              保存
            </RippleButton>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

function App() {
  const isMobile = useIsMobile();
  const [view, setView] = useState<View>('home');
  const [story, setStory] = useState<Story | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [currentIdx, _setCurrentIdx] = useState(0);
  const [mobileTab, setMobileTab] = useState<MobileTab>('chat');
  const [chapterNavOpen, setChapterNavOpen] = useState(true);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const persistSelectedChapter = (chapter: Chapter | null | undefined) => {
    if (!chapter) return;
    replaceHash(chapterHash(chapter.chapter_number));
    localStorage.setItem(LS_CHAPTER_ID, String(chapter.id));
    localStorage.removeItem(LS_CHAPTER_IDX);
  };

  const setCurrentIdx = (idx: number | ((prev: number) => number), sourceChapters = chapters) => {
    _setCurrentIdx((prev) => {
      if (sourceChapters.length === 0) return 0;
      const rawNext = typeof idx === 'function' ? idx(prev) : idx;
      const next = Math.max(0, Math.min(rawNext, sourceChapters.length - 1));
      persistSelectedChapter(sourceChapters[next]);
      return next;
    });
  };

  const selectChapterNumber = (chapterNumber: number, sourceChapters = chapters) => {
    const idx = sourceChapters.findIndex((c) => c.chapter_number === chapterNumber);
    if (idx >= 0) setCurrentIdx(idx, sourceChapters);
  };
  const [loading, setLoading] = useState(true);
  const [creatingChapter, setCreatingChapter] = useState(false);

  // ─── Restore session from localStorage on mount ─────────
  useEffect(() => {
    const savedStoryId = localStorage.getItem(LS_STORY_ID);
    if (!savedStoryId) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const stories = await listStories();
        const s = stories.find((x) => x.id === Number(savedStoryId));
        if (!s) {
          localStorage.removeItem(LS_STORY_ID);
          localStorage.removeItem(LS_CHAPTER_ID);
          localStorage.removeItem(LS_CHAPTER_IDX);
          setLoading(false);
          return;
        }
        const chs = await listChapters(s.id);
        const hashChapterNumber = parseChapterNumberHash();
        const savedChapterId = Number(localStorage.getItem(LS_CHAPTER_ID) || '');
        const preferredIdx = hashChapterNumber
          ? chs.findIndex((c) => c.chapter_number === hashChapterNumber)
          : savedChapterId
            ? chs.findIndex((c) => c.id === savedChapterId)
          : -1;
        const idx = preferredIdx >= 0 ? preferredIdx : Math.max(0, chs.length - 1);
        setStory(s);
        setChapters(chs);
        _setCurrentIdx(idx);
        persistSelectedChapter(chs[idx]);
        setView('editor');
      } catch (err) {
        console.error('Failed to restore session:', err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const currentChapter = chapters[currentIdx] ?? null;

  const enterStory = async (s: Story) => {
    setLoading(true);
    try {
      setStory(s);
      localStorage.setItem(LS_STORY_ID, String(s.id));
      const chs = await listChapters(s.id);
      setChapters(chs);
      setCurrentIdx(Math.max(0, chs.length - 1), chs);
      setView('editor');
    } catch (err) {
      console.error('Failed to load story:', err);
    } finally {
      setLoading(false);
    }
  };

  const goHome = () => {
    setView('home');
    setStory(null);
    setChapters([]);
    _setCurrentIdx(0);
    replaceHash('');
    localStorage.removeItem(LS_STORY_ID);
    localStorage.removeItem(LS_CHAPTER_ID);
    localStorage.removeItem(LS_CHAPTER_IDX);
  };

  const refreshCurrentChapter = async () => {
    if (!currentChapter) return;
    const updated = await getChapter(currentChapter.id);
    setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const refreshChapter = async (chapterId: number) => {
    try {
      const updated = await getChapter(chapterId);
      setChapters((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch {
      // ignore
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) setCurrentIdx(currentIdx - 1);
  };

  const handleNext = async () => {
    if (creatingChapter) return;
    if (currentIdx < chapters.length - 1) {
      setCurrentIdx(currentIdx + 1);
    } else if (story) {
      setCreatingChapter(true);
      try {
        const newCh = await createNextChapter(story.id);
        const nextChapters = [...chapters, newCh];
        setChapters(nextChapters);
        setCurrentIdx(nextChapters.length - 1, nextChapters);
      } catch (err: any) {
        alert(`创建下一话失败: ${err.message}`);
      } finally {
        setCreatingChapter(false);
      }
    }
  };

  const handleDelete = async () => {
    if (!currentChapter) return;
    if (!confirm(`确定删除第 ${currentChapter.chapter_number} 话？对话和漫画都将被删除。`)) return;
    try {
      await deleteChapter(currentChapter.id);
      const remaining = chapters.filter((c) => c.id !== currentChapter.id);
      if (remaining.length === 0 && story) {
        const newCh = await createNextChapter(story.id);
        setChapters([newCh]);
        setCurrentIdx(0, [newCh]);
      } else {
        setChapters(remaining);
        setCurrentIdx(Math.min(currentIdx, remaining.length - 1), remaining);
      }
    } catch (err: any) {
      alert(`删除失败: ${err.message}`);
    }
  };

  useEffect(() => {
    if (view !== 'editor') return;
    const onHashChange = () => {
      const chapterNumber = parseChapterNumberHash();
      if (chapterNumber) selectChapterNumber(chapterNumber);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [view, chapters]);

  const chapterNav = (
    <aside
      className={`${
        chapterNavOpen ? 'w-56' : 'w-0'
      } hidden md:flex shrink-0 overflow-hidden border-r border-[color-mix(in_oklch,var(--ink)_12%,transparent)] bg-[var(--paper-2)]/65 transition-[width] duration-250`}
    >
      <div className="flex w-56 flex-col">
        <div className="flex h-11 items-center justify-between border-b border-[color-mix(in_oklch,var(--ink)_10%,transparent)] px-4">
          <span className="text-[11px] font-semibold tracking-[0.18em] text-[var(--muted)]">章节目录</span>
          <span className="text-[11px] text-[var(--muted)] tabular-nums">{chapters.length} 话</span>
        </div>
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {chapters.map((chapter, idx) => {
            const active = chapter.id === currentChapter?.id;
            const statusText = chapter.novel_content ? '已有正文' : chapter.messages.length ? '创作中' : '未开始';
            const statusDot = active
              ? 'bg-[var(--accent)]'
              : chapter.novel_content
                ? 'bg-[var(--ink)]/55'
                : chapter.messages.length
                  ? 'bg-[var(--accent)]/60'
                  : 'bg-[var(--rule)]';
            return (
              <button
                key={chapter.id}
                onClick={() => setCurrentIdx(idx)}
                className={`relative w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'text-[var(--ink)]'
                    : 'text-[var(--ink-2)] hover:bg-[var(--paper)]/75 hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-chapter-indicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-xl bg-[var(--paper)] border border-[color-mix(in_oklch,var(--ink)_14%,transparent)] shadow-sm"
                  />
                )}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className={`text-xs ${active ? 'font-semibold text-[var(--ink)]' : 'font-medium'}`}>
                    第 {chapter.chapter_number} 话
                  </span>
                  <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                </div>
                <div className="relative z-10 mt-1 truncate text-[11px] text-[var(--muted)]">
                  {statusText}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );

  // ─── Loading ───────────────────────────────────────────
  if (loading) {
    return (
      <div className="h-screen bg-gray-950 flex items-center justify-center text-gray-400">
        <div className="flex flex-col items-center gap-3">
          <BookOpenText size={40} className="animate-pulse text-violet-500" />
          <span className="text-sm">加载中…</span>
        </div>
      </div>
    );
  }

  // ─── Home page ─────────────────────────────────────────
  if (view === 'home') {
    return (
      <ClickSpark sparkColor="#c83e2b" sparkCount={8} sparkRadius={20}>
        <HomePage
          onSelectStory={enterStory}
          onOpenSettings={() => setApiKeyModalOpen(true)}
        />
        <AnimatePresence>
          {apiKeyModalOpen && (
            <ApiKeySettingsModal open={apiKeyModalOpen} onClose={() => setApiKeyModalOpen(false)} />
          )}
        </AnimatePresence>
      </ClickSpark>
    );
  }

  // ─── Editor view ───────────────────────────────────────
  return (
    <ClickSpark sparkColor="#c83e2b" sparkCount={8} sparkRadius={18}>
    <div className="relative h-screen flex flex-col bg-[var(--paper)] text-[var(--ink)] overflow-hidden">
      {/* Top bar */}
      <header className="h-13 border-b border-[color-mix(in_oklch,var(--ink)_12%,transparent)] flex items-center justify-between px-3 md:px-5 shrink-0 studio-bar z-20">
        <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
          <RippleButton
            onClick={goHome}
            rippleColor="rgba(30, 24, 20, 0.12)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)]
                       hover:bg-[var(--paper-2)] rounded-xl transition-colors shrink-0"
            title="返回书架"
          >
            <Home size={14} />
            {!isMobile && '书架'}
          </RippleButton>
          <div className="w-px h-4 bg-[var(--rule)] shrink-0" />
          <button
            onClick={() => setChapterNavOpen((open) => !open)}
            className={`${isMobile ? 'hidden' : 'flex'} items-center justify-center w-8 h-8 text-[var(--muted)] hover:text-[var(--ink)]
                       hover:bg-[var(--paper-2)] rounded-xl transition-colors shrink-0`}
            title={chapterNavOpen ? '收起目录' : '展开目录'}
            aria-label={chapterNavOpen ? '收起目录' : '展开目录'}
          >
            {chapterNavOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
          <span
            aria-hidden="true"
            className="font-brush inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[17px] leading-none rotate-[-4deg] shrink-0"
          >
            漫
          </span>
          <span className="text-sm font-serif-sc font-bold tracking-wide truncate max-w-[140px] md:max-w-xs text-[var(--ink)]">
            {story?.title ?? '小说漫画生成器'}
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[var(--muted)] shrink-0">
          {!isMobile && (
            <span className="text-[12px] font-medium text-[var(--muted)] tabular-nums">
              第 {currentChapter?.chapter_number ?? '–'} 话 · 共 {chapters.length} 话
            </span>
          )}
          <RippleButton
            onClick={() => setSettingsOpen(true)}
            rippleColor="rgba(30, 24, 20, 0.12)"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl
                       border border-[color-mix(in_oklch,var(--ink)_16%,transparent)] bg-[var(--paper)] hover:bg-[var(--paper-2)] text-[var(--ink)] transition-colors"
            aria-label="设置"
            title="设置"
          >
            <Settings size={14} className="text-[var(--accent)]" />
            {!isMobile && '设置'}
          </RippleButton>
        </div>
      </header>
      <AnimatePresence>
        {apiKeyModalOpen && (
          <ApiKeySettingsModal open={apiKeyModalOpen} onClose={() => setApiKeyModalOpen(false)} />
        )}
      </AnimatePresence>

      {/* Mobile tab bar */}
      {isMobile && (
        <div className="flex border-b border-[color-mix(in_oklch,var(--ink)_12%,transparent)] shrink-0">
          <button
            onClick={() => setMobileTab('chat')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors
              ${mobileTab === 'chat'
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] bg-[var(--paper-2)]/50'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'}`}
          >
            <MessageSquare size={14} />
            对话
          </button>
          <button
            onClick={() => setMobileTab('manga')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors
              ${mobileTab === 'manga'
                ? 'text-[var(--accent)] border-b-2 border-[var(--accent)] bg-[var(--paper-2)]/50'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'}`}
          >
            <Image size={14} />
            漫画
          </button>
        </div>
      )}

      {isMobile && chapters.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-[color-mix(in_oklch,var(--ink)_10%,transparent)] bg-[var(--paper)] px-2.5 py-2 shrink-0">
          {chapters.map((chapter, idx) => (
            <button
              key={chapter.id}
              onClick={() => setCurrentIdx(idx)}
              className={`shrink-0 rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                chapter.id === currentChapter?.id
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--rule)] bg-[var(--paper-2)]/60 text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              第 {chapter.chapter_number} 话
            </button>
          ))}
        </div>
      )}

      {/* Main content */}
      {isMobile ? (
        <main className="flex-1 min-h-0">
          <div className={`h-full ${mobileTab === 'chat' ? '' : 'hidden'}`}>
            <ChatPanel
              chapter={currentChapter}
              coverImage={story?.cover_image}
              onMessageSent={refreshCurrentChapter}
              onChapterRefresh={refreshChapter}
              onGoToManga={() => setMobileTab('manga')}
            />
          </div>
          <div className={`h-full ${mobileTab === 'manga' ? '' : 'hidden'}`}>
            <MangaPanel
              chapter={currentChapter}
              storyTitle={story?.title}
              totalChapters={chapters.length}
              hasPrevChapter={currentIdx > 0}
              hasNextChapter={currentIdx < chapters.length - 1}
              onPrevChapter={handlePrev}
              onNextChapter={() => currentIdx < chapters.length - 1 && setCurrentIdx(currentIdx + 1)}
              onChapterRefresh={refreshChapter}
              settingsOpen={settingsOpen}
              onSettingsOpenChange={setSettingsOpen}
              onOpenApiKey={() => setApiKeyModalOpen(true)}
            />
          </div>
        </main>
      ) : (
        <main className="flex-1 flex min-h-0">
          {chapterNav}
          <div className="flex flex-1 min-w-0">
            <div className="w-1/2 border-r border-[color-mix(in_oklch,var(--ink)_12%,transparent)]">
              <ChatPanel chapter={currentChapter} coverImage={story?.cover_image} onMessageSent={refreshCurrentChapter} onChapterRefresh={refreshChapter} />
            </div>
            <div className="w-1/2">
              <MangaPanel
                chapter={currentChapter}
                storyTitle={story?.title}
                totalChapters={chapters.length}
                hasPrevChapter={currentIdx > 0}
                hasNextChapter={currentIdx < chapters.length - 1}
                onPrevChapter={handlePrev}
                onNextChapter={() => currentIdx < chapters.length - 1 && setCurrentIdx(currentIdx + 1)}
                onChapterRefresh={refreshChapter}
                settingsOpen={settingsOpen}
                onSettingsOpenChange={setSettingsOpen}
                onOpenApiKey={() => setApiKeyModalOpen(true)}
              />
            </div>
          </div>
        </main>
      )}

      {/* Bottom navigation */}
      <footer className="h-14 w-full max-w-full overflow-hidden border-t border-[color-mix(in_oklch,var(--ink)_12%,transparent)] flex items-center justify-center gap-2 md:gap-3 shrink-0 studio-bar px-3 z-20">
        <RippleButton
          onClick={handlePrev}
          disabled={currentIdx === 0}
          rippleColor="rgba(30, 24, 20, 0.12)"
          className="flex items-center gap-1 px-3.5 md:px-4 py-1.5 text-xs sm:text-sm font-medium rounded-xl
                     border border-[color-mix(in_oklch,var(--ink)_16%,transparent)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--paper-2)] disabled:opacity-35
                     disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft size={15} />
          {!isMobile && '上一话'}
        </RippleButton>

        <RippleButton
          onClick={handleDelete}
          disabled={!currentChapter}
          rippleColor="rgba(196, 60, 40, 0.2)"
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-xl
                     border border-[color-mix(in_oklch,var(--ink)_16%,transparent)] bg-[var(--paper)] hover:border-red-500/40 hover:bg-red-950/70 text-[var(--muted)] hover:text-red-500 disabled:opacity-30
                     disabled:cursor-not-allowed transition-colors"
          title="删除当前话"
          aria-label="删除当前话"
        >
          <Trash2 size={14} />
        </RippleButton>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-x-auto overscroll-x-contain px-2 text-xs text-[var(--muted)] md:flex-none md:overflow-visible">
          {chapters.map((chapter, i) => (
            <button
              key={chapter.id}
              onClick={() => setCurrentIdx(i)}
              aria-label={`跳转到第 ${chapter.chapter_number} 话`}
              className={`h-2 shrink-0 rounded-full transition-all duration-250 ${
                i === currentIdx ? 'w-6 bg-[var(--accent)]' : 'w-2 bg-[var(--rule)] hover:bg-[var(--muted)]'
              }`}
            />
          ))}
        </div>

        <RippleButton
          onClick={handleNext}
          disabled={creatingChapter}
          className="flex items-center gap-1 px-3.5 md:px-4 py-1.5 text-xs sm:text-sm font-semibold rounded-xl
                     bg-[var(--accent)] hover:bg-[var(--accent-deep)] text-[var(--accent-ink)] disabled:opacity-40
                     disabled:cursor-not-allowed transition-colors"
        >
          {currentIdx === chapters.length - 1 ? (
            <>
              <Plus size={15} />
              {creatingChapter ? '新建…' : (isMobile ? '新建' : '下一话（新建）')}
            </>
          ) : (
            <>
              {!isMobile && '下一话'}
              <ChevronRight size={15} />
            </>
          )}
        </RippleButton>
      </footer>
    </div>
    </ClickSpark>
  );
}

export default App;
