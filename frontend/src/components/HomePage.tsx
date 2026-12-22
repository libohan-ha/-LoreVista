import { useEffect, useState, useRef } from 'react';
import {
  Plus,
  BookOpenText,
  Pencil,
  Trash2,
  ImagePlus,
  ChevronRight,
  X,
  Check,
  Sparkles,
  Users,
  Loader2,
  Download,
  Upload,
} from 'lucide-react';
import {
  listStories,
  createStory,
  updateStory,
  deleteStory,
  exportStory,
  importStoryPackage,
  uploadStoryCover,
  mangaThumbUrl,
  saveStoryCharacters,
  addStoryRefImage,
  deleteStoryRefImage,
  getStoryAssetGroups,
  createStoryAssetGroup,
  updateStoryAssetGroup,
  deleteStoryAssetGroup,
  addStoryAssetGroupRefImage,
  deleteStoryAssetGroupRefImage,
  type Story,
  type RefImage,
  type AssetGroup,
} from '../api';
import { SakugaButton, SakugaToast } from './Sakuga';
import { motion, AnimatePresence } from 'motion/react';
import { BorderBeam } from 'border-beam';
import { CountUp } from './ui/CountUp';
import { TiltedBookCard } from './ui/TiltedBookCard';
import { SpotlightPanel } from './ui/SpotlightPanel';
import { BlurText } from './ui/BlurText';
import { RippleButton } from './ui/RippleButton';
import { StudioAuroraBackground } from './ui/StudioAuroraBackground';

interface Props {
  onSelectStory: (story: Story) => void;
}

