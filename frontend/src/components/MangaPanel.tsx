import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, ChevronDown, ChevronRight, Download, ImageIcon, Loader2, Sparkles, Pencil, RefreshCw, Check, X, ImagePlus, Trash2, Square, SkipForward, KeyRound, GripVertical, Undo2, BookOpen, Users } from 'lucide-react';
import {
  generateMangaStream,
  generateScenes,
  refineScenes,
  refineSingleScene,
  skipCurrentImage,
  cancelMangaGeneration,
  getScenes,
  updateScenes,
  regenerateImage,
  uploadMangaImage,
  getCharacters,
  saveCharacters,
  resetChapterCharacters,
  getChapterRefImages,
  deleteChapterRefImage,
  getChapterAssetGroup,
  setChapterAssetGroup,
  getColorMode,
  setColorMode,
  getImageCount,
  setImageCount,
  getImageDisplayMode,
  setImageDisplayMode,
  ALLOWED_IMAGE_COUNTS,
  mangaImageUrl,
  mangaThumbUrl,
  type Chapter,
  type MangaProgress,
  type ColorMode,
  type ImageDisplayMode,
  type RefSource,
  type RefImage,
  type CharacterSource,
  type AssetGroup,
  type SceneRevisionEntry,
} from '../api';
import { genStore } from '../genStore';
import { SakugaProgress } from './Sakuga';
import { Glass } from 'glisse';
import { BackdropControls } from './ChatBackdrop';
import { motion, AnimatePresence, Reorder, useDragControls } from 'motion/react';
import { ThinkingOrb } from 'thinking-orbs';
import { RippleButton } from './ui/RippleButton';
import { SpotlightPanel } from './ui/SpotlightPanel';
import { TextShimmer } from './ui/TextShimmer';
import { InkWash } from './ui/InkWash';
import { ImageCompare } from './ui/ImageCompare';
import { MangaReaderModal } from './MangaReaderModal';

interface Props {
  chapter: Chapter | null;
  storyTitle?: string;
  totalChapters?: number;
  hasPrevChapter?: boolean;
  hasNextChapter?: boolean;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  onChapterRefresh?: (chapterId: number) => void;
  /** 统一设置面板的开关，由右上角的设置按钮控制 */
  settingsOpen?: boolean;
  onSettingsOpenChange?: (open: boolean) => void;
  /** 从设置面板打开 API Key 设置 */
  onOpenApiKey?: () => void;
}

interface ImageItem {
  image_number: number;
  image_path: string;
  prompt: string;
}

type Phase = 'idle' | 'generating-scenes' | 'editing-scenes' | 'generating-images';
type SceneRevisionDraft = SceneRevisionEntry;
const DEFAULT_IMAGE_COUNT = 10;

/** 重新生成单张前留下的旧图，用来做新旧对比、需要时换回去 */
interface PreviousImage {
  blob: Blob;
  url: string;
}

const readBlobAsDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result || ''));
  reader.onerror = () => reject(new Error('读取图片失败'));
  reader.readAsDataURL(blob);
});

/** 新到的漫画格从模糊的灰墨里「显影」出来。图片下载完才开始，免得对着空白播动画。 */
const DEVELOP_FROM = { opacity: 0, filter: 'blur(14px) grayscale(1) contrast(1.6)', clipPath: 'circle(0% at 50% 50%)' };
const DEVELOP_TO = { opacity: 1, filter: 'blur(0px) grayscale(0) contrast(1)', clipPath: 'circle(75% at 50% 50%)' };

type DevelopImgProps = {
  fresh: boolean;
  ref?: React.Ref<HTMLImageElement>;
  src: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
};

function DevelopImg({ fresh, ...props }: DevelopImgProps) {
  const [loaded, setLoaded] = useState(false);
  if (!fresh) return <img {...props} />;
  return (
    <motion.img
      {...props}
      initial={DEVELOP_FROM}
      animate={loaded ? DEVELOP_TO : DEVELOP_FROM}
      transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      onLoad={() => setLoaded(true)}
    />
  );
}

/** 大图从缩略图所在位置放大出来：算出大图最终的大小和位置，再从缩略图的位置补间过去 */
type LightboxOrigin = { number: number; ratio: number; rect: DOMRect; thumbSrc: string };
const lightboxBox = (ratio: number) => {
  const width = Math.min(window.innerWidth * 0.9, window.innerHeight * 0.75 * ratio);
  return { width, height: width / ratio };
};
const flipFromRect = (rect: DOMRect, ratio: number) => {
  const { width } = lightboxBox(ratio);
  return {
    x: rect.left + rect.width / 2 - window.innerWidth / 2,
    y: rect.top + rect.height / 2 - window.innerHeight / 2,
    scale: rect.width / width,
    opacity: 1,
  };
};
const LIGHTBOX_SPRING = { type: 'spring', stiffness: 260, damping: 30, mass: 0.9 } as const;

/** 分镜脚本里可拖动排序的一条，只能按住左边的把手拖，免得和文字选择、按钮点击打架 */
function SortableScene({ value, disabled, children }: { value: number; disabled: boolean; children: React.ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={value}
      dragListener={false}
      dragControls={controls}
      className="relative rounded-lg border border-gray-800 bg-gray-900/60 overflow-hidden"
      whileDrag={{ scale: 1.02, boxShadow: '0 18px 36px -14px rgba(18,12,8,0.35)', zIndex: 5 }}
    >
      <div className="flex items-start gap-1 p-3 pl-1.5">
        <button
          type="button"
          aria-label="按住拖动调整顺序"
          title={disabled ? '编辑中不能拖动' : '按住拖动调整顺序'}
          disabled={disabled}
          onPointerDown={(e) => { if (!disabled) controls.start(e); }}
          className="shrink-0 mt-0.5 p-0.5 rounded text-gray-600 hover:text-gray-300 cursor-grab active:cursor-grabbing touch-none disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <GripVertical size={14} />
        </button>
        {children}
      </div>
    </Reorder.Item>
  );
}

