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
  Settings,
  MoreHorizontal,
} from 'lucide-react';
import {
  listStories,
  listChapters,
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
import { TiltedBookCard } from './ui/TiltedBookCard';
import { RippleButton } from './ui/RippleButton';
import { ShelfHero, type FeaturedWork } from './ShelfHero';

interface Props {
  onSelectStory: (story: Story) => void;
  onOpenSettings?: () => void;
}

export default function HomePage({ onSelectStory, onOpenSettings }: Props) {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [openMenuStoryId, setOpenMenuStoryId] = useState<number | null>(null);

  useEffect(() => {
    if (openMenuStoryId === null) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-card-menu]')) return;
      setOpenMenuStoryId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuStoryId(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuStoryId]);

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

  // 首页大图：最近一部有封面或分镜图的作品
  const [featured, setFeatured] = useState<FeaturedWork | null>(null);
  const featuredRequestRef = useRef(0);
  const loadFeatured = async (list: Story[]) => {
    const requestId = ++featuredRequestRef.current;
    const first = list[0];
    if (!first) {
      setFeatured(null);
      return;
    }
    // 先按书架顺序看前几部，找到第一部已经画过分镜的
    for (const story of list.slice(0, 4)) {
      try {
        const chapters = await listChapters(story.id);
        if (featuredRequestRef.current !== requestId) return;
        const all = chapters
          .slice()
          .sort((a, b) => b.chapter_number - a.chapter_number)
          .flatMap((c) => c.images.slice().sort((a, b) => a.image_number - b.image_number));
        if (all.length === 0 && !story.cover_image) continue;
        // 封面是竖图，放在右下角那个接近方形的格子里
        const picks = all.map((img) => img.image_path).slice(0, 5);
        if (story.cover_image) picks.splice(Math.min(4, picks.length), 1, story.cover_image);
        setFeatured({
          story,
          chapterCount: chapters.length,
          imageCount: all.length,
          images: picks.map((path) => mangaThumbUrl(path, 960)!).filter(Boolean),
        });
        return;
      } catch {
        // 拿不到这部的章节就看下一部
      }
    }
    if (featuredRequestRef.current === requestId) {
      setFeatured({ story: first, chapterCount: 0, imageCount: 0, images: [] });
    }
  };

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
      void loadFeatured(list);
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
    const rest = stories.filter((s) => s.id !== id);
    setStories(rest);
    if (featured?.story.id === id) void loadFeatured(rest);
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
      <div aria-hidden="true" className="lv-home-ground" />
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
              whileHover={{ rotate: -8, scale: 1.06 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              className="font-brush w-9 h-9 rounded-[7px] bg-[var(--accent)] text-[var(--accent-ink)] text-[22px] leading-none flex items-center justify-center shrink-0 rotate-[-4deg]"
              aria-hidden="true"
            >
              漫
            </motion.div>
            <div className="min-w-0">
              <div className="text-lg font-bold tracking-tight leading-none font-serif-sc">LoreVista</div>
              <p className="text-[11px] text-gray-500 mt-1 truncate tracking-wide">AI 小说 · 漫画工坊</p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {onOpenSettings && (
              <RippleButton
                onClick={onOpenSettings}
                rippleColor="rgba(30, 24, 20, 0.12)"
                className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 border border-gray-700 bg-gray-950/75 hover:bg-gray-900 text-gray-100 text-xs sm:text-sm font-medium rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
                aria-label="设置"
                title="API Key 设置"
              >
                <Settings size={15} className="text-[var(--accent)]" />
                <span className="hidden sm:inline">设置</span>
              </RippleButton>
            )}
            <RippleButton
              onClick={() => importFileRef.current?.click()}
              disabled={importingStory}
              rippleColor="rgba(30, 24, 20, 0.12)"
              className="flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 border border-gray-700 bg-gray-950/75 hover:bg-gray-900 text-gray-100 text-xs sm:text-sm font-medium rounded-xl shadow-sm transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              title="导入整本作品"
            >
              {importingStory ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              <span className="hidden sm:inline">导入作品</span>
              <span className="sm:hidden">导入</span>
            </RippleButton>
            <RippleButton
              onClick={() => setShowNew(true)}
              className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 bg-[var(--ink)] hover:bg-[var(--ink-2)] whitespace-nowrap shrink-0
                         text-[var(--paper)] text-xs sm:text-sm font-semibold rounded-xl transition-colors"
            >
              <Plus size={16} />
              新建小说
            </RippleButton>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-20">
        <ShelfHero featured={featured} onContinue={onSelectStory} onNew={() => setShowNew(true)} />

        {/* 斜着穿过页面的墨色条带，把首屏和书架隔开 */}
        <div aria-hidden="true" className="relative -mx-[50vw] left-1/2 w-[200vw] max-w-none -rotate-[1.6deg] bg-[var(--ink)] py-2.5 mb-14 overflow-hidden">
          <div className="lv-marquee flex w-max gap-10 whitespace-nowrap text-[13px] font-medium tracking-[0.3em] text-[var(--paper)]">
            {Array.from({ length: 2 }, (_, k) => (
              <span key={k} className="flex gap-10">
                {['写小说', '拆分镜', '画漫画', '定角色', '垫参考图', '换封面', '写小说', '拆分镜', '画漫画', '定角色', '垫参考图', '换封面'].map((w, i) => (
                  <span key={i} className="flex items-center gap-10">
                    {w}
                    <span className="inline-block h-1.5 w-1.5 rotate-45 bg-[var(--accent)]" />
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>

        <div className="mb-7 flex items-end justify-between gap-4">
          <h2 className="font-brush text-[44px] leading-none text-[var(--ink)]">书架</h2>
          <span className="pb-1 text-sm text-[var(--muted)] tabular-nums">{stories.length} 部作品</span>
        </div>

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
            className="manga-draft-grid rounded-2xl border-[1.5px] border-dashed border-[color-mix(in_oklch,var(--ink)_28%,transparent)] flex flex-col items-center justify-center py-20 px-6 text-center"
          >
            <BookOpenText size={30} className="mb-4 text-[var(--ink-2)]" />
            <p className="text-lg font-semibold text-[var(--ink)] mb-1.5">书架上还没有书</p>
            <p className="text-sm text-[var(--muted)] mb-6 max-w-sm">先起个名字，写第一话，分镜和漫画会跟着出来。</p>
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
                {/* 封面：底下垫着两张纸，悬停时散开 */}
                <div className="lv-book rounded-xl">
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
                </div>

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
                      <span className="text-[11px] font-semibold tracking-[0.18em] text-[var(--accent)] tabular-nums">
                        VOL.{String(stories.length - index).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectStory(s)}
                        className="mt-1 text-left"
                      >
                        <h3 className="text-base sm:text-lg font-semibold leading-snug line-clamp-2 text-[var(--ink)] decoration-[var(--accent)] decoration-2 underline-offset-4 group-hover:underline">
                          {s.title}
                        </h3>
                      </button>
                      {s.description && (
                        <p className="mt-1 text-xs sm:text-sm text-[var(--muted)] line-clamp-2 leading-relaxed">{s.description}</p>
                      )}
                      <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[11px] text-[var(--muted)] tabular-nums">
                          {new Date(s.created_at).toLocaleDateString('zh-CN')}
                          {storyCharFlags[s.id] && ' · 角色卡'}
                          {storyRefFlags[s.id] && ' · 垫图'}
                        </span>
                        <div className="relative flex shrink-0 items-center gap-1" data-card-menu>
                          <button
                            type="button"
                            onClick={() => setOpenMenuStoryId((id) => (id === s.id ? null : s.id))}
                            className="lg:hidden inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--paper-2)] hover:text-[var(--ink)] transition-colors"
                            aria-label={`更多操作：${s.title}`}
                            title="更多操作"
                          >
                            <MoreHorizontal size={15} />
                          </button>
                          {openMenuStoryId === s.id && (
                            <div className="studio-modal absolute right-0 bottom-full mb-1.5 w-36 rounded-xl py-1 z-30 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuStoryId(null);
                                  handleCoverClick(s.id);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--paper-2)]"
                              >
                                <ImagePlus size={13} className="text-[var(--muted)]" />
                                更换封面
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuStoryId(null);
                                  openAssetGroupModal(s.id);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--paper-2)]"
                              >
                                <Users size={13} className="text-[var(--muted)]" />
                                角色卡与垫图
                              </button>
                              <button
                                type="button"
                                disabled={exportingStoryId === s.id}
                                onClick={() => {
                                  setOpenMenuStoryId(null);
                                  handleExport(s);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--paper-2)] disabled:opacity-40"
                              >
                                <Download size={13} className="text-[var(--muted)]" />
                                导出整本
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuStoryId(null);
                                  startEdit(s);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-left text-[var(--ink)] hover:bg-[var(--paper-2)]"
                              >
                                <Pencil size={13} className="text-[var(--muted)]" />
                                编辑信息
                              </button>
                              <div className="my-1 border-t border-[var(--rule)]" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuStoryId(null);
                                  handleDelete(s.id);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-left text-red-500 hover:bg-red-950/60"
                              >
                                <Trash2 size={13} />
                                删除作品
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectStory(s)}
                            className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
                          >
                            打开
                            <ChevronRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                          </button>
                        </div>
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
              <button
                type="button"
                onClick={() => setShowNew(true)}
                className="group manga-draft-grid aspect-[3/4] rounded-xl border-[1.5px] border-dashed border-[color-mix(in_oklch,var(--ink)_28%,transparent)] hover:border-[var(--accent)] flex flex-col items-center justify-center p-6 text-center transition-colors"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full border-[1.5px] border-[var(--ink)] text-[var(--ink)] transition-all duration-300 group-hover:rotate-90 group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-ink)]">
                  <Plus size={22} />
                </span>
                <span className="mt-3 text-sm font-semibold text-[var(--ink)]">新建小说</span>
                <span className="mt-1 text-[11px] text-[var(--muted)]">下一本从这里开始</span>
              </button>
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