export default function HomePage({ onSelectStory }: Props) {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // New story dialog
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  // Edit mode
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const [uploadingCover, setUploadingCover] = useState<number | null>(null);
  const [importingStory, setImportingStory] = useState(false);
  const [importProgress, setImportProgress] = useState<{ message: string; percent?: number } | null>(null);
  const [exportingStoryId, setExportingStoryId] = useState<number | null>(null);

  const notify = (message: string) => setToast(message);

  // Character card modal
  const [charModalStoryId, setCharModalStoryId] = useState<number | null>(null);
  const [charModalText, setCharModalText] = useState('');
  const [charModalLoading] = useState(false);
  const [charModalSaving, setCharModalSaving] = useState(false);
  const [storyCharFlags, setStoryCharFlags] = useState<Record<number, boolean>>({});

  // Ref images modal (multi)
  const [refModalStoryId, setRefModalStoryId] = useState<number | null>(null);
  const [refModalImages, setRefModalImages] = useState<RefImage[]>([]);
  const [refModalMax, setRefModalMax] = useState(4);
  const [refModalLoading] = useState(false);
  const [refModalUploading, setRefModalUploading] = useState(false);
  const [storyRefFlags, setStoryRefFlags] = useState<Record<number, boolean>>({});
  const refModalFileRef = useRef<HTMLInputElement>(null);

  // Story global asset groups
  const [assetModalStoryId, setAssetModalStoryId] = useState<number | null>(null);
  const [assetGroups, setAssetGroups] = useState<AssetGroup[]>([]);
  const [assetSelectedKey, setAssetSelectedKey] = useState<string>('default');
  const [assetDraftName, setAssetDraftName] = useState('');
  const [assetDraftChars, setAssetDraftChars] = useState('');
  const [assetModalLoading, setAssetModalLoading] = useState(false);
  const [assetModalSaving, setAssetModalSaving] = useState(false);
  const [assetRefUploading, setAssetRefUploading] = useState(false);
  const assetModalRequestRef = useRef(0);
  const assetFileRef = useRef<HTMLInputElement>(null);

  const activeAssetGroup = assetGroups.find((g) => (g.id === null ? 'default' : String(g.id)) === assetSelectedKey) ?? assetGroups[0];
  const updateAssetFlags = (storyId: number, groups: AssetGroup[]) => {
    setStoryCharFlags((prev) => ({ ...prev, [storyId]: groups.some((g) => !!g.character_profiles?.trim()) }));
    setStoryRefFlags((prev) => ({ ...prev, [storyId]: groups.some((g) => g.ref_count > 0) }));
  };

  const syncActiveAssetDraft = (group: AssetGroup | undefined) => {
    setAssetDraftName(group?.name ?? '');
    setAssetDraftChars(group?.character_profiles ?? '');
  };

  const openAssetGroupModal = async (storyId: number) => {
    const requestId = ++assetModalRequestRef.current;
    setAssetModalStoryId(storyId);
    setAssetGroups([]);
    setAssetSelectedKey('default');
    setAssetModalLoading(true);
    try {
      const payload = await getStoryAssetGroups(storyId);
      if (assetModalRequestRef.current !== requestId) return;
      setAssetGroups(payload.groups);
      setRefModalMax(payload.max);
      syncActiveAssetDraft(payload.groups[0]);
      updateAssetFlags(storyId, payload.groups);
    } catch (err: any) {
      if (assetModalRequestRef.current !== requestId) return;
      notify(`加载设定组失败: ${err.message}`);
    } finally {
      if (assetModalRequestRef.current !== requestId) return;
      setAssetModalLoading(false);
    }
  };

  const selectAssetGroup = (group: AssetGroup) => {
    setAssetSelectedKey(group.id === null ? 'default' : String(group.id));
    syncActiveAssetDraft(group);
  };

  const replaceAssetGroup = (groupId: number | null, patch: Partial<AssetGroup>) => {
    setAssetGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g)));
  };

  const saveAssetGroup = async () => {
    if (assetModalStoryId === null || !activeAssetGroup) return;
    setAssetModalSaving(true);
    try {
      if (activeAssetGroup.id === null) {
        await saveStoryCharacters(assetModalStoryId, assetDraftChars);
        const next = { ...activeAssetGroup, character_profiles: assetDraftChars, has_character_profiles: !!assetDraftChars.trim() };
        replaceAssetGroup(null, next);
        updateAssetFlags(assetModalStoryId, assetGroups.map((g) => (g.id === null ? next : g)));
      } else {
        const result = await updateStoryAssetGroup(assetModalStoryId, activeAssetGroup.id, {
          name: assetDraftName,
          characters: assetDraftChars,
        });
        setAssetGroups(result.groups);
        const next = result.groups.find((g) => g.id === activeAssetGroup.id);
        syncActiveAssetDraft(next);
        updateAssetFlags(assetModalStoryId, result.groups);
      }
    } catch (err: any) {
      notify(`保存设定组失败: ${err.message}`);
    } finally {
      setAssetModalSaving(false);
    }
  };

  const addAssetGroup = async () => {
    if (assetModalStoryId === null) return;
    try {
      const result = await createStoryAssetGroup(assetModalStoryId, `设定组 ${Math.max(assetGroups.length, 1)}`);
      setAssetGroups(result.groups);
      setAssetSelectedKey(String(result.group.id));
      syncActiveAssetDraft(result.group);
      updateAssetFlags(assetModalStoryId, result.groups);
    } catch (err: any) {
      notify(`新增设定组失败: ${err.message}`);
    }
  };

  const removeAssetGroup = async () => {
    if (assetModalStoryId === null || !activeAssetGroup?.id) return;
    if (!confirm(`删除「${activeAssetGroup.name}」？已选择该组的章节会恢复为默认组。`)) return;
    try {
      const result = await deleteStoryAssetGroup(assetModalStoryId, activeAssetGroup.id);
      setAssetGroups(result.groups);
      setAssetSelectedKey('default');
      syncActiveAssetDraft(result.groups[0]);
      updateAssetFlags(assetModalStoryId, result.groups);
    } catch (err: any) {
      notify(`删除设定组失败: ${err.message}`);
    }
  };

  const handleAssetRefUpload = async (file: File) => {
    if (assetModalStoryId === null || !activeAssetGroup) return;
    setAssetRefUploading(true);
    try {
      const reader = new FileReader();
      const b64 = await new Promise<string>((resolve) => {
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(file);
      });
      const r = activeAssetGroup.id === null
        ? await addStoryRefImage(assetModalStoryId, b64)
        : await addStoryAssetGroupRefImage(assetModalStoryId, activeAssetGroup.id, b64);
      const patch = { ref_images: r.images, ref_count: r.images.length };
      replaceAssetGroup(activeAssetGroup.id, patch);
      updateAssetFlags(assetModalStoryId, assetGroups.map((g) => (g.id === activeAssetGroup.id ? { ...g, ...patch } : g)));
    } catch (err: any) {
      notify(`上传垫图失败: ${err.message}`);
    } finally {
      setAssetRefUploading(false);
    }
  };

  const handleAssetRefDelete = async (filename: string) => {
    if (assetModalStoryId === null || !activeAssetGroup) return;
    try {
      const r = activeAssetGroup.id === null
        ? await deleteStoryRefImage(assetModalStoryId, filename)
        : await deleteStoryAssetGroupRefImage(assetModalStoryId, activeAssetGroup.id, filename);
      const patch = { ref_images: r.images, ref_count: r.images.length };
      replaceAssetGroup(activeAssetGroup.id, patch);
      updateAssetFlags(assetModalStoryId, assetGroups.map((g) => (g.id === activeAssetGroup.id ? { ...g, ...patch } : g)));
    } catch (err: any) {
      notify(`删除垫图失败: ${err.message}`);
    }
  };

  const saveCharModal = async () => {
    if (charModalStoryId === null) return;
    setCharModalSaving(true);
    try {
      await saveStoryCharacters(charModalStoryId, charModalText);
      setStoryCharFlags((prev) => ({ ...prev, [charModalStoryId]: !!charModalText.trim() }));
      setCharModalStoryId(null);
    } catch (err: any) {
      notify(`保存失败: ${err.message}`);
    } finally {
      setCharModalSaving(false);
    }
  };

  const handleRefUpload = async (file: File) => {
    if (refModalStoryId === null) return;
    setRefModalUploading(true);
    try {
      const reader = new FileReader();
      const b64 = await new Promise<string>((resolve) => {
        reader.onload = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(file);
      });
      const r = await addStoryRefImage(refModalStoryId, b64);
      setRefModalImages(r.images);
      setRefModalMax(r.max);
      setStoryRefFlags((prev) => ({ ...prev, [refModalStoryId]: r.images.length > 0 }));
    } catch (err: any) {
      notify(`上传垫图失败: ${err.message}`);
    } finally {
      setRefModalUploading(false);
    }
  };

  const handleRefDelete = async (filename: string) => {
    if (refModalStoryId === null) return;
    try {
      const r = await deleteStoryRefImage(refModalStoryId, filename);
      setRefModalImages(r.images);
      setStoryRefFlags((prev) => ({ ...prev, [refModalStoryId]: r.images.length > 0 }));
    } catch (err: any) {
      notify(`删除垫图失败: ${err.message}`);
    }
  };

  useEffect(() => {
    loadStories();
  }, []);

  const loadStories = async () => {
    try {
      const list = await listStories();
      setStories(list);
      const charFlags = Object.fromEntries(
        list.map((s) => [s.id, !!s.has_character_profiles])
      );
      setStoryCharFlags(charFlags);
      const refFlags = Object.fromEntries(
        list.map((s) => [s.id, !!s.has_ref_image])
      );
      setStoryRefFlags(refFlags);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    const title = newTitle.trim() || '未命名故事';
    const desc = newDesc.trim();
    const s = await createStory(title, desc);
    setStories((prev) => [s, ...prev]);
    setStoryCharFlags((prev) => ({ ...prev, [s.id]: !!s.has_character_profiles }));
    setStoryRefFlags((prev) => ({ ...prev, [s.id]: !!s.has_ref_image }));
    setShowNew(false);
    setNewTitle('');
    setNewDesc('');
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定要删除这本小说吗？所有章节、对话、漫画都将被永久删除！')) return;
    await deleteStory(id);
    setStories((prev) => prev.filter((s) => s.id !== id));
  };

  const handleExport = async (s: Story) => {
    setExportingStoryId(s.id);
    try {
      await exportStory(s);
    } catch (err: any) {
      notify(`导出失败: ${err.message}`);
    } finally {
      setExportingStoryId(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingStory(true);
    setImportProgress({ message: '准备上传作品包...', percent: 0 });
    try {
      const imported = await importStoryPackage(file, (progress) => {
        setImportProgress({ message: progress.message, percent: progress.percent });
      });
      await loadStories();
      onSelectStory(imported);
    } catch (err: any) {
      notify(`导入失败: ${err.message}`);
    } finally {
      setImportingStory(false);
      setImportProgress(null);
    }
  };

  const startEdit = (s: Story) => {
    setEditingId(s.id);
    setEditTitle(s.title);
    setEditDesc(s.description || '');
  };

  const saveEdit = async () => {
    if (editingId === null) return;
    const updated = await updateStory(editingId, {
      title: editTitle.trim() || '未命名故事',
      description: editDesc.trim(),
    });
    setStories((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setEditingId(null);
  };

  const handleCoverClick = (storyId: number) => {
    setUploadingCover(storyId);
    fileRef.current?.click();
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploadingCover === null) return;
    const storyId = uploadingCover;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const b64 = (reader.result as string).split(',')[1];
        const coverPath = await uploadStoryCover(storyId, b64);
        setStories((prev) =>
          prev.map((s) => (s.id === storyId ? { ...s, cover_image: coverPath } : s))
        );
      } catch (err: any) {
        notify(`上传封面失败: ${err.message}`);
      } finally {
        setUploadingCover(null);
      }
    };
    reader.onerror = () => {
      notify('读取封面文件失败');
      setUploadingCover(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (loading) {
    return (
      <div className="h-screen bg-gray-950 flex items-center justify-center text-gray-400">
        <div className="flex flex-col items-center gap-3">
          <BookOpenText size={40} className="animate-pulse" />
          <span className="text-sm">加载中…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-gray-100 overflow-x-clip">
      <StudioAuroraBackground intensity="hero" />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleCoverFile}
      />
      <input
        ref={importFileRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={handleImportFile}
      />
      {importProgress && (
        <div className="fixed inset-x-0 top-4 z-[70] mx-auto w-[calc(100%-32px)] max-w-md rounded-2xl studio-modal p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-100">
            <Loader2 size={16} className="animate-spin text-violet-500" />
            <span>{importProgress.message}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-800">
            <div
              className="h-full rounded-full bg-violet-500 transition-all duration-200"
              style={{ width: `${importProgress.percent ?? 100}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-gray-500">
            上传完成后服务器还需要解压图片并写入数据库，大作品会多等一会儿。
          </p>
        </div>
      )}

      {/* Header */}
      <header className="studio-bar border-b border-gray-700/70 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <div className="flex items-center gap-3">
            <motion.div
              whileHover={{ rotate: -6, scale: 1.06 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 shadow-[0_6px_18px_-6px_rgba(196,60,40,0.65)] flex items-center justify-center shrink-0"
            >
              <Sparkles size={17} className="text-[oklch(97%_0.02_85)]" />
            </motion.div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight leading-none">LoreVista</h1>
              <p className="text-[11px] text-gray-500 mt-1 truncate tracking-wide">AI 小说 · 漫画工坊</p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2.5">
            <RippleButton
              onClick={() => importFileRef.current?.click()}
              disabled={importingStory}
              rippleColor="rgba(30, 24, 20, 0.12)"
              className="flex items-center gap-1.5 px-3.5 py-2 border border-gray-700 bg-gray-950/75 hover:bg-gray-900 text-gray-100 text-xs sm:text-sm font-medium rounded-xl shadow-sm transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              title="导入整本作品"
            >
              {importingStory ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              导入作品
            </RippleButton>
            <BorderBeam
              size="sm"
              colorVariant="sunset"
              theme="light"
              duration={4.2}
              borderRadius={12}
              strength={0.68}
              glowSize={0.75}
            >
              <RippleButton
                onClick={() => setShowNew(true)}
                className="flex items-center gap-1.5 px-4 py-2 bg-violet-600 hover:bg-violet-700 whitespace-nowrap shrink-0
                           text-[oklch(97%_0.02_85)] text-xs sm:text-sm font-semibold rounded-xl shadow-[0_6px_20px_-6px_rgba(196,60,40,0.55)] transition-colors"
              >
                <Plus size={16} />
                新建小说
              </RippleButton>
            </BorderBeam>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-20">
        {/* Studio Editorial Hero Band */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-gray-700/60 pb-6"
        >
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-600/25 bg-violet-950/80 px-3 py-1 text-[11px] font-medium text-violet-400">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-pulse" />
              纸与墨 · AI 叙事与分镜画室
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-50 leading-tight">
              <BlurText text="把灵感写成故事，把故事画成分镜" />
            </h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              选择一部作品继续连载，或新建故事与 AI 对话共创、设定角色卡并一键生成漫画分镜。
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <SpotlightPanel className="studio-card rounded-2xl px-4 py-2.5">
              <div className="text-[11px] text-gray-500">书架藏书</div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <CountUp value={stories.length} className="text-2xl font-serif-sc font-bold tabular-nums text-gray-50" />
                <span className="text-xs text-gray-500">部作品</span>
              </div>
            </SpotlightPanel>
            <SpotlightPanel className="studio-card rounded-2xl px-4 py-2.5">
              <div className="text-[11px] text-gray-500">已设角色卡</div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <CountUp
                  value={Object.values(storyCharFlags).filter(Boolean).length}
                  className="text-2xl font-serif-sc font-bold tabular-nums text-violet-500"
                />
                <span className="text-xs text-gray-500">部</span>
              </div>
            </SpotlightPanel>
          </div>
        </motion.section>

        {/* New story dialog */}
        <AnimatePresence>
          {showNew && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.985 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="mb-8"
            >
              <BorderBeam size="md" colorVariant="sunset" theme="light" duration={5} borderRadius={18} strength={0.55}>
                <div className="studio-card rounded-[18px] p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-semibold flex items-center gap-2 text-gray-50">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-violet-950 text-violet-500">
                        <Plus size={15} />
                      </span>
                      创建新小说
                    </h3>
                    <button
                      onClick={() => setShowNew(false)}
                      className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-800 hover:text-gray-100 transition-colors"
                      aria-label="关闭"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <input
                      autoFocus
                      placeholder="给你的故事起个名字，例如：星海拾遗录"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                      className="w-full px-4 py-2.5 bg-gray-950/90 border border-gray-700 rounded-xl text-sm text-gray-100
                                 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500/40 focus:border-violet-500 transition-all"
                    />
                    <textarea
                      placeholder="简短世界观或故事梗概（可选）"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      rows={2}
                      className="w-full px-4 py-2.5 bg-gray-950/90 border border-gray-700 rounded-xl text-sm text-gray-100
                                 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500/40 focus:border-violet-500 transition-all resize-none"
                    />
                    <div className="flex gap-2 justify-end pt-1">
                      <button
                        onClick={() => setShowNew(false)}
                        className="px-4 py-2 text-sm text-gray-400 hover:text-gray-100 hover:bg-gray-800/70 rounded-xl transition-colors"
                      >
                        取消
                      </button>
                      <SakugaButton onClick={handleCreate}>创建作品</SakugaButton>
                    </div>
                  </div>
                </div>
              </BorderBeam>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty state */}
        {stories.length === 0 && !showNew && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="studio-card rounded-3xl flex flex-col items-center justify-center py-24 px-6 text-center"
          >
            <div className="w-16 h-16 rounded-2xl bg-violet-950 border border-violet-600/20 flex items-center justify-center mb-5 text-violet-500">
              <BookOpenText size={32} />
            </div>
            <p className="text-xl font-serif-sc font-semibold text-gray-50 mb-2">书架还是空的</p>
            <p className="text-sm text-gray-500 mb-6 max-w-sm">点击下方按钮创建第一部作品，开启小说共创与漫画分镜之旅。</p>
            <SakugaButton onClick={() => setShowNew(true)}>
              <span className="inline-flex items-center gap-1.5">
                <Plus size={16} />
                新建小说
              </span>
            </SakugaButton>
          </motion.div>
        )}

        {/* Story cards grid */}
        {stories.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 sm:gap-7">
            {stories.map((s, index) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: Math.min(index * 0.06, 0.36), ease: [0.22, 1, 0.36, 1] }}
                className="group flex flex-col"
              >
                {/* 3D Tilted Book Cover */}
                <TiltedBookCard maxTilt={7} className="rounded-xl">
                  <div
                    className="plate relative aspect-[3/4] rounded-xl cursor-pointer"
                    onClick={() => handleCoverClick(s.id)}
                  >
                    {s.cover_image ? (
                      <img
                        src={mangaThumbUrl(s.cover_image, 720)!}
                        alt={s.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="manga-draft-grid flex flex-col items-center justify-center h-full px-4 text-center bg-gradient-to-br from-[oklch(93%_0.015_85)] via-[oklch(90%_0.018_78)] to-[oklch(86%_0.024_62)] text-gray-500 group-hover:text-gray-300 transition-colors">
                        <div className="w-12 h-12 rounded-2xl bg-gray-950/80 border border-gray-700/80 flex items-center justify-center mb-3 shadow-sm group-hover:scale-105 group-hover:border-violet-500/40 transition-all">
                          <ImagePlus size={22} className="text-violet-500/80" />
                        </div>
                        <span className="text-xs font-medium text-gray-400">点击上传封面</span>
                        <span className="text-[10px] text-gray-600 mt-1">建议 3:4 竖版插画</span>
                      </div>
                    )}

                    {/* Volume badge */}
                    <span className="absolute left-2.5 top-2.5 px-2 py-0.5 rounded-md bg-gray-100/90 backdrop-blur-sm text-gray-950 text-[11px] font-bold tabular-nums shadow-sm">
                      VOL.{String(stories.length - index).padStart(2, '0')}
                    </span>

                    {/* Status badges (char card / ref images) */}
                    {(storyCharFlags[s.id] || storyRefFlags[s.id]) && (
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1">
                        {storyCharFlags[s.id] && (
                          <span
                            className="px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-sm text-[10px] font-medium text-emerald-200 border border-white/15"
                            title="已设定角色卡"
                          >
                            角色卡
                          </span>
                        )}
                        {storyRefFlags[s.id] && (
                          <span
                            className="px-1.5 py-0.5 rounded-md bg-black/55 backdrop-blur-sm text-[10px] font-medium text-amber-200 border border-white/15"
                            title="已设定垫图"
                          >
                            垫图
                          </span>
                        )}
                      </div>
                    )}

                    {/* Floating action glass dock on hover */}
                    <div className="hidden lg:flex absolute inset-x-2.5 bottom-2.5 items-center justify-between gap-0.5 px-2 py-1.5 rounded-xl
                                    bg-black/68 backdrop-blur-md border border-white/15 opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 focus-within:opacity-100 focus-within:translate-y-0 transition-all duration-200">
                      <span className="text-[10px] text-white/70 pl-1">换封面</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAssetGroupModal(s.id);
                          }}
                          className={`p-1.5 rounded-lg hover:bg-white/15 transition-colors ${
                            storyCharFlags[s.id]
                              ? 'text-emerald-300'
                              : 'text-white/75 hover:text-white'
                          }`}
                          title={storyCharFlags[s.id] ? '角色卡（已设定）' : '设置角色卡'}
                        >
                          <Users size={13} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAssetGroupModal(s.id);
                          }}
                          className={`p-1.5 rounded-lg hover:bg-white/15 transition-colors ${
                            storyRefFlags[s.id]
                              ? 'text-amber-300'
                              : 'text-white/75 hover:text-white'
                          }`}
                          title={storyRefFlags[s.id] ? '默认垫图（已设定）' : '设置默认垫图'}
                        >
                          <ImagePlus size={13} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExport(s);
                          }}
                          disabled={exportingStoryId === s.id}
                          className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors disabled:opacity-40"
                          title="导出整本作品"
                        >
                          {exportingStoryId === s.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(s);
                          }}
                          className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors"
                          title="编辑"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(s.id);
                          }}
                          className="p-1.5 rounded-lg text-white/75 hover:text-red-300 hover:bg-red-500/20 transition-colors"
                          title="删除"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </TiltedBookCard>

                {/* Info */}
                <div className="pt-3 flex-1 flex flex-col">
                  {editingId === s.id ? (
                    <div className="space-y-2 studio-card rounded-xl p-2.5">
                      <input
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                        className="w-full px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-lg text-sm
                                   focus:outline-none focus:ring-2 focus:ring-violet-500/40"
                      />
                      <textarea
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-1.5 bg-gray-950 border border-gray-700 rounded-lg text-sm
                                   focus:outline-none focus:ring-2 focus:ring-violet-500/40 resize-none"
                        placeholder="简短描述（可选）"
                      />
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-800 hover:text-gray-200"
                        >
                          <X size={14} />
                        </button>
                        <button
                          onClick={saveEdit}
                          className="p-1.5 rounded-lg bg-violet-600 text-[oklch(97%_0.02_85)] hover:bg-violet-700"
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectStory(s)}
                        className="text-left"
                      >
                        <h3 className="text-base sm:text-lg font-semibold leading-snug line-clamp-2 text-gray-50 group-hover:text-violet-500 transition-colors">
                          {s.title}
                        </h3>
                      </button>
                      {s.description && (
                        <p className="mt-1 text-xs sm:text-sm text-gray-400 line-clamp-2 leading-relaxed">{s.description}</p>
                      )}
                      <div className="mt-auto pt-3 flex items-center justify-between border-t border-gray-700/60 mt-3">
                        <span className="text-[11px] text-gray-500 tabular-nums whitespace-nowrap shrink-0">
                          {new Date(s.created_at).toLocaleDateString('zh-CN')}
                        </span>
                        <RippleButton
                          onClick={() => onSelectStory(s)}
                          rippleColor="rgba(255, 250, 240, 0.35)"
                          className="inline-flex items-center gap-1 rounded-full bg-gray-900 border border-gray-700 px-3 py-1 text-xs font-semibold text-gray-100 whitespace-nowrap shrink-0
                                     group-hover:bg-violet-600 group-hover:border-violet-600 group-hover:text-[oklch(97%_0.02_85)] transition-all duration-200"
                        >
                          进入工坊
                          <ChevronRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                        </RippleButton>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            ))}

            {/* Quick-add dotted studio card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: Math.min(stories.length * 0.06, 0.4), ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col"
            >
              <SpotlightPanel
                onClick={() => setShowNew(true)}
                className="aspect-[3/4] rounded-xl border-2 border-dashed border-gray-700/90 hover:border-violet-500/60 bg-gray-900/35 hover:bg-gray-900/60 cursor-pointer flex items-center justify-center transition-colors group"
              >
                <div className="flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-12 h-12 rounded-2xl border border-gray-700 bg-gray-950/80 flex items-center justify-center mb-3 text-gray-400 group-hover:text-violet-500 group-hover:border-violet-500/40 group-hover:scale-105 transition-all">
                    <Plus size={22} />
                  </div>
                  <span className="text-sm font-medium text-gray-300 group-hover:text-gray-50 transition-colors">新建小说</span>
                  <span className="text-[11px] text-gray-500 mt-1">开启新的章节与分镜</span>
                </div>
              </SpotlightPanel>
            </motion.div>
          </div>
        )}
      </main>

      {/* Asset groups modal */}
      {assetModalStoryId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setAssetModalStoryId(null)}
        >
          <div
            className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-5xl shadow-2xl flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Sparkles size={16} className="text-violet-400" />
                全局设定组
              </h3>
              <button
                onClick={() => setAssetModalStoryId(null)}
                className="p-1 text-gray-500 hover:text-gray-300 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {assetModalLoading ? (
              <div className="flex items-center justify-center py-20 text-gray-500">
                <Loader2 size={24} className="animate-spin" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] min-h-0 flex-1">
                <div className="border-b md:border-b-0 md:border-r border-gray-800 p-3 overflow-y-auto">
                  <button
                    onClick={addAssetGroup}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 mb-3 text-xs font-medium rounded-lg bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] transition-colors"
                  >
                    <Plus size={13} />
                    新增设定组
                  </button>
                  <div className="space-y-1">
                    {assetGroups.map((group) => {
                      const key = group.id === null ? 'default' : String(group.id);
                      const active = key === assetSelectedKey;
                      return (
                        <button
                          key={key}
                          onClick={() => selectAssetGroup(group)}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                            active
                              ? 'bg-violet-950 border-violet-500 text-gray-100'
                              : 'bg-gray-950/40 border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium truncate">{group.name}</span>
                            {group.is_default && <span className="text-[10px] text-blue-300 shrink-0">默认</span>}
                          </div>
                          <div className="mt-1 text-[10px] text-gray-500">
                            {group.has_character_profiles ? '角色卡' : '无角色卡'} · {group.ref_count} 张垫图
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="min-h-0 flex flex-col">
                  {activeAssetGroup ? (
                    <>
                      <div className="p-4 border-b border-gray-800 space-y-3">
                        <div className="flex items-center gap-2">
                          <input
                            value={assetDraftName}
                            onChange={(e) => setAssetDraftName(e.target.value)}
                            disabled={activeAssetGroup.is_default}
                            className="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-60"
                          />
                          {!activeAssetGroup.is_default && (
                            <button
                              onClick={removeAssetGroup}
                              className="p-2 rounded-lg bg-red-950/40 border border-red-900 text-red-300 hover:bg-red-900/60 transition-colors"
                              title="删除设定组"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                        <textarea
                          value={assetDraftChars}
                          onChange={(e) => setAssetDraftChars(e.target.value)}
                          rows={8}
                          className="w-full bg-gray-800 text-sm text-gray-200 rounded-lg p-3 resize-none outline-none border border-gray-700 focus:border-violet-500 leading-relaxed"
                          placeholder={`角色名：塞蕾娜\n外貌：银灰色长发，冰蓝色眼睛...\n\n角色名：艾莉西亚\n外貌：金色长发，紫色眼睛...`}
                        />
                        <div className="flex justify-end">
                          <button
                            onClick={saveAssetGroup}
                            disabled={assetModalSaving}
                            className="px-5 py-2 bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] text-sm font-medium rounded-lg transition-colors disabled:opacity-40"
                          >
                            {assetModalSaving ? '保存中…' : '保存角色卡'}
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="text-xs text-gray-500">本组垫图 {activeAssetGroup.ref_count}/{refModalMax} 张</div>
                          <button
                            onClick={() => assetFileRef.current?.click()}
                            disabled={assetRefUploading || activeAssetGroup.ref_count >= refModalMax}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] disabled:opacity-30 transition-colors"
                          >
                            {assetRefUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
                            添加垫图
                          </button>
                        </div>
                        {activeAssetGroup.ref_images.length === 0 ? (
                          <button
                            onClick={() => assetFileRef.current?.click()}
                            disabled={assetRefUploading}
                            className="w-full flex flex-col items-center justify-center py-12 border-2 border-dashed border-gray-700 hover:border-amber-500/50 rounded-lg text-gray-500 hover:text-gray-400 transition-colors disabled:opacity-40"
                          >
                            <ImagePlus size={28} className="mb-2" />
                            <span className="text-sm">点击上传本组第一张垫图</span>
                          </button>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                            {activeAssetGroup.ref_images.map((img) => (
                              <div key={img.filename} className="relative aspect-square rounded-lg overflow-hidden border border-gray-700 bg-gray-950">
                                <img
                                  src={mangaThumbUrl(img.image_path, 480, img.filename)!}
                                  alt={img.filename}
                                  className="w-full h-full object-cover"
                                  loading="lazy"
                                  decoding="async"
                                />
                                <div className="absolute inset-0 bg-black/0 hover:bg-black/40 transition-colors flex items-end p-2 pointer-events-none">
                                  <span className="text-[10px] text-white/80 bg-black/60 px-1.5 py-0.5 rounded">{img.size_kb} KB</span>
                                </div>
                                <button
                                  onClick={() => handleAssetRefDelete(img.filename)}
                                  className="absolute top-1.5 right-1.5 p-1 rounded-md bg-red-600 hover:bg-red-500 text-[oklch(97%_0.02_85)] shadow-lg transition-colors"
                                  title="删除垫图"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        <input
                          ref={assetFileRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAssetRefUpload(file);
                            e.target.value = '';
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center justify-center py-20 text-gray-500">暂无设定组</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Character card modal */}
      {charModalStoryId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-lg max-h-[calc(100vh-24px)] sm:max-h-[calc(100vh-32px)] shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Users size={16} className="text-violet-400" />
                全局角色外貌卡
              </h3>
              <button
                onClick={() => setCharModalStoryId(null)}
                className="p-1 text-gray-500 hover:text-gray-300 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 overflow-y-auto">
              {charModalLoading ? (
                <div className="flex items-center justify-center py-12 text-gray-500">
                  <Loader2 size={24} className="animate-spin" />
                </div>
              ) : (
                <>
                  <p className="text-xs text-gray-500 mb-3">
                    在此设定角色外貌，所有章节默认继承。章节内也可单独覆盖。
                  </p>
                  <textarea
                    value={charModalText}
                    onChange={(e) => setCharModalText(e.target.value)}
                    className="w-full bg-gray-800 text-sm text-gray-200 rounded-lg p-3 resize-none outline-none
                               border border-gray-700 focus:border-violet-500 leading-relaxed"
                    rows={10}
                    placeholder={`角色名：塞蕾娜\n性别：女\n发色与发型：银灰色长发…\n\n角色名：艾伦\n性别：男\n…`}
                    autoFocus
                  />
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-gray-800">
              <button
                onClick={() => setCharModalStoryId(null)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                取消
              </button>
              <button
                onClick={saveCharModal}
                disabled={charModalSaving || charModalLoading}
                className="px-5 py-2 bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] text-sm font-medium
                           rounded-lg transition-colors disabled:opacity-40"
              >
                {charModalSaving ? '保存中…' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ref images modal (multi) */}
      {refModalStoryId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setRefModalStoryId(null)}
        >
          <div
            className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ImagePlus size={16} className="text-amber-400" />
                全局默认垫图
                <span className="text-xs font-normal text-gray-500">
                  {refModalImages.length}/{refModalMax} 张
                </span>
              </h3>
              <button
                onClick={() => setRefModalStoryId(null)}
                className="p-1 text-gray-500 hover:text-gray-300 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                上传默认垫图（最多 {refModalMax} 张），所有章节默认继承，用作人物外貌和画面参考。章节内也可单独覆盖。
              </p>
              {refModalLoading ? (
                <div className="flex items-center justify-center py-12 text-gray-500">
                  <Loader2 size={24} className="animate-spin" />
                </div>
              ) : refModalImages.length === 0 ? (
                <button
                  onClick={() => refModalFileRef.current?.click()}
                  disabled={refModalUploading}
                  className="w-full flex flex-col items-center justify-center py-12 border-2 border-dashed border-gray-700
                             hover:border-amber-500/50 rounded-lg text-gray-500 hover:text-gray-400 transition-colors
                             disabled:opacity-40 cursor-pointer"
                >
                  {refModalUploading ? (
                    <Loader2 size={28} className="animate-spin mb-2" />
                  ) : (
                    <ImagePlus size={28} className="mb-2" />
                  )}
                  <span className="text-sm">{refModalUploading ? '上传中…' : '点击上传第一张垫图'}</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {refModalImages.map((img) => (
                    <div
                      key={img.filename}
                      className="relative group aspect-square rounded-lg overflow-hidden border border-gray-700 bg-gray-950"
                    >
                      <img
                        src={mangaThumbUrl(img.image_path, 480, img.filename)!}
                        alt={img.filename}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end p-2 pointer-events-none">
                        <span className="text-[10px] text-white/80 bg-black/60 px-1.5 py-0.5 rounded">
                          {img.size_kb} KB
                        </span>
                      </div>
                      <button
                        onClick={() => handleRefDelete(img.filename)}
                        className="absolute top-1.5 right-1.5 p-1 rounded-md bg-red-600 hover:bg-red-500 text-[oklch(97%_0.02_85)] shadow-lg transition-colors"
                        title="删除"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <input
                ref={refModalFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleRefUpload(file);
                  e.target.value = '';
                }}
              />
            </div>
            <div className="flex justify-between items-center px-5 py-3 border-t border-gray-800">
              <button
                onClick={() => refModalFileRef.current?.click()}
                disabled={refModalUploading || refModalImages.length >= refModalMax}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg
                           bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)]
                           disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title={refModalImages.length >= refModalMax ? `已达上限 ${refModalMax} 张` : '上传一张垫图'}
              >
                {refModalUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
                {refModalImages.length === 0 ? '上传垫图' : '添加一张'}
              </button>
              <button
                onClick={() => setRefModalStoryId(null)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      <SakugaToast message={toast} kind="error" onDismiss={() => setToast(null)} />
    </div>
  );
}