export default function MangaPanel({
  chapter,
  storyTitle,
  totalChapters,
  hasPrevChapter,
  hasNextChapter,
  onPrevChapter,
  onNextChapter,
  onChapterRefresh,
  settingsOpen,
  onSettingsOpenChange,
  onOpenApiKey,
}: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [readerOpen, setReaderOpen] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: DEFAULT_IMAGE_COUNT });
  const [statusMsg, setStatusMsg] = useState('');
  const [images, setImages] = useState<ImageItem[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number>(-1);
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  const [skippedNumbers, setSkippedNumbers] = useState<Set<number>>(() => new Set());
  const [scenes, setScenes] = useState<string[]>([]);
  const [originalScenes, setOriginalScenes] = useState<string[]>([]);
  const [sceneRevisionHistory, setSceneRevisionHistory] = useState<SceneRevisionDraft[]>([]);
  const [refineModalOpen, setRefineModalOpen] = useState(false);
  const [refineInstruction, setRefineInstruction] = useState('');
  const [refineTargetIdx, setRefineTargetIdx] = useState<number | null>(null);
  const [expandedScenes, setExpandedScenes] = useState<Set<number>>(() => new Set());
  const [editingIdx, setEditingIdx] = useState<number>(-1);
  const [editText, setEditText] = useState('');
  const [savingScenes, setSavingScenes] = useState(false);
  const [scenesReordered, setScenesReordered] = useState(false);
  const [regenIdx, setRegenIdx] = useState<number>(-1);
  const [imageVersions, setImageVersions] = useState<Record<number, number>>({});
  // 这次打开页面后才生成出来的格子，只有它们播放显影动画
  const [freshNumbers, setFreshNumbers] = useState<Set<number>>(() => new Set());
  const [previousImages, setPreviousImages] = useState<Record<number, PreviousImage>>({});
  const [restoringNumber, setRestoringNumber] = useState(-1);
  // 从哪一格点开的大图：只有这一格做「从缩略图放大」的动画
  const [lightboxOrigin, setLightboxOrigin] = useState<LightboxOrigin | null>(null);
  // 关大图时缩回哪里：放大前的那张缩略图还在屏幕上就缩回去，否则淡出
  const [lightboxExit, setLightboxExit] = useState<Record<string, number>>({ opacity: 0, scale: 0.96 });
  const thumbRefs = useRef(new Map<number, HTMLImageElement>());
  // 分镜条目的稳定 key，拖动排序时用
  const [sceneKeys, setSceneKeys] = useState<number[]>([]);
  if (sceneKeys.length !== scenes.length) {
    setSceneKeys(scenes.map((_, i) => i));
  }
  const [charText, setCharText] = useState('');
  const [charSource, setCharSource] = useState<CharacterSource>('none');
  const [assetGroups, setAssetGroups] = useState<AssetGroup[]>([]);
  const [selectedAssetGroupId, setSelectedAssetGroupId] = useState<number | null>(null);
  const [assetGroupSaving, setAssetGroupSaving] = useState(false);
  const [charEditing, setCharEditing] = useState(false);
  const [charDraft, setCharDraft] = useState('');
  const [charSaving, setCharSaving] = useState(false);
  const [charExpanded, setCharExpanded] = useState(false);
  const [refImages, setRefImages] = useState<RefImage[]>([]);
  const [refSource, setRefSource] = useState<RefSource>('none');
  const [refMax, setRefMax] = useState(4);
  const [refUploading] = useState(false);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [innerSettingsOpen, setInnerSettingsOpen] = useState(false);
  const mangaSettingsOpen = settingsOpen ?? innerSettingsOpen;
  const setMangaSettingsOpen = (next: boolean) =>
    onSettingsOpenChange ? onSettingsOpenChange(next) : setInnerSettingsOpen(next);
  const [colorMode, setColorModeState] = useState<ColorMode>('bw');
  const [imageCount, setImageCountState] = useState(DEFAULT_IMAGE_COUNT);
  const [imageDisplayMode, setImageDisplayModeState] = useState<ImageDisplayMode>('thumbnail');
  const [imageDisplaySaving, setImageDisplaySaving] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const refFileRef = useRef<HTMLInputElement>(null);
  const panelUploadInputRef = useRef<HTMLInputElement>(null);
  const panelUploadNumberRef = useRef<number | null>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const previousImagesRef = useRef(previousImages);
  useEffect(() => { previousImagesRef.current = previousImages; }, [previousImages]);
  useEffect(() => () => {
    Object.values(previousImagesRef.current).forEach((p) => URL.revokeObjectURL(p.url));
  }, []);
  const chapterLoadRequestRef = useRef(0);
  const sceneAbortRef = useRef<AbortController | null>(null);
  const mangaAbortRef = useRef<Map<number, AbortController>>(new Map());
  const activeChapterIdRef = useRef<number | null>(chapter?.id ?? null);
  activeChapterIdRef.current = chapter?.id ?? null;

  // Subscribe to module-level generation store so we re-render when any chapter's gen state changes
  const [, setStoreTick] = useState(0);
  useEffect(() => genStore.subscribe(() => setStoreTick((t) => t + 1)), []);
  const liveGen = chapter ? genStore.get(chapter.id) : undefined;
  const isLiveGenerating = !!(liveGen && liveGen.active);

  // Reset state when chapter changes
  useEffect(() => {
    // Abort any in-flight scene generation when switching chapters
    sceneAbortRef.current?.abort();
    sceneAbortRef.current = null;
    const requestId = ++chapterLoadRequestRef.current;
    setImages([]);
    // Don't downgrade phase if there's an ongoing generation for this new chapter;
    // the derived `generating` flag below will reflect it via genStore.
    setPhase('idle');
    setProgress({ current: 0, total: DEFAULT_IMAGE_COUNT });
    setStatusMsg('');
    setErrorMsg('');
    setSkippedNumbers(new Set());
    setLightboxIdx(-1);
    setLightboxZoom(1);
    setScenes([]);
    setExpandedScenes(new Set());
    setEditingIdx(-1);
    setScenesReordered(false);
    setRegenIdx(-1);
    setImageVersions({});
    setFreshNumbers(new Set());
    setPreviousImages((prev) => {
      Object.values(prev).forEach((p) => URL.revokeObjectURL(p.url));
      return {};
    });
    setRestoringNumber(-1);
    setLightboxOrigin(null);
    setCharText('');
    setCharSource('none');
    setAssetGroups([]);
    setSelectedAssetGroupId(null);
    setAssetGroupSaving(false);
    setCharEditing(false);
    setCharExpanded(false);
    setRefImages([]);
    setRefSource('none');
    setRefModalOpen(false);
    setColorModeState('bw');
    setImageCountState(DEFAULT_IMAGE_COUNT);
    setImageDisplayModeState('thumbnail');
    setImageDisplaySaving(false);
    setShowColorMenu(false);
    // Load existing scenes and characters if available
    if (chapter) {
      getChapterAssetGroup(chapter.id).then((r) => {
        if (chapterLoadRequestRef.current !== requestId) return;
        setAssetGroups(r.groups);
        setSelectedAssetGroupId(r.selected_group_id ?? null);
      }).catch(() => {});
      getChapterRefImages(chapter.id).then((r) => {
        if (chapterLoadRequestRef.current !== requestId) return;
        setRefImages(r.images);
        setRefSource(r.source ?? (r.images.length ? 'chapter' : 'none'));
        setRefMax(r.max);
      }).catch(() => {});
      getColorMode(chapter.id).then((m) => {
        if (chapterLoadRequestRef.current === requestId) setColorModeState(m);
      }).catch(() => {});
      getImageCount(chapter.id).then((c) => {
        if (chapterLoadRequestRef.current === requestId) setImageCountState(c);
      }).catch(() => {});
      getImageDisplayMode(chapter.id).then((mode) => {
        if (chapterLoadRequestRef.current === requestId) setImageDisplayModeState(mode);
      }).catch(() => {});
      getScenes(chapter.id).then((s) => {
        if (chapterLoadRequestRef.current !== requestId) return;
        if (s.length > 0) {
          setScenes(s);
          setOriginalScenes(s);
          try {
            const saved = localStorage.getItem(`lorevista.sceneRevision.${chapter.id}`);
            if (saved) {
              const parsed = JSON.parse(saved) as { originalScenes?: string[]; history?: SceneRevisionDraft[] };
              if (Array.isArray(parsed.originalScenes) && parsed.originalScenes.length === s.length) {
                setOriginalScenes(parsed.originalScenes);
              }
              if (Array.isArray(parsed.history)) setSceneRevisionHistory(parsed.history);
            }
          } catch {
            setSceneRevisionHistory([]);
          }
          setPhase('editing-scenes');
        }
      }).catch(() => {});
      getCharacters(chapter.id).then((r) => {
        if (chapterLoadRequestRef.current !== requestId) return;
        setCharText(r.characters || '');
        setCharSource(r.source);
      }).catch(() => {});
    }
  }, [chapter?.id]);

  // Load existing images from chapter
  const existingImages: ImageItem[] =
    chapter?.images.map((img) => ({
      image_number: img.image_number,
      image_path: img.image_path,
      prompt: img.prompt || '',
    })) ?? [];

  // While generation is running for this chapter, prefer live images from the store
  const displayImages = isLiveGenerating
    ? liveGen!.images
    : images.length > 0
      ? images
      : existingImages;
  const imageByNumber = new Map(displayImages.map((img) => [img.image_number, img]));
  const imageIndexByNumber = new Map(displayImages.map((img, idx) => [img.image_number, idx]));
  const gallerySlots = scenes.length > 0
    ? scenes.map((scene, idx) => ({
      image_number: idx + 1,
      scene,
      img: imageByNumber.get(idx + 1),
    }))
    : displayImages.map((img) => ({
      image_number: img.image_number,
      scene: img.prompt || '',
      img,
    }));
  const allGalleryImagesReady = gallerySlots.length > 0 && gallerySlots.every(({ img }) => !!img);
  const lightboxImg = lightboxIdx >= 0 ? displayImages[lightboxIdx] : null;

  const refreshChapterAssetFallback = async (chapterId: number) => {
    const [chars, refs] = await Promise.all([getCharacters(chapterId), getChapterRefImages(chapterId)]);
    setCharText(chars.characters || '');
    setCharSource(chars.source);
    setRefImages(refs.images);
    setRefSource(refs.source ?? (refs.images.length ? 'chapter' : 'none'));
    setRefMax(refs.max);
  };

  const handleSelectAssetGroup = async (value: string) => {
    if (!chapter) return;
    const nextGroupId = value === '' ? null : Number(value);
    const previous = selectedAssetGroupId;
    setSelectedAssetGroupId(nextGroupId);
    setAssetGroupSaving(true);
    try {
      const result = await setChapterAssetGroup(chapter.id, nextGroupId);
      setAssetGroups(result.groups);
      setSelectedAssetGroupId(result.selected_group_id ?? null);
      await refreshChapterAssetFallback(chapter.id);
    } catch (err: any) {
      setSelectedAssetGroupId(previous);
      setErrorMsg(`切换设定组失败: ${err.message}`);
    } finally {
      setAssetGroupSaving(false);
    }
  };

  // ── Scene generation ──
  const persistSceneRevisionState = (chapterId: number, original: string[], history: SceneRevisionDraft[]) => {
    localStorage.setItem(`lorevista.sceneRevision.${chapterId}`, JSON.stringify({ originalScenes: original, history }));
  };

  const handleGenerateScenes = async () => {
    if (!chapter) return;
    if (!chapter.messages || chapter.messages.length === 0) {
      alert('请先在左侧进行对话');
      return;
    }
    if (scenes.length > 0) {
      setRefineInstruction('');
      setRefineTargetIdx(null);
      setRefineModalOpen(true);
      return;
    }
    setPhase('generating-scenes');
    setErrorMsg('');
    const controller = new AbortController();
    sceneAbortRef.current = controller;
    const requestId = chapterLoadRequestRef.current;
    try {
      const result = await generateScenes(chapter.id, controller.signal);
      if (chapterLoadRequestRef.current !== requestId) return;
      setScenes(result);
      setOriginalScenes(result);
      setSceneRevisionHistory([]);
      persistSceneRevisionState(chapter.id, result, []);
      setPhase('editing-scenes');
    } catch (err: any) {
      if (chapterLoadRequestRef.current !== requestId) return;
      if (err.name === 'AbortError') setPhase('idle');
      else {
        setErrorMsg(err.message);
        setPhase('idle');
      }
    } finally {
      if (sceneAbortRef.current === controller) {
        sceneAbortRef.current = null;
      }
    }
  };

  const openSingleSceneRefine = (idx: number) => {
    setRefineInstruction('');
    setRefineTargetIdx(idx);
    setRefineModalOpen(true);
  };

  const handleRefineScenes = async () => {
    if (!chapter) return;
    const instruction = refineInstruction.trim();
    if (!instruction) {
      setErrorMsg('请输入要如何修改分镜脚本');
      return;
    }
    const before = [...scenes];
    const original = originalScenes.length === scenes.length ? originalScenes : before;
    setPhase('generating-scenes');
    setErrorMsg('');
    setRefineModalOpen(false);
    try {
      const result = refineTargetIdx === null
        ? await refineScenes(chapter.id, {
          instruction,
          original_scenes: original,
          current_scenes: before,
          history: sceneRevisionHistory,
        })
        : (await refineSingleScene(chapter.id, refineTargetIdx + 1, {
          instruction,
          original_scenes: original,
          current_scenes: before,
          history: sceneRevisionHistory,
        })).scenes;
      setScenes(result);
      setOriginalScenes(original);
      const nextHistory = [...sceneRevisionHistory, {
        instruction: refineTargetIdx === null ? instruction : `第${refineTargetIdx + 1}页：${instruction}`,
        before,
        after: result,
      }];
      setSceneRevisionHistory(nextHistory);
      persistSceneRevisionState(chapter.id, original, nextHistory);
      setPhase('editing-scenes');
      setRefineInstruction('');
      setRefineTargetIdx(null);
    } catch (err: any) {
      setErrorMsg(err.message);
      setPhase('editing-scenes');
    }
  };

  const handleAbortScenes = () => {
    sceneAbortRef.current?.abort();
    sceneAbortRef.current = null;
  };

  // ── Scene editing ──
  const handleSceneEdit = (idx: number) => {
    setEditingIdx(idx);
    setEditText(scenes[idx]);
  };

  const handleSceneSave = (idx: number) => {
    const updated = [...scenes];
    updated[idx] = editText;
    setScenes(updated);
    setEditingIdx(-1);
  };

  const toggleSceneExpanded = (idx: number) => {
    setExpandedScenes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // 拖动排序：keys 记录每条原来在哪，按新顺序重排文字和展开状态
  const handleReorderScenes = (nextKeys: number[]) => {
    const fromIndex = nextKeys.map((k) => sceneKeys.indexOf(k));
    setScenes((prev) => fromIndex.map((i) => prev[i]));
    setExpandedScenes((prev) => new Set(fromIndex.flatMap((oldIdx, newIdx) => (prev.has(oldIdx) ? [newIdx] : []))));
    setSceneKeys(nextKeys);
    setScenesReordered(true);
  };

  const handleSaveAllScenes = async () => {
    if (!chapter) return;
    setSavingScenes(true);
    try {
      await updateScenes(chapter.id, scenes);
      setScenesReordered(false);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSavingScenes(false);
    }
  };

  // ── Single image regeneration ──
  const handleRegenImage = async (imageNumber: number) => {
    if (!chapter) return;
    const prompt = scenes[imageNumber - 1];
    if (!prompt) return;
    const targetId = chapter.id;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12 * 60 * 1000);
    setRegenIdx(imageNumber);
    setErrorMsg('');
    // 后端换图成功后会删掉旧文件，所以先在浏览器里留一份旧图做对比
    const oldItem = imageByNumber.get(imageNumber);
    let oldBlob: Blob | null = null;
    if (oldItem) {
      try {
        const res = await fetch(mangaImageUrl(oldItem.image_path, imageVersions[imageNumber]));
        if (res.ok) oldBlob = await res.blob();
      } catch {
        oldBlob = null; // 拿不到旧图只是没法对比，不影响重新生成
      }
    }
    try {
      // Save scenes first
      await updateScenes(targetId, scenes);
      const result = await regenerateImage(targetId, imageNumber, prompt, controller.signal);
      // Update in images list
      const newItem: ImageItem = {
        image_number: result.image_number,
        image_path: result.image_path,
        prompt: result.prompt,
      };
      if (activeChapterIdRef.current !== targetId) return;
      setImages((prev) => {
        const updated = prev.length > 0 ? [...prev] : [...existingImages];
        const idx = updated.findIndex((i) => i.image_number === imageNumber);
        if (idx >= 0) updated[idx] = newItem;
        else updated.push(newItem);
        return updated.sort((a, b) => a.image_number - b.image_number);
      });
      setImageVersions((prev) => ({ ...prev, [imageNumber]: Date.now() }));
      if (oldBlob) {
        const blob = oldBlob;
        setPreviousImages((prev) => {
          if (prev[imageNumber]) URL.revokeObjectURL(prev[imageNumber].url);
          return { ...prev, [imageNumber]: { blob, url: URL.createObjectURL(blob) } };
        });
      }
      onChapterRefresh?.(targetId);
    } catch (err: any) {
      if (activeChapterIdRef.current === targetId) {
        const message = err?.name === 'AbortError' ? '图片生成等待超时或连接中断，请刷新章节确认是否已经保存' : err.message;
        setErrorMsg(`第${imageNumber}张重新生成失败: ${message}`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (activeChapterIdRef.current === targetId) setRegenIdx(-1);
    }
  };

  const dropPreviousImage = (imageNumber: number) => {
    setPreviousImages((prev) => {
      if (!prev[imageNumber]) return prev;
      URL.revokeObjectURL(prev[imageNumber].url);
      const next = { ...prev };
      delete next[imageNumber];
      return next;
    });
  };

  // 新图不满意：把留着的旧图重新上传回这一格
  const handleRestorePreviousImage = async (imageNumber: number) => {
    if (!chapter) return;
    const previous = previousImages[imageNumber];
    if (!previous) return;
    const targetId = chapter.id;
    setRestoringNumber(imageNumber);
    try {
      const base64 = await readBlobAsDataUrl(previous.blob);
      const result = await uploadMangaImage(targetId, imageNumber, base64, scenes[imageNumber - 1] || '');
      if (activeChapterIdRef.current !== targetId) return;
      const restored: ImageItem = {
        image_number: result.image_number,
        image_path: result.image_path,
        prompt: result.prompt,
      };
      setImages((prev) => {
        const updated = prev.length > 0 ? [...prev] : [...existingImages];
        const idx = updated.findIndex((i) => i.image_number === imageNumber);
        if (idx >= 0) updated[idx] = restored;
        else updated.push(restored);
        return updated.sort((a, b) => a.image_number - b.image_number);
      });
      setImageVersions((prev) => ({ ...prev, [imageNumber]: Date.now() }));
      dropPreviousImage(imageNumber);
      setErrorMsg('');
      onChapterRefresh?.(targetId);
    } catch (err: any) {
      if (activeChapterIdRef.current === targetId) setErrorMsg(`第${imageNumber}张换回旧图失败: ${err.message}`);
    } finally {
      if (activeChapterIdRef.current === targetId) setRestoringNumber(-1);
    }
  };

  // ── Close color menu on outside click ──
  const handleUploadPanelClick = (imageNumber: number) => {
    panelUploadNumberRef.current = imageNumber;
    panelUploadInputRef.current?.click();
  };

  const handleUploadPanelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const imageNumber = panelUploadNumberRef.current;
    panelUploadNumberRef.current = null;
    if (!chapter || !file || !imageNumber) return;
    const targetId = chapter.id;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('请选择图片文件');
      return;
    }
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('读取图片失败'));
        reader.readAsDataURL(file);
      });
      const prompt = scenes[imageNumber - 1] || '';
      const result = await uploadMangaImage(targetId, imageNumber, base64, prompt);
      const newItem: ImageItem = {
        image_number: result.image_number,
        image_path: result.image_path,
        prompt: result.prompt,
      };
      if (activeChapterIdRef.current !== targetId) return;
      setImages((prev) => {
        const updated = prev.length > 0 ? [...prev] : [...existingImages];
        const idx = updated.findIndex((i) => i.image_number === imageNumber);
        if (idx >= 0) updated[idx] = newItem;
        else updated.push(newItem);
        return updated.sort((a, b) => a.image_number - b.image_number);
      });
      setImageVersions((prev) => ({ ...prev, [imageNumber]: Date.now() }));
      setErrorMsg('');
      onChapterRefresh?.(targetId);
    } catch (err: any) {
      setErrorMsg(`上传第 ${imageNumber} 张失败: ${err.message}`);
    }
  };

  useEffect(() => {
    if (!showColorMenu) return;
    const handler = (e: MouseEvent) => {
      if (colorMenuRef.current && !colorMenuRef.current.contains(e.target as Node)) {
        setShowColorMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showColorMenu]);

  // ── Color mode selection ──
  const handleSelectColorMode = async (mode: ColorMode) => {
    if (!chapter) return;
    setShowColorMenu(false);
    await setColorMode(chapter.id, mode);
    setColorModeState(mode);
  };

  // ── Image generation ──

  const handleGenerateImages = async () => {
    if (!chapter) return;
    // Already generating for this chapter — ignore
    if (genStore.get(chapter.id)?.active) return;
    // Save scenes first
    try {
      await updateScenes(chapter.id, scenes);
    } catch (err: any) {
      setErrorMsg(`保存分镜失败: ${err.message}`);
      return;
    }

    setImages([]);
    setErrorMsg('');
    setFreshNumbers(new Set());
    setPreviousImages((prev) => {
      Object.values(prev).forEach((p) => URL.revokeObjectURL(p.url));
      return {};
    });

    const targetId = chapter.id;
    const targetTotal = imageCount;
    genStore.start(targetId, targetTotal);
    const mergeLocalImage = (item: ImageItem) => {
      if (activeChapterIdRef.current !== targetId) return;
      setImages((prev) => prev
        .filter((existing) => existing.image_number !== item.image_number)
        .concat(item)
        .sort((a, b) => a.image_number - b.image_number));
    };

    const controller = generateMangaStream(targetId, (event: MangaProgress) => {
      switch (event.type) {
        case 'status':
          genStore.patch(targetId, { statusMsg: event.data.message });
          break;
        case 'progress':
          genStore.patch(targetId, {
            current: event.data.current,
            total: event.data.total,
            statusMsg: `正在生成第 ${event.data.current}/${event.data.total} 张漫画…`,
          });
          break;
        case 'image':
          const imageItem = {
            image_number: event.data.image_number,
            image_path: event.data.image_path,
            prompt: event.data.prompt,
          };
          genStore.pushImage(targetId, imageItem);
          mergeLocalImage(imageItem);
          if (activeChapterIdRef.current === targetId) {
            setFreshNumbers((prev) => new Set(prev).add(event.data.image_number));
            setSkippedNumbers((prev) => {
              const next = new Set(prev);
              next.delete(event.data.image_number);
              return next;
            });
          }
          // Terminal state is only set on 'done' / 'error' so skip/cancel/reconnect stay consistent.
          break;
        case 'skipped':
          genStore.markSkipped(targetId, event.data.image_number);
          if (activeChapterIdRef.current === targetId) {
            setSkippedNumbers((prev) => new Set(prev).add(event.data.image_number));
          }
          break;
        case 'done':
          mangaAbortRef.current.delete(targetId);
          {
            const doneState = genStore.get(targetId);
            if (activeChapterIdRef.current === targetId && doneState?.images.length) {
              setImages(doneState.images);
            }
            const cancelled = !!event.data?.cancelled;
            genStore.finish(targetId, cancelled ? '已中止生成' : undefined);
          }
          onChapterRefresh?.(targetId);
          setTimeout(() => genStore.clear(targetId), 800);
          break;
        case 'error':
          mangaAbortRef.current.delete(targetId);
          {
            const errorState = genStore.get(targetId);
            if (activeChapterIdRef.current === targetId && errorState?.images.length) {
              setImages(errorState.images);
            }
          }
          genStore.finish(targetId, event.data.error || '未知错误');
          onChapterRefresh?.(targetId);
          break;
      }
    });
    mangaAbortRef.current.set(targetId, controller);
  };

  const handleAbortManga = async () => {
    if (!chapter) return;
    const targetId = chapter.id;
    const state = genStore.get(targetId);
    // Ask server to stop first so Image2 is not left running after the UI disconnects.
    try {
      await cancelMangaGeneration(targetId);
    } catch (err: any) {
      console.warn('cancel manga generation failed:', err?.message || err);
    }
    mangaAbortRef.current.get(targetId)?.abort();
    mangaAbortRef.current.delete(targetId);
    if (state?.images.length) {
      setImages(state.images);
    }
    genStore.finish(targetId, '已中止生成');
    window.setTimeout(() => onChapterRefresh?.(targetId), 700);
  };

  // ── Lightbox keyboard/scroll navigation ──
  const handleSkipCurrentImage = async () => {
    if (!chapter || !liveGen?.active || !liveGen.current) return;
    const targetId = chapter.id;
    const imageNumber = liveGen.current;
    genStore.patch(targetId, {
      skipPendingNumber: imageNumber,
      statusMsg: `Skipping image ${imageNumber}...`,
    });
    try {
      await skipCurrentImage(targetId);
    } catch (err: any) {
      genStore.patch(targetId, {
        skipPendingNumber: null,
        errorMsg: err.message || 'Skip failed',
      });
    }
  };

  const handleLightboxNav = useCallback((dir: 'prev' | 'next') => {
    // 翻页后不再是「从缩略图放大」的那张，关闭时直接淡出
    setLightboxOrigin(null);
    setLightboxIdx((cur) => {
      if (dir === 'prev' && cur > 0) return cur - 1;
      if (dir === 'next' && cur < displayImages.length - 1) return cur + 1;
      return cur;
    });
  }, [displayImages.length]);

  const closeLightbox = useCallback(() => {
    // 放大前的那张缩略图如果还在屏幕上，就缩回到它现在的位置
    const origin = lightboxOrigin;
    const thumb = origin ? thumbRefs.current.get(origin.number) : undefined;
    const rect = thumb?.getBoundingClientRect();
    const visible = !!rect && rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
    setLightboxExit(origin && rect && visible
      ? { ...flipFromRect(rect, origin.ratio), opacity: 1 }
      : { opacity: 0, scale: 0.96 });
    setLightboxIdx(-1);
  }, [lightboxOrigin]);

  useEffect(() => {
    if (lightboxIdx < 0) return;
    setLightboxZoom(1);
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=' || e.key === '-')) {
        e.preventDefault();
        setLightboxZoom((zoom) => Math.min(4, Math.max(0.5, zoom + (e.key === '-' ? -0.25 : 0.25))));
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); handleLightboxNav('prev'); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); handleLightboxNav('next'); }
      if (e.key === 'Escape') closeLightbox();
    };
    const wheelHandler = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setLightboxZoom((zoom) => {
          const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          return Math.min(4, Math.max(0.5, zoom * factor));
        });
        return;
      }
      e.preventDefault();
      if (e.deltaY < 0) handleLightboxNav('prev');
      if (e.deltaY > 0) handleLightboxNav('next');
    };
    window.addEventListener('keydown', handler);
    const lb = lightboxRef.current;
    lb?.addEventListener('wheel', wheelHandler, { passive: false });
    return () => {
      window.removeEventListener('keydown', handler);
      lb?.removeEventListener('wheel', wheelHandler);
    };
  }, [lightboxIdx, handleLightboxNav, closeLightbox]);

  const generating = isLiveGenerating || phase === 'generating-images';

  // Tick every 1s while generating so the stall indicator re-renders.
  const [, setNowTick] = useState(0);
  useEffect(() => {
    if (!generating) return;
    const id = window.setInterval(() => setNowTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [generating]);

  const stallSeconds = isLiveGenerating && liveGen
    ? Math.max(0, Math.floor((Date.now() - liveGen.lastEventAt) / 1000))
    : 0;
  const isStalled = isLiveGenerating && stallSeconds >= 30;

  const liveProgress = isLiveGenerating
    ? { current: liveGen!.current, total: liveGen!.total }
    : progress;
  const liveStatusMsg = isLiveGenerating ? liveGen!.statusMsg : statusMsg;
  const liveErrorMsg = liveGen?.errorMsg || errorMsg;
  const liveSkippedNumbers = new Set([...(liveGen?.skippedNumbers ?? []), ...skippedNumbers]);
  const skipPendingNumber = liveGen?.skipPendingNumber ?? null;
  const hasImages = displayImages.length > 0;
  const canChangeImageCount = !generating && scenes.length === 0 && !hasImages;
  const activeImageCount = liveProgress.total || imageCount;

  return (
    <div className="flex flex-col h-full bg-gray-950/90">
      <input
        ref={panelUploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadPanelFile}
      />
      {/* Header */}
      <div className="px-3 md:px-5 py-2.5 border-b border-[color-mix(in_oklch,var(--ink)_12%,transparent)] flex items-center justify-between gap-2 studio-bar">
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink)]/55" />
          <h2 className="text-sm font-semibold text-[var(--ink)] tracking-wide">
            第 {chapter?.chapter_number ?? '–'} 话 · 漫画画板
          </h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {!generating && hasImages && (
            <RippleButton
              onClick={() => setReaderOpen(true)}
              rippleColor="rgba(30, 24, 20, 0.12)"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl
                         border border-[color-mix(in_oklch,var(--ink)_18%,transparent)] bg-[var(--paper)] hover:bg-[var(--paper-2)] text-[var(--ink)] transition-colors"
              title="全屏沉浸阅读本话漫画"
            >
              <BookOpen size={13} className="text-[var(--accent)]" />
              阅读模式
            </RippleButton>
          )}
          {!generating && (phase === 'idle' || phase === 'editing-scenes') && (
            <RippleButton
              onClick={handleGenerateScenes}
              disabled={!chapter || !chapter?.messages?.length}
              rippleColor={scenes.length > 0 ? 'rgba(30, 24, 20, 0.12)' : 'rgba(255, 250, 240, 0.35)'}
              className={
                scenes.length > 0
                  ? 'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[color-mix(in_oklch,var(--ink)_18%,transparent)] bg-[var(--paper)] hover:bg-[var(--paper-2)] text-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
                  : 'flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-deep)] text-[var(--accent-ink)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
              }
            >
              <RefreshCw size={13} />
              {scenes.length > 0 ? '重生成分镜' : '生成分镜'}
            </RippleButton>
          )}
          {!generating && phase === 'editing-scenes' && scenes.length > 0 && (
            <>
              {/* Color mode selector */}
              <div className="relative" ref={colorMenuRef}>
                <button
                  onClick={() => setShowColorMenu((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-[color-mix(in_oklch,var(--ink)_18%,transparent)] bg-[var(--paper)] hover:bg-[var(--paper-2)] text-[var(--ink)] transition-colors"
                >
                  {colorMode === 'color' ? (
                    <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500 shrink-0" />
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-white to-neutral-800 border border-[var(--ink)]/30 shrink-0" />
                  )}
                  {colorMode === 'color' ? '彩色' : '黑白'}
                  <ChevronDown size={11} className={`text-[var(--muted)] transition-transform ${showColorMenu ? 'rotate-180' : ''}`} />
                </button>
                {showColorMenu && (
                  <div className="absolute right-0 top-full mt-1.5 w-40 rounded-xl studio-modal z-50 overflow-hidden">
                    <button
                      onClick={() => handleSelectColorMode('bw')}
                      className={`w-full flex items-center gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-[var(--paper-2)]
                        ${colorMode === 'bw' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink)]'}`}
                    >
                      <span className="w-4 h-4 rounded border border-[var(--ink)]/30 bg-gradient-to-br from-white to-neutral-900 shrink-0" />
                      黑白漫画
                      {colorMode === 'bw' && <Check size={12} className="ml-auto text-[var(--accent)]" />}
                    </button>
                    <button
                      onClick={() => handleSelectColorMode('color')}
                      className={`w-full flex items-center gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-[var(--paper-2)]
                        ${colorMode === 'color' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--ink)]'}`}
                    >
                      <span className="w-4 h-4 rounded border border-[var(--ink)]/30 bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500 shrink-0" />
                      彩色漫画
                      {colorMode === 'color' && <Check size={12} className="ml-auto text-[var(--accent)]" />}
                    </button>
                  </div>
                )}
              </div>
              {/* Generate button — 唯一朱红主操作 */}
              <RippleButton
                onClick={handleGenerateImages}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl
                           bg-[var(--accent)] hover:bg-[var(--accent-deep)] text-[var(--accent-ink)] transition-colors"
              >
                <Sparkles size={13} />
                {existingImages.length > 0 && existingImages.length < imageCount ? '继续生成漫画' : '生成漫画'}
              </RippleButton>
            </>
          )}
          {phase === 'generating-scenes' && (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-950/70 px-3 py-1 text-xs">
                <ThinkingOrb state="shaping" size={20} theme="light" color="#c83e2b" />
                <TextShimmer>AI 构思分镜中…</TextShimmer>
              </span>
              <RippleButton
                onClick={handleAbortScenes}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl
                           bg-red-900/50 hover:bg-red-800 text-red-300 border border-red-700 transition-colors"
                title="停止生成分镜"
              >
                <Square size={11} />
                停止
              </RippleButton>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {generating && (
        <div className="px-5 py-4 border-b border-gray-800 bg-gray-900/50">
          <div className="flex items-center justify-between text-xs mb-3 gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-gray-300 font-medium truncate">{liveStatusMsg}</span>
              {isStalled && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/40 text-amber-300 text-[10px] font-medium whitespace-nowrap animate-pulse"
                  title="图片服务响应较慢，正在继续等待（上游可能在排队）"
                >
                  <Loader2 size={10} className="animate-spin" />
                  等待中 {stallSeconds}s
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleSkipCurrentImage}
                disabled={!isLiveGenerating || !liveProgress.current || skipPendingNumber === liveProgress.current}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md
                           bg-amber-900/50 hover:bg-amber-800 text-amber-200 border border-amber-700 transition-colors
                           disabled:opacity-40 disabled:cursor-not-allowed"
                title="跳过当前图片，继续生成下一张"
              >
                {skipPendingNumber === liveProgress.current ? <Loader2 size={10} className="animate-spin" /> : <SkipForward size={10} />}
                跳过此图
              </button>
              <button
                onClick={handleAbortManga}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md
                           bg-red-900/50 hover:bg-red-800 text-red-300 border border-red-700 transition-colors"
                title="停止生成漫画"
              >
                <Square size={10} />
                停止
              </button>
              <span className="text-[var(--accent)] font-mono font-bold tabular-nums">
                {Math.round((liveProgress.current / liveProgress.total) * 100)}%
              </span>
            </div>
          </div>
          <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden relative">
            <SakugaProgress
              value={liveProgress.current / liveProgress.total}
              label="漫画生成进度"
              className="w-full"
            />
          </div>
          <div className="flex justify-between mt-2 text-[10px] text-[var(--muted)] tabular-nums">
            {Array.from({ length: liveProgress.total }, (_, i) => (
              <span key={i} className={i < liveProgress.current ? 'text-[var(--accent)] font-semibold' : ''}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Error banner */}
      {liveErrorMsg && (
        <div className="mx-5 mt-3 px-4 py-3 rounded-lg bg-red-900/30 border border-red-800 text-red-300 text-sm flex items-start gap-2">
          <span className="shrink-0 mt-0.5">⚠</span>
          <div>
            <div className="font-medium mb-0.5">生成出错</div>
            <div className="text-xs text-red-400">{liveErrorMsg}</div>
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 overflow-y-auto px-4 md:px-5 py-4 manga-draft-grid">
        {/* Character profiles card */}
        {(phase === 'idle' || phase === 'editing-scenes') && (
          <SpotlightPanel className="mb-4 rounded-xl border border-[color-mix(in_oklch,var(--ink)_12%,transparent)] bg-[var(--paper)]/90 overflow-hidden">
            <button
              onClick={() => setCharExpanded((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold text-[var(--ink)] tracking-wide hover:bg-[var(--paper-2)]/70 transition-colors"
            >
              <span className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--paper-2)] text-[var(--ink-2)]">
                  <Users size={13} />
                </span>
                <span>角色外貌卡</span>
                {charText && charSource === 'story' && (
                  <span className="text-[11px] font-normal text-[var(--muted)]">· 继承自首页</span>
                )}
                {charText && charSource === 'asset_group' && (
                  <span className="text-[11px] font-normal text-[var(--muted)]">· 来自设定组</span>
                )}
                {charText && charSource === 'chapter' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    本话自定义
                  </span>
                )}
                {!charText && <span className="text-[11px] font-normal text-[var(--muted)]">未设定</span>}
              </span>
              <span className="rounded-lg p-1 text-[var(--muted)]">
                {charExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </span>
            </button>
            <AnimatePresence initial={false}>
              {charExpanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-3.5 pt-1 border-t border-gray-800/70">
                {charEditing ? (
                  <>
                    <textarea
                      value={charDraft}
                      onChange={(e) => setCharDraft(e.target.value)}
                      className="w-full bg-gray-800 text-xs text-gray-200 rounded p-2 resize-none outline-none border border-gray-700 focus:border-violet-500 leading-relaxed"
                      rows={12}
                      placeholder={`角色名：塞蕾娜\n性别：女\n发色与发型：银灰色长发...\n（粘贴完整角色卡）`}
                      autoFocus
                    />
                    <div className="flex justify-end gap-2 mt-2">
                      <button
                        onClick={() => setCharEditing(false)}
                        className="px-2 py-1 text-xs rounded text-gray-500 hover:text-gray-300 hover:bg-gray-700 transition-colors"
                      >取消</button>
                      <button
                        disabled={charSaving}
                        onClick={async () => {
                          if (!chapter) return;
                          setCharSaving(true);
                          try {
                            await saveCharacters(chapter.id, charDraft);
                            setCharText(charDraft);
                            setCharSource('chapter');
                            setCharEditing(false);
                          } catch (err: any) {
                            setErrorMsg(err.message);
                          } finally {
                            setCharSaving(false);
                          }
                        }}
                        className="px-3 py-1 text-xs rounded bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] disabled:opacity-40 transition-colors"
                      >{charSaving ? '保存中…' : '保存（本话覆盖）'}</button>
                    </div>
                  </>
                ) : charText ? (
                  <>
                    <pre className="text-xs text-gray-400 leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">{charText}</pre>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => { setCharDraft(charText); setCharEditing(true); }}
                        className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 transition-colors"
                      ><Pencil size={11} /> 编辑</button>
                      {charSource === 'chapter' && (
                        <button
                          onClick={async () => {
                            if (!chapter) return;
                            try {
                              await resetChapterCharacters(chapter.id);
                              const r = await getCharacters(chapter.id);
                              setCharText(r.characters || '');
                              setCharSource(r.source);
                            } catch (err: any) {
                              setErrorMsg(err.message);
                            }
                          }}
                          className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                        ><RefreshCw size={11} /> 恢复全局设定</button>
                      )}
                    </div>
                  </>
                ) : (
                  <button
                    onClick={() => { setCharDraft(''); setCharEditing(true); }}
                    className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
                  >+ 添加角色卡（粘贴 AI 生成的角色外貌描述）</button>
                )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </SpotlightPanel>
        )}

        {/* Scene-only editor (when no images yet) */}
        {scenes.length > 0 && displayImages.length === 0 && !generating && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
                分镜脚本（可编辑）
                <span className="ml-2 normal-case font-normal text-gray-600">按住左侧把手可拖动调整顺序</span>
              </h3>
              <div className="flex items-center gap-2">
                {scenesReordered && <span className="text-[11px] text-amber-400">顺序已调整，未保存</span>}
                <button
                  onClick={handleSaveAllScenes}
                  disabled={savingScenes}
                  className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
                >
                  {savingScenes ? '保存中…' : '保存修改'}
                </button>
              </div>
            </div>
            <Reorder.Group axis="y" values={sceneKeys} onReorder={handleReorderScenes} className="space-y-2">
              {scenes.map((scene, idx) => (
                <SortableScene key={sceneKeys[idx] ?? idx} value={sceneKeys[idx] ?? idx} disabled={editingIdx >= 0}>
                    <span className="shrink-0 w-6 h-6 flex items-center justify-center rounded bg-gray-800 text-[10px] text-gray-400 font-mono mt-0.5">
                      {idx + 1}
                    </span>
                    {editingIdx === idx ? (
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="flex-1 bg-gray-800 text-sm text-gray-200 rounded p-2 resize-none outline-none border border-gray-700 focus:border-violet-500"
                        rows={4}
                        autoFocus
                      />
                    ) : (
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs text-gray-400 leading-relaxed ${expandedScenes.has(idx) ? '' : 'line-clamp-2'}`}>
                          {scene}
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleSceneExpanded(idx)}
                          className="mt-1 text-xs text-violet-400 hover:text-violet-300 transition-colors"
                        >
                          {expandedScenes.has(idx) ? '收起' : '展开'}
                        </button>
                      </div>
                    )}
                    <div className="shrink-0 flex gap-1">
                      {editingIdx === idx ? (
                        <>
                          <button onClick={() => handleSceneSave(idx)} className="p-1 rounded hover:bg-gray-700 text-green-400 transition-colors"><Check size={14} /></button>
                          <button onClick={() => setEditingIdx(-1)} className="p-1 rounded hover:bg-gray-700 text-gray-500 transition-colors"><X size={14} /></button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => openSingleSceneRefine(idx)} className="p-1 rounded hover:bg-violet-900/70 text-violet-400 hover:text-violet-200 transition-colors" title="AI 修改此页"><Sparkles size={12} /></button>
                          <button onClick={() => handleSceneEdit(idx)} className="p-1 rounded hover:bg-gray-700 text-gray-600 hover:text-gray-300 transition-colors" title="手动编辑"><Pencil size={12} /></button>
                        </>
                      )}
                    </div>
                </SortableScene>
              ))}
            </Reorder.Group>
          </div>
        )}

        {/* Empty state */}
        {displayImages.length === 0 && !generating && scenes.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center justify-center min-h-[calc(100%-84px)] py-10 px-4"
          >
            <SpotlightPanel className="rounded-2xl border border-[color-mix(in_oklch,var(--ink)_14%,transparent)] bg-[var(--paper)]/95 p-8 max-w-sm w-full text-center shadow-sm">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--paper-2)] border border-[color-mix(in_oklch,var(--ink)_12%,transparent)]">
                <ThinkingOrb state="shaping" size={32} theme="light" color="#c83e2b" />
              </div>
              <h3 className="text-base font-serif-sc font-semibold text-[var(--ink)]">分镜画板已就绪</h3>
              <p className="mt-2 text-xs text-[var(--muted)] leading-relaxed">
                在左侧与 AI 完成对话或粘贴小说后，点击右上角「生成分镜」，系统将自动拆解镜头与画面描述。
              </p>
              {chapter && chapter.messages && chapter.messages.length > 0 && (
                <div className="mt-5 flex justify-center">
                  <RippleButton
                    onClick={handleGenerateScenes}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-deep)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-colors"
                  >
                    <Sparkles size={13} />
                    立即生成本话分镜
                  </RippleButton>
                </div>
              )}
            </SpotlightPanel>
          </motion.div>
        )}

        {/* Images gallery with inline scene editor */}
        <div className="space-y-6">
          {gallerySlots.map(({ image_number, scene, img }) => {
            const sceneIdx = image_number - 1;
            const isEditing = editingIdx === sceneIdx;
            const isRegenerating = regenIdx === image_number;
            const isCurrentGenerating = generating && liveProgress.current === image_number && !img;
            const isSkipped = liveSkippedNumbers.has(image_number) && !img;
            const canRegenerateImage = !generating && allGalleryImagesReady && !isRegenerating && regenIdx < 0;
            const previous = previousImages[image_number];
            const regenerateTitle = generating
              ? '全部图片生成完成后可重新生成'
              : allGalleryImagesReady
                ? '重新生成此图'
                : '图片尚未全部生成，完成后可重新生成';
            return (
              <div key={image_number} className="group">
                {img && previous ? (
                <div className="relative rounded-none overflow-hidden border border-violet-600/50 bg-gray-900">
                  <ImageCompare
                    before={previous.url}
                    after={mangaImageUrl(img.image_path, imageVersions[image_number])}
                    alt={`Panel ${image_number}`}
                  />
                  <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/70 rounded text-[10px] text-gray-300 font-mono pointer-events-none">
                    {image_number}/{imageCount} · 拖动竖线对比新旧
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-gray-800 bg-gray-950/90 px-3 py-2">
                    <span className="mr-auto text-[11px] text-gray-500">重新生成完成，留哪一张？</span>
                    <button
                      type="button"
                      onClick={() => void handleRestorePreviousImage(image_number)}
                      disabled={restoringNumber === image_number}
                      className="flex items-center gap-1 rounded-md border border-gray-700 bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-300 hover:bg-gray-800 transition-colors disabled:opacity-40"
                    >
                      {restoringNumber === image_number ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />}
                      换回旧图
                    </button>
                    <button
                      type="button"
                      onClick={() => dropPreviousImage(image_number)}
                      disabled={restoringNumber === image_number}
                      className="flex items-center gap-1 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-semibold text-[oklch(97%_0.02_85)] hover:bg-violet-700 transition-colors disabled:opacity-40"
                    >
                      <Check size={12} />
                      保留新图
                    </button>
                  </div>
                </div>
                ) : img ? (
                <div
                  className="relative rounded-none overflow-hidden border border-gray-800 bg-gray-900 cursor-pointer
                             hover:border-gray-600 transition-colors"
                  onClick={() => {
                    const idx = imageIndexByNumber.get(image_number);
                    if (idx === undefined) return;
                    const thumb = thumbRefs.current.get(image_number);
                    const ratio = thumb && thumb.naturalWidth > 0 ? thumb.naturalWidth / thumb.naturalHeight : 0;
                    setLightboxOrigin(thumb && ratio > 0
                      ? { number: image_number, ratio, rect: thumb.getBoundingClientRect(), thumbSrc: thumb.currentSrc }
                      : null);
                    setLightboxIdx(idx);
                  }}
                >
                  <DevelopImg
                    key={img.image_path}
                    fresh={freshNumbers.has(image_number)}
                    ref={(el: HTMLImageElement | null) => {
                      if (el) thumbRefs.current.set(image_number, el);
                      else thumbRefs.current.delete(image_number);
                    }}
                    src={(imageDisplayMode === 'original'
                      ? mangaImageUrl(img.image_path, isRegenerating ? Date.now() : imageVersions[image_number])
                      : mangaThumbUrl(img.image_path, 1280, isRegenerating ? Date.now() : imageVersions[image_number]))!}
                    alt={`Panel ${image_number}`}
                    className={`w-full object-contain ${isRegenerating ? 'opacity-30' : ''}`}
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/70 rounded text-[10px] text-gray-300 font-mono">
                    {image_number}/{imageCount}
                  </div>
                  {scenes[image_number - 1] && !isRegenerating && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!canRegenerateImage) return;
                        handleRegenImage(image_number);
                      }}
                      disabled={!canRegenerateImage}
                      className={`absolute top-3 right-3 z-10 p-1.5 rounded-md transition-colors ${
                        canRegenerateImage
                          ? 'bg-black/70 hover:bg-amber-500 text-white hover:text-gray-950'
                          : 'bg-black/45 text-gray-500 cursor-not-allowed opacity-70'
                      }`}
                      title={regenerateTitle}
                      aria-label={regenerateTitle}
                    >
                      <RefreshCw size={12} />
                    </button>
                  )}
                  {isRegenerating && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 size={32} className="animate-spin text-amber-400" />
                        <span className="text-sm text-gray-300">重新生成中…</span>
                      </div>
                    </div>
                  )}
                  {!isRegenerating && (
                    <div className="pointer-events-none absolute inset-0 bg-black/0 hover:bg-black/10 transition-colors flex items-center justify-center opacity-0 hover:opacity-100">
                      <span className="bg-black/60 text-white text-xs px-3 py-1 rounded-full">点击放大</span>
                    </div>
                  )}
                </div>
                ) : (
                <div className="relative rounded-none overflow-hidden border border-dashed border-gray-800 bg-gray-900/45 h-64 flex items-center justify-center">
                  {generating && !isSkipped && <InkWash active={isCurrentGenerating} />}
                  <div className="absolute top-3 left-3 px-2 py-0.5 bg-black/50 rounded text-[10px] text-gray-400 font-mono">
                    {image_number}/{imageCount}
                  </div>
                  <div className={`relative flex flex-col items-center gap-2 ${isSkipped ? 'text-amber-400' : 'text-gray-600'}`}>
                    {isCurrentGenerating ? (
                      <ThinkingOrb state="working" size={32} theme="light" color="#c83e2b" />
                    ) : isSkipped ? (
                      <SkipForward size={24} />
                    ) : generating ? (
                      <ThinkingOrb state="breathing" size={20} theme="light" color="#786b60" />
                    ) : (
                      <ImageIcon size={28} strokeWidth={1.5} />
                    )}
                    <span className="text-xs">
                      {isCurrentGenerating
                        ? <TextShimmer>正在绘制本格漫画…</TextShimmer>
                        : isSkipped
                          ? '已跳过，可稍后重新生成'
                          : generating
                            ? '排队等待绘制…'
                            : '未生成'}
                    </span>
                    {isCurrentGenerating && (
                      <button
                        onClick={handleSkipCurrentImage}
                        disabled={skipPendingNumber === image_number}
                        className="mt-1 flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md
                                   bg-amber-600 hover:bg-amber-500 text-gray-950 transition-colors
                                   disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {skipPendingNumber === image_number ? <Loader2 size={12} className="animate-spin" /> : <SkipForward size={12} />}
                        跳过此图
                      </button>
                    )}
                    {!generating && !isCurrentGenerating && (
                      <button
                        type="button"
                        onClick={() => handleUploadPanelClick(image_number)}
                        className="mt-1 flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md
                                   bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors border border-gray-700"
                        title="上传已经生成好的图片到这一格"
                      >
                        <ImagePlus size={12} />
                        上传已有图
                      </button>
                    )}
                  </div>
                </div>
                )}
                {scene && (
                  <div className="mt-2 rounded-lg border border-gray-800 bg-gray-900/40 p-2.5">
                    <div className="flex items-start gap-2">
                      {isEditing ? (
                        <textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="flex-1 bg-gray-800 text-xs text-gray-200 rounded p-2 resize-none outline-none border border-gray-700 focus:border-violet-500 leading-relaxed"
                          rows={3}
                          autoFocus
                        />
                      ) : (
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs text-gray-500 leading-relaxed ${expandedScenes.has(sceneIdx) ? '' : 'line-clamp-2'}`}>
                            {scene}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleSceneExpanded(sceneIdx)}
                            className="mt-1 text-xs text-violet-400 hover:text-violet-300 transition-colors"
                          >
                            {expandedScenes.has(sceneIdx) ? '收起' : '展开'}
                          </button>
                        </div>
                      )}
                      <div className="shrink-0 flex items-center gap-1">
                        {isEditing ? (
                          <>
                            <button onClick={() => handleSceneSave(sceneIdx)} className="p-1 rounded hover:bg-gray-700 text-green-400 transition-colors" title="保存"><Check size={13} /></button>
                            <button onClick={() => setEditingIdx(-1)} className="p-1 rounded hover:bg-gray-700 text-gray-500 transition-colors" title="取消"><X size={13} /></button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => openSingleSceneRefine(sceneIdx)} className="p-1 rounded hover:bg-violet-900/70 text-violet-400 hover:text-violet-200 transition-colors" title="AI 修改此页"><Sparkles size={12} /></button>
                            <button onClick={() => handleSceneEdit(sceneIdx)} className="p-1 rounded hover:bg-gray-700 text-gray-600 hover:text-gray-300 transition-colors" title="手动编辑"><Pencil size={12} /></button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Loading placeholders */}
        {generating && scenes.length === 0 && displayImages.length < activeImageCount && (
          <div className="mt-6 space-y-6">
            {Array.from({ length: Math.max(activeImageCount - displayImages.length, 0) }, (_, i) => (
              <div
                key={`placeholder-${i}`}
                className="relative overflow-hidden rounded-none border border-gray-800 bg-gray-900/50 h-64 flex items-center justify-center"
              >
                <InkWash active={false} />
                <div className="relative flex flex-col items-center gap-2 text-gray-700">
                  <Loader2 size={24} className="animate-spin" />
                  <span className="text-xs">等待生成…</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox with scroll navigation */}
      <AnimatePresence custom={lightboxExit}>
      {lightboxImg && (
        <motion.div
          key="lightbox"
          ref={lightboxRef}
          initial={{ backgroundColor: 'rgba(0,0,0,0)' }}
          animate={{ backgroundColor: 'rgba(0,0,0,0.95)' }}
          exit={{ backgroundColor: 'rgba(0,0,0,0)', transition: { duration: 0.28 } }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center cursor-pointer select-none"
          onClick={closeLightbox}
        >
          {/* Close */}
          <Glass
            variant="clear"
            interactive
            className="absolute top-4 right-4 p-2 text-white z-10"
            style={{ borderRadius: '50%' }}
            onClick={(e) => { e.stopPropagation(); closeLightbox(); }}
            role="button"
            tabIndex={0}
            aria-label="关闭"
          >
            <X size={24} />
          </Glass>
          {/* Counter and zoom status */}
          <div className="absolute top-4 left-4 flex items-center gap-2 z-10 pointer-events-none">
            <Glass variant="clear" className="px-3 py-1 text-sm text-white font-mono" style={{ borderRadius: 999 }}>
              {lightboxImg.image_number} / {imageCount}
            </Glass>
            <Glass variant="clear" className="px-3 py-1 text-xs text-gray-200 font-mono" style={{ borderRadius: 999 }}>
              {Math.round(lightboxZoom * 100)}%
            </Glass>
          </div>
          {/* Nav up */}
          {lightboxIdx > 0 && (
            <Glass
              variant="clear"
              interactive
              className="absolute top-16 left-1/2 -translate-x-1/2 p-2 text-white z-10"
              style={{ borderRadius: '50%' }}
              onClick={(e) => { e.stopPropagation(); handleLightboxNav('prev'); }}
              role="button"
              tabIndex={0}
              aria-label="上一张"
            >
              <ChevronUp size={20} />
            </Glass>
          )}
          {/* Image：从缩略图位置放大出来；翻页后的图直接淡入 */}
          {lightboxOrigin && lightboxOrigin.number === lightboxImg.image_number ? (
            <motion.div
              key={`origin-${lightboxImg.image_number}`}
              custom={lightboxExit}
              variants={{ exit: (target: Record<string, number>) => ({ ...target, transition: LIGHTBOX_SPRING }) }}
              initial={flipFromRect(lightboxOrigin.rect, lightboxOrigin.ratio)}
              animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
              exit="exit"
              transition={LIGHTBOX_SPRING}
              style={lightboxBox(lightboxOrigin.ratio)}
              className="relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="h-full w-full transition-transform duration-100"
                style={{ transform: `scale(${lightboxZoom})` }}
              >
                {/* 先用已经加载好的缩略图垫底，原图到了盖上去，放大过程中不会是空白 */}
                <img
                  src={lightboxOrigin.thumbSrc || undefined}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full object-contain rounded-lg"
                />
                <img
                  src={mangaImageUrl(lightboxImg.image_path, imageVersions[lightboxImg.image_number])}
                  alt={`Panel ${lightboxImg.image_number}`}
                  className="absolute inset-0 h-full w-full object-contain rounded-lg"
                />
              </div>
            </motion.div>
          ) : (
            <motion.img
              key={`nav-${lightboxImg.image_number}`}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: lightboxZoom }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ opacity: { duration: 0.22 }, scale: { duration: 0.1 } }}
              src={mangaImageUrl(lightboxImg.image_path, imageVersions[lightboxImg.image_number])}
              alt={`Panel ${lightboxImg.image_number}`}
              className="max-w-[90%] max-h-[75vh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          )}
          {/* Nav down */}
          {lightboxIdx < displayImages.length - 1 && (
            <Glass
              variant="clear"
              interactive
              className="absolute bottom-16 left-1/2 -translate-x-1/2 p-2 text-white z-10"
              style={{ borderRadius: '50%' }}
              onClick={(e) => { e.stopPropagation(); handleLightboxNav('next'); }}
              role="button"
              tabIndex={0}
              aria-label="下一张"
            >
              <ChevronDown size={20} />
            </Glass>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {/* Reference images management modal */}
      {/* 漫画设置：原来散在面板顶部的那排控件 */}
      {mangaSettingsOpen && createPortal((
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          onClick={() => setMangaSettingsOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md max-h-[85vh] flex flex-col studio-modal rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold text-gray-100">设置</h3>
              <button
                onClick={() => setMangaSettingsOpen(false)}
                className="p-1.5 text-gray-500 hover:text-gray-100 transition-colors"
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto px-5 py-5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">模型服务</label>
                <button
                  onClick={() => {
                    setMangaSettingsOpen(false);
                    onOpenApiKey?.();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg
                             bg-gray-800 hover:bg-gray-700 text-gray-200 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <KeyRound size={14} />
                    API Key 设置
                  </span>
                  <ChevronRight size={14} className="text-gray-500" />
                </button>
                <p className="text-[11px] text-gray-500">对话模型和图片生成服务的密钥</p>
              </div>

              {assetGroups.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-300">设定组</label>
                  <select
                    value={selectedAssetGroupId ?? ''}
                    onChange={(e) => handleSelectAssetGroup(e.target.value)}
                    disabled={!chapter || generating || assetGroupSaving}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-gray-800 text-gray-100 border border-gray-700 outline-none focus:border-violet-500 disabled:opacity-50"
                  >
                    {assetGroups.map((group) => (
                      <option key={group.id ?? 'default'} value={group.id ?? ''}>
                        {group.is_default ? '默认组' : group.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-500">本话继承的角色卡和垫图组</p>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">垫图</label>
                <button
                  onClick={() => {
                    setMangaSettingsOpen(false);
                    setRefModalOpen(true);
                  }}
                  disabled={!chapter}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-40 ${
                    refImages.length > 0
                      ? 'bg-emerald-900/50 hover:bg-emerald-800 text-emerald-300 border border-emerald-700'
                      : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                  }`}
                >
                  <ImagePlus size={14} />
                  {refImages.length > 0
                    ? refSource === 'story' || refSource === 'asset_group'
                      ? `全局垫图 ${refImages.length} 张`
                      : `已设置 ${refImages.length} 张`
                    : '上传垫图参考'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">生成张数</label>
                <select
                  value={imageCount}
                  onChange={async (e) => {
                    const count = Number(e.target.value);
                    const previous = imageCount;
                    setImageCountState(count);
                    if (chapter) {
                      try {
                        await setImageCount(chapter.id, count);
                      } catch (err: any) {
                        setImageCountState(previous);
                        setErrorMsg(`保存生成张数失败: ${err.message}`);
                      }
                    }
                  }}
                  disabled={!canChangeImageCount}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-gray-800 text-gray-100 border border-gray-700 outline-none focus:border-violet-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {ALLOWED_IMAGE_COUNTS.map((n) => (
                    <option key={n} value={n}>{n} 张</option>
                  ))}
                </select>
                {canChangeImageCount ? null : (
                  <p className="text-[11px] text-gray-500">已有分镜或图片时不能修改</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">显示清晰度</label>
                <select
                  value={imageDisplayMode}
                  onChange={async (e) => {
                    if (!chapter) return;
                    const mode = e.target.value as ImageDisplayMode;
                    const previous = imageDisplayMode;
                    setImageDisplayModeState(mode);
                    setImageDisplaySaving(true);
                    try {
                      await setImageDisplayMode(chapter.id, mode);
                    } catch (err: any) {
                      setImageDisplayModeState(previous);
                      setErrorMsg(`保存展示清晰度失败: ${err.message}`);
                    } finally {
                      setImageDisplaySaving(false);
                    }
                  }}
                  disabled={imageDisplaySaving}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-gray-800 text-gray-100 border border-gray-700 outline-none focus:border-violet-500 disabled:opacity-50"
                >
                  <option value="thumbnail">缩略图展示</option>
                  <option value="original">原图展示</option>
                </select>
                <p className="text-[11px] text-gray-500">缩略图加载更快，原图更清晰但更耗流量</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-300">下载本话漫画</label>
                <button
                  onClick={() => {
                    displayImages.forEach((img) => {
                      const a = document.createElement('a');
                      a.href = mangaImageUrl(img.image_path);
                      a.download = `panel_${img.image_number.toString().padStart(2, '0')}.png`;
                      a.click();
                    });
                  }}
                  disabled={!hasImages}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg
                             bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors disabled:opacity-40"
                >
                  <Download size={14} />
                  {hasImages ? `下载全部 ${displayImages.length} 张` : '还没有图片'}
                </button>
              </div>

              <div className="space-y-1.5 border-t border-gray-800 pt-4">
                <label className="text-xs font-medium text-gray-300">聊天背景</label>
                <BackdropControls />
              </div>
            </div>
          </motion.div>
        </div>
      ), document.body)}

      {refineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setRefineModalOpen(false)}>
          <div className="w-full max-w-xl bg-gray-900 border border-gray-800 rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold text-gray-200">修改分镜脚本</h3>
              <button onClick={() => setRefineModalOpen(false)} className="p-1 text-gray-500 hover:text-gray-100 rounded transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <textarea
                value={refineInstruction}
                onChange={(e) => setRefineInstruction(e.target.value)}
                placeholder="例如：动作需要更加细腻，增加角色微表情，让打斗节奏更紧张"
                className="w-full h-32 bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-violet-600 resize-none"
                autoFocus
              />
              {sceneRevisionHistory.length > 0 && (
                <p className="text-xs text-gray-500">已包含 {sceneRevisionHistory.length} 轮修改记录，DeepSeek 会一起参考。</p>
              )}
            </div>
            <div className="px-5 py-4 border-t border-gray-800 flex justify-end gap-2">
              <button onClick={() => setRefineModalOpen(false)} className="px-3 py-1.5 text-xs rounded-md bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors">取消</button>
              <button onClick={handleRefineScenes} disabled={!refineInstruction.trim()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <Sparkles size={13} /> 开始修改
              </button>
            </div>
          </div>
        </div>
      )}
      {refModalOpen && createPortal((
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setRefModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-gray-900 border border-gray-800 rounded-xl shadow-2xl max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <ImagePlus size={16} className="text-emerald-400" />
                <h3 className="text-sm font-semibold text-gray-200">垫图管理</h3>
                <span className="text-xs text-gray-500">
                  {refImages.length}/{refMax} 张
                  {(refSource === 'story' || refSource === 'asset_group') && refImages.length > 0 && (
                    <span className="ml-2 text-blue-400">· 继承自全局</span>
                  )}
                </span>
              </div>
              <button
                onClick={() => setRefModalOpen(false)}
                className="p-1 text-gray-500 hover:text-gray-100 rounded transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                {'上传角色参考图，AI 生成漫画时会保持人物外貌一致性。'}
                {(refSource === 'story' || refSource === 'asset_group') && refImages.length > 0 && (
                  <> 当前显示首页设置的全局垫图；上传新图将创建本话专属垫图覆盖全局。</>
                )}
              </p>
              {refImages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-gray-600 text-sm gap-2 border border-dashed border-gray-800 rounded-lg">
                  <ImagePlus size={32} className="opacity-50" />
                  <span>还没有垫图，点击下方按钮上传</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {refImages.map((img) => (
                    <div
                      key={img.filename}
                      className="relative group aspect-square rounded-lg overflow-hidden border border-gray-800 bg-gray-950"
                    >
                      <img
                        src={mangaThumbUrl(img.image_path, 480, img.filename)!}
                        alt={img.filename}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-between p-2 pointer-events-none">
                        <span className="text-[10px] text-white/80 bg-black/60 px-1.5 py-0.5 rounded">
                          {img.size_kb} KB
                        </span>
                      </div>
                      {refSource === 'chapter' && chapter && (
                        <button
                          onClick={async () => {
                            try {
                              const r = await deleteChapterRefImage(chapter.id, img.filename);
                              setRefImages(r.images);
                              setRefSource(r.source ?? (r.images.length ? 'chapter' : 'none'));
                              setRefMax(r.max);
                              if (r.images.length === 0) {
                                // After deleting last chapter ref, reload to pick up story fallback
                                const next = await getChapterRefImages(chapter.id);
                                setRefImages(next.images);
                                setRefSource(next.source ?? (next.images.length ? 'chapter' : 'none'));
                              }
                            } catch (err: any) {
                              setErrorMsg(`删除垫图失败: ${err.message}`);
                            }
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-md bg-red-600 hover:bg-red-500 text-[oklch(97%_0.02_85)] shadow-lg transition-colors"
                          title="删除"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-gray-800 flex items-center justify-between gap-2">
              <span className="text-xs text-gray-500">
                {refSource === 'chapter'
                  ? '本话自定义垫图（覆盖全局）'
                  : refSource === 'story' || refSource === 'asset_group'
                    ? '当前显示全局垫图'
                    : '尚未上传垫图'}
              </span>
              <button
                onClick={() => refFileRef.current?.click()}
                disabled={!chapter || refUploading || refImages.length >= refMax && refSource === 'chapter'}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md
                           bg-violet-600 hover:bg-violet-500 text-[oklch(97%_0.02_85)]
                           disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title={
                  refImages.length >= refMax && refSource === 'chapter'
                      ? `已达上限 ${refMax} 张`
                      : '上传一张垫图'
                }
              >
                {refUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}
                {(refSource === 'story' || refSource === 'asset_group') && refImages.length > 0 ? '上传本话垫图（覆盖全局）' : '添加垫图'}
              </button>
            </div>
          </div>
        </div>
      ), document.body)}

      <MangaReaderModal
        open={readerOpen}
        onClose={() => setReaderOpen(false)}
        storyTitle={storyTitle}
        chapterNumber={chapter?.chapter_number}
        totalChapters={totalChapters}
        hasPrevChapter={hasPrevChapter}
        hasNextChapter={hasNextChapter}
        onPrevChapter={onPrevChapter}
        onNextChapter={onNextChapter}
        images={displayImages}
        imageVersions={imageVersions}
      />
    </div>
  );
}
