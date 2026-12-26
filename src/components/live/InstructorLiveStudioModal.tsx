"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  BookmarkPlus,
  BookOpen,
  Brush,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Crop,
  Eye,
  EyeOff,
  GripVertical,
  History,
  ListChecks,
  Loader2,
  Lock,
  MapPin,
  MessageSquareText,
  Monitor,
  MonitorOff,
  Pencil,
  Play,
  Plus,
  Puzzle,
  Save,
  Square,
  Star,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type {
  DragDropConfig,
  LiveActivity,
  LiveActivityResponse,
  LiveActivityType,
  QuestionBankItem,
  Section,
} from "@/types/wallplus";
import {
  createDefaultDragDropConfig,
  DragDropQuestionEditor,
} from "./DragDropQuestionEditor";
import { getWallService } from "@/lib/data/wall-service";
import { getFirebaseAuth } from "@/lib/firebase";
import {
  computeActivitySummary,
  DEFAULT_OPTION_LETTERS,
  formatActivityArchiveBody,
  LIVE_ACTIVITY_META,
} from "@/lib/live-analytics";
import { ActivityResultsView } from "./ActivityResultsView";

interface InstructorLiveStudioModalProps {
  open: boolean;
  onClose: () => void;
  wallId: string;
  instructorUid: string;
  instructorName: string;
  participantCount: number;
  sections: Section[];
  activities: LiveActivity[];
  /** Persistent screen capture MediaStream held by WallBoardPage so teacher only authorizes ONCE per class! */
  screenStream: MediaStream | null;
  onConnectScreen: () => Promise<MediaStream | null>;
  onDisconnectScreen: () => void;
}

const TYPE_CARDS: Array<{
  type: LiveActivityType;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { type: "poll", icon: BarChart3, accent: "text-indigo-600 bg-indigo-50 border-indigo-200" },
  { type: "choice", icon: ListChecks, accent: "text-violet-600 bg-violet-50 border-violet-200" },
  { type: "short_answer", icon: MessageSquareText, accent: "text-sky-600 bg-sky-50 border-sky-200" },
  { type: "rating", icon: Star, accent: "text-amber-600 bg-amber-50 border-amber-200" },
  { type: "hotspot", icon: MapPin, accent: "text-rose-600 bg-rose-50 border-rose-200" },
  { type: "handwriting", icon: Brush, accent: "text-emerald-600 bg-emerald-50 border-emerald-200" },
  { type: "ordering", icon: ArrowUpDown, accent: "text-teal-600 bg-teal-50 border-teal-200" },
  { type: "drag_drop", icon: Puzzle, accent: "text-fuchsia-600 bg-fuchsia-50 border-fuchsia-200" },
];

const DEFAULT_ORDERING_ITEMS = ["步驟 1", "步驟 2", "步驟 3", "步驟 4"];

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function InstructorLiveStudioModal({
  open,
  onClose,
  wallId,
  instructorUid,
  instructorName,
  participantCount,
  sections,
  activities,
  screenStream,
  onConnectScreen,
  onDisconnectScreen,
}: InstructorLiveStudioModalProps) {
  const svc = useMemo(() => getWallService(), []);

  // View tab: create new question vs monitor active/selected question vs history
  const activeActivity = useMemo(
    () => activities.find((a) => a.status === "active" || a.status === "revealed") || null,
    [activities]
  );

  const [tab, setTab] = useState<"create" | "bank" | "monitor" | "history">(
    activeActivity ? "monitor" : "create"
  );
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(
    activeActivity?.id || null
  );
  const [responses, setResponses] = useState<LiveActivityResponse[]>([]);
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>([]);
  const [projectorSafe, setProjectorSafe] = useState(true);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [draggingBankId, setDraggingBankId] = useState<string | null>(null);
  const [dragOverBankId, setDragOverBankId] = useState<string | null>(null);

  // Composer state
  const [activityType, setActivityType] = useState<LiveActivityType>("poll");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [teacherNote, setTeacherNote] = useState("");
  const [optionCount, setOptionCount] = useState<number>(4);
  const [optionLabelStyle, setOptionLabelStyle] = useState<"alpha" | "numeric">("alpha");
  const [customOptions, setCustomOptions] = useState<string[]>(
    DEFAULT_OPTION_LETTERS.slice(0, 4)
  );
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [correctOptions, setCorrectOptions] = useState<string[]>(["A"]);
  const [ratingMax, setRatingMax] = useState<5 | 10>(5);
  const [orderingItems, setOrderingItems] = useState<string[]>(DEFAULT_ORDERING_ITEMS);
  const [hasCorrectOrder, setHasCorrectOrder] = useState(true);
  const [dragDropConfig, setDragDropConfig] = useState<DragDropConfig>(() =>
    createDefaultDragDropConfig()
  );
  const [draggingOrderIdx, setDraggingOrderIdx] = useState<number | null>(null);
  const [dragOverOrderIdx, setDragOverOrderIdx] = useState<number | null>(null);

  // Screenshot capture + optional crop
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>("");
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const cropDragStart = useRef<{ x: number; y: number } | null>(null);
  const cropImgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);

  // Status / archive state
  const [busyMsg, setBusyMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [archiveSectionId, setArchiveSectionId] = useState<string>("");
  const [archiving, setArchiving] = useState(false);
  const [copiedPairCode, setCopiedPairCode] = useState(false);

  const handleCopyDesktopPairingCode = async () => {
    setErrorMsg("");
    try {
      const auth = getFirebaseAuth();
      const refreshToken = auth?.currentUser?.refreshToken || "";
      const apiKey = (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "").trim();
      if (!auth || !apiKey || !refreshToken) {
        setErrorMsg("目前為本機演示模式或尚未登入 Firebase 講師帳號，無法產生桌面小幫手連線碼。");
        return;
      }
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const payload = JSON.stringify({
        origin,
        wallId,
        apiKey,
        refreshToken,
      });
      const bytes = new TextEncoder().encode(payload);
      let bin = "";
      bytes.forEach((b) => {
        bin += String.fromCharCode(b);
      });
      const code = "WP1:" + btoa(bin);
      await navigator.clipboard.writeText(code);
      setCopiedPairCode(true);
      setTimeout(() => setCopiedPairCode(false), 3000);
    } catch {
      setErrorMsg("無法複製連線碼，請確認瀏覽器允許剪貼簿權限");
    }
  };

  const monitoredActivity = useMemo(() => {
    if (selectedActivityId) {
      return activities.find((a) => a.id === selectedActivityId) || activeActivity;
    }
    return activeActivity || activities[0] || null;
  }, [activities, selectedActivityId, activeActivity]);

  // Attach persistent screen stream to hidden <video> for instant frame grabbing
  useEffect(() => {
    const vid = hiddenVideoRef.current;
    if (!vid) return;
    if (screenStream) {
      vid.srcObject = screenStream;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [screenStream, open]);

  // Sync default archive section
  useEffect(() => {
    if (!archiveSectionId && sections.length > 0) {
      const openSec = sections.find((s) => s.visibility === "open") || sections[0];
      setArchiveSectionId(openSec.id);
    }
  }, [sections, archiveSectionId]);

  // Subscribe to responses for the monitored activity
  useEffect(() => {
    if (!open || !monitoredActivity) {
      setResponses([]);
      return;
    }
    return svc.subscribeActivityResponses(wallId, monitoredActivity.id, setResponses);
  }, [open, svc, wallId, monitoredActivity?.id]);

  // Subscribe to per-wall instructor Question Bank
  useEffect(() => {
    if (!open) return;
    return svc.subscribeQuestionBank(wallId, setQuestionBank);
  }, [open, svc, wallId]);

  const resetComposer = () => {
    setEditingBankId(null);
    setTitle("");
    setPrompt("");
    setTeacherNote("");
    setCapturedDataUrl("");
    setDragDropConfig(createDefaultDragDropConfig());
    setCropMode(false);
    setCropRect(null);
    setErrorMsg("");
  };

  const loadBankItemIntoComposer = (item: QuestionBankItem) => {
    setEditingBankId(item.id);
    setActivityType(item.type);
    setTitle(item.title || "");
    setPrompt(item.prompt || "");
    setTeacherNote(item.teacherNote || "");
    setCapturedDataUrl(item.screenshotUrl || "");
    setCropMode(false);
    setCropRect(null);
    if (item.type === "poll" || item.type === "choice") {
      const opts = item.options?.length ? item.options : DEFAULT_OPTION_LETTERS.slice(0, 4);
      setOptionCount(opts.length);
      setOptionLabelStyle(opts.every((o, i) => o === String(i + 1)) ? "numeric" : "alpha");
      setCustomOptions(opts);
      setAllowMultiple(Boolean(item.allowMultiple));
      setCorrectOptions(item.correctOptions || []);
    } else if (item.type === "rating") {
      setRatingMax(item.ratingMax || 5);
    } else if (item.type === "ordering") {
      const items = item.options?.length ? item.options : DEFAULT_ORDERING_ITEMS;
      setOrderingItems(items);
      setHasCorrectOrder(item.hasCorrectOrder !== false);
    } else if (item.type === "drag_drop") {
      setDragDropConfig(item.dragDropConfig || createDefaultDragDropConfig());
    }
    setErrorMsg("");
    setTab("create");
  };

  const moveComposerOrderingItem = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setOrderingItems((prev) => {
      if (toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const getDefaultOptionLabel = (idx: number, style: "alpha" | "numeric" = optionLabelStyle) =>
    style === "numeric" ? String(idx + 1) : DEFAULT_OPTION_LETTERS[idx];

  // Keep options array synced with optionCount
  const handleOptionCountChange = (count: number) => {
    setOptionCount(count);
    setCustomOptions((prev) => {
      const next = Array.from(
        { length: count },
        (_, i) => prev[i] || getDefaultOptionLabel(i)
      );
      setCorrectOptions((cor) => cor.filter((c) => next.includes(c)));
      return next;
    });
  };

  const handleOptionLabelStyleChange = (style: "alpha" | "numeric") => {
    setOptionLabelStyle(style);
    setCustomOptions((prev) => {
      const oldSlice = prev.slice(0, optionCount);
      const next = Array.from({ length: optionCount }, (_, i) =>
        getDefaultOptionLabel(i, style)
      );
      // Preserve selected correct answer indices when switching ABC <-> 123
      setCorrectOptions((cor) => {
        const mapped = cor
          .map((c) => {
            const idx = oldSlice.indexOf(c);
            return idx >= 0 ? next[idx] : c;
          })
          .filter((c) => next.includes(c));
        return mapped.length > 0 ? mapped : [next[0]];
      });
      return next;
    });
  };

  // Grab instant frame from connected screen stream
  const grabFrameFromStream = useCallback(async (stream: MediaStream) => {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();

    // Wait a tick for dimensions if just started
    if (video.videoWidth === 0) {
      await new Promise((r) => setTimeout(r, 200));
    }

    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const maxW = 1600;
    const scale = Math.min(1, maxW / w);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.88);
      setCapturedDataUrl(url);
      setCropMode(false);
      setCropRect(null);
    }
    video.pause();
    video.srcObject = null;
  }, []);

  const handleCaptureClick = async () => {
    setErrorMsg("");
    try {
      let stream = screenStream;
      if (!stream || stream.getVideoTracks().every((t) => t.readyState === "ended")) {
        stream = await onConnectScreen();
      }
      if (!stream) return;
      await grabFrameFromStream(stream);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "無法擷取畫面，可改用 Ctrl+V 貼上截圖"
      );
    }
  };

  // Global Ctrl+V clipboard screenshot paste while Create tab is open
  useEffect(() => {
    if (!open || tab !== "create") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (!file) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              setCapturedDataUrl(reader.result);
              setCropMode(false);
              setCropRect(null);
              setErrorMsg("");
            }
          };
          reader.readAsDataURL(file);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open, tab]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCapturedDataUrl(reader.result);
        setCropMode(false);
        setCropRect(null);
        setErrorMsg("");
      }
    };
    reader.readAsDataURL(file);
  };

  const applyCrop = () => {
    const img = cropImgRef.current;
    if (!img || !cropRect || cropRect.w < 0.04 || cropRect.h < 0.04) {
      setCropMode(false);
      setCropRect(null);
      return;
    }
    const sx = Math.round(cropRect.x * img.naturalWidth);
    const sy = Math.round(cropRect.y * img.naturalHeight);
    const sw = Math.round(cropRect.w * img.naturalWidth);
    const sh = Math.round(cropRect.h * img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(10, sw);
    canvas.height = Math.max(10, sh);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      try {
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        setCapturedDataUrl(canvas.toDataURL("image/jpeg", 0.9));
      } catch {
        setErrorMsg("此外部圖片因瀏覽器跨域安全限制無法直接裁切，請重新貼上截圖或上傳本機圖片後再裁切。");
        setCropMode(false);
        setCropRect(null);
        return;
      }
    }
    setCropMode(false);
    setCropRect(null);
  };

  const buildValidatedDraft = () => {
    if ((activityType === "hotspot" || activityType === "drag_drop") && !capturedDataUrl) {
      setErrorMsg(
        activityType === "drag_drop"
          ? "「圖上拖曳配對」需要先上傳、貼上或擷取一張底圖喔！"
          : "「圖上點選」需要先擷取或貼上一張題目截圖喔！"
      );
      return null;
    }

    let cleanOptions: string[] | undefined;
    let cleanCorrect: string[] | undefined;
    let cleanHasCorrectOrder: boolean | undefined;
    let cleanDragDrop: DragDropConfig | undefined;

    if (activityType === "poll" || activityType === "choice") {
      cleanOptions = customOptions
        .slice(0, optionCount)
        .map((o, i) => o.trim() || getDefaultOptionLabel(i));
      if (activityType === "choice") {
        cleanCorrect = correctOptions.filter((c) => cleanOptions?.includes(c));
        if (!allowMultiple && cleanCorrect.length > 1) {
          cleanCorrect = [cleanCorrect[0]];
        }
        if (cleanCorrect.length === 0) {
          setErrorMsg("「選擇題」請至少點選一個正確答案（正解）！");
          return null;
        }
      }
    } else if (activityType === "ordering") {
      const cleaned = orderingItems.map((s) => s.trim()).filter(Boolean);
      if (cleaned.length < 2) {
        setErrorMsg("「拖曳排序題」請至少輸入 2 個要排序的項目！");
        return null;
      }
      const unique = new Set(cleaned);
      if (unique.size !== cleaned.length) {
        setErrorMsg("「拖曳排序題」的項目內容不可重複，請稍微區分文字！");
        return null;
      }
      cleanOptions = cleaned;
      cleanHasCorrectOrder = hasCorrectOrder;
      cleanCorrect = hasCorrectOrder ? [...cleaned] : undefined;
    } else if (activityType === "drag_drop") {
      const cleanedItems = dragDropConfig.items
        .map((it, idx) => ({
          ...it,
          label: it.label.trim() || (it.imageUrl ? `物件 ${idx + 1}` : ""),
        }))
        .filter((it) => Boolean(it.label || it.imageUrl));
      if (cleanedItems.length === 0) {
        setErrorMsg("「圖上拖曳配對」請至少設定 1 個可拖曳物件！");
        return null;
      }
      if (dragDropConfig.zones.length === 0) {
        setErrorMsg("「圖上拖曳配對」請在底圖上點選或拖曳畫出至少 1 個放置區格位！");
        return null;
      }
      const validItemIds = new Set(cleanedItems.map((it) => it.id));
      cleanDragDrop = {
        items: cleanedItems,
        zones: dragDropConfig.zones.map((z, idx) => ({
          ...z,
          label: z.label.trim() || String(idx + 1),
          correctItemId:
            z.correctItemId && validItemIds.has(z.correctItemId)
              ? z.correctItemId
              : undefined,
          correctItemIds:
            z.correctItemIds && z.correctItemIds.length > 0
              ? z.correctItemIds.filter((id) => validItemIds.has(id))
              : undefined,
        })),
        reusableItems: dragDropConfig.reusableItems,
        mode: dragDropConfig.mode || "single",
      };
    }

    const defaultTitle = LIVE_ACTIVITY_META[activityType].label;
    return {
      type: activityType,
      title: title.trim() || defaultTitle,
      prompt: prompt.trim() || undefined,
      options: cleanOptions,
      allowMultiple:
        activityType === "poll" || activityType === "choice"
          ? allowMultiple
          : undefined,
      correctOptions: cleanCorrect,
      ratingMax: activityType === "rating" ? ratingMax : undefined,
      hasCorrectOrder: cleanHasCorrectOrder,
      dragDropConfig: cleanDragDrop,
      teacherNote: teacherNote.trim() || undefined,
    };
  };

  const uploadDragDropItemImages = async (
    cfg: DragDropConfig | undefined
  ): Promise<DragDropConfig | undefined> => {
    if (!cfg) return undefined;
    const uploadedItems = await Promise.all(
      cfg.items.map(async (it) => {
        if (it.imageUrl && it.imageUrl.startsWith("data:")) {
          const url = await uploadScreenshotIfNeeded(it.imageUrl);
          return { ...it, imageUrl: url };
        }
        return it;
      })
    );
    return { ...cfg, items: uploadedItems };
  };

  const compressDataUrlToJpegBlob = async (dataUrl: string, maxW = 1280, quality = 0.82): Promise<Blob> => {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
      });
      const scale = Math.min(1, maxW / Math.max(img.naturalWidth || 1, 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality)
        );
        if (blob) return blob;
      }
    } catch {
      // fallback to raw fetch below
    }
    const res = await fetch(dataUrl);
    return res.blob();
  };

  const uploadScreenshotIfNeeded = async (src: string, maxW = 1280): Promise<string | undefined> => {
    if (!src) return undefined;
    if (!src.startsWith("data:")) return src;
    const blob = await compressDataUrlToJpegBlob(src, maxW, 0.82);
    const uploaded = await svc.uploadMedia(
      wallId,
      instructorUid,
      blob,
      `question_${Date.now()}.jpg`
    );
    return uploaded.url;
  };

  const closeCurrentActiveActivity = async () => {
    if (!activeActivity) return;
    const prevResponses = await svc.getAllActivityResponsesForWall(wallId, [
      activeActivity.id,
    ]);
    const prevSummary = computeActivitySummary(
      activeActivity,
      prevResponses[activeActivity.id] || []
    );
    await svc.updateActivity(wallId, activeActivity.id, {
      status: "closed",
      summary: prevSummary,
      closedAt: Date.now(),
    });
  };

  const handleLaunchActivity = async () => {
    setErrorMsg("");
    const draft = buildValidatedDraft();
    if (!draft) return;

    setBusyMsg("正在上傳截圖並派題給全班...");
    try {
      await closeCurrentActiveActivity();
      const screenshotUrl = await uploadScreenshotIfNeeded(capturedDataUrl);
      const uploadedDragDrop = await uploadDragDropItemImages(draft.dragDropConfig);

      const created = await svc.createActivity(wallId, {
        type: draft.type,
        title: draft.title,
        prompt: draft.prompt,
        screenshotUrl,
        options: draft.options,
        allowMultiple: draft.allowMultiple,
        correctOptions: draft.correctOptions,
        ratingMax: draft.ratingMax,
        hasCorrectOrder: draft.hasCorrectOrder,
        dragDropConfig: uploadedDragDrop,
      });

      setSelectedActivityId(created.id);
      resetComposer();
      setTab("monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "派題失敗，請重試");
    } finally {
      setBusyMsg("");
    }
  };

  const handleSaveToBank = async () => {
    setErrorMsg("");
    const draft = buildValidatedDraft();
    if (!draft) return;

    setBusyMsg(editingBankId ? "正在更新題庫題目..." : "正在上傳截圖並存入題庫...");
    try {
      const screenshotUrl = await uploadScreenshotIfNeeded(capturedDataUrl);
      const uploadedDragDrop = await uploadDragDropItemImages(draft.dragDropConfig);
      if (editingBankId) {
        await svc.updateQuestionBankItem(wallId, editingBankId, {
          type: draft.type,
          title: draft.title,
          prompt: draft.prompt ?? null,
          screenshotUrl: screenshotUrl ?? null,
          options: draft.options ?? null,
          allowMultiple: draft.allowMultiple ?? null,
          correctOptions: draft.correctOptions ?? null,
          ratingMax: draft.ratingMax ?? null,
          hasCorrectOrder: draft.hasCorrectOrder ?? null,
          dragDropConfig: uploadedDragDrop ?? null,
          teacherNote: draft.teacherNote ?? null,
        });
      } else {
        await svc.createQuestionBankItem(wallId, {
          ...draft,
          screenshotUrl,
          dragDropConfig: uploadedDragDrop,
          order: questionBank.length,
        });
      }
      resetComposer();
      setTab("bank");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "存入題庫失敗，請重試");
    } finally {
      setBusyMsg("");
    }
  };

  const handleLaunchFromBank = async (item: QuestionBankItem) => {
    setErrorMsg("");
    setBusyMsg(`正在推送「${item.title}」給全班...`);
    try {
      await closeCurrentActiveActivity();
      const created = await svc.createActivity(wallId, {
        type: item.type,
        title: item.title,
        prompt: item.prompt,
        screenshotUrl: item.screenshotUrl,
        options: item.options,
        allowMultiple: item.allowMultiple,
        correctOptions: item.correctOptions,
        ratingMax: item.ratingMax,
        hasCorrectOrder: item.hasCorrectOrder,
        dragDropConfig: item.dragDropConfig,
      });
      await svc.updateQuestionBankItem(wallId, item.id, {
        launchedCount: (item.launchedCount || 0) + 1,
        lastLaunchedAt: Date.now(),
      });
      setSelectedActivityId(created.id);
      setTab("monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "派題失敗，請重試");
    } finally {
      setBusyMsg("");
    }
  };

  const handleMoveBankItem = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= questionBank.length) return;
    const next = [...questionBank];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setQuestionBank(next);
    await svc.reorderQuestionBank(
      wallId,
      next.map((i) => i.id)
    );
  };

  const handleSaveHistoryToBank = async (act: LiveActivity) => {
    setBusyMsg("正在存入題庫...");
    try {
      await svc.createQuestionBankItem(wallId, {
        type: act.type,
        title: act.title,
        prompt: act.prompt,
        screenshotUrl: act.screenshotUrl,
        options: act.options,
        allowMultiple: act.allowMultiple,
        correctOptions: act.correctOptions,
        ratingMax: act.ratingMax,
        hasCorrectOrder: act.hasCorrectOrder,
        dragDropConfig: act.dragDropConfig,
        order: questionBank.length,
      });
      setTab("bank");
    } finally {
      setBusyMsg("");
    }
  };

  const handleRevealResults = async () => {
    if (!monitoredActivity) return;
    setBusyMsg("正在彙整統計並揭曉給全班...");
    try {
      const summary = computeActivitySummary(monitoredActivity, responses);
      await svc.updateActivity(wallId, monitoredActivity.id, {
        status: "revealed",
        summary,
      });
    } finally {
      setBusyMsg("");
    }
  };

  const handleCloseActivity = async () => {
    if (!monitoredActivity) return;
    setBusyMsg("正在結束作答並保存統計...");
    try {
      const summary = computeActivitySummary(monitoredActivity, responses);
      await svc.updateActivity(wallId, monitoredActivity.id, {
        status: "closed",
        summary,
        closedAt: Date.now(),
      });
    } finally {
      setBusyMsg("");
    }
  };

  const handleArchiveToWall = async () => {
    if (!monitoredActivity || !archiveSectionId || archiving) return;
    setArchiving(true);
    try {
      const summary = computeActivitySummary(monitoredActivity, responses);
      const bodyText = formatActivityArchiveBody(monitoredActivity, summary);
      await svc.createPost({
        wallId,
        sectionId: archiveSectionId,
        authorUid: instructorUid,
        authorName: instructorName,
        authorRole: "instructor",
        title: `⚡ 課堂互動：${monitoredActivity.title}`,
        body: bodyText,
        color: "sky",
        attachment: monitoredActivity.screenshotUrl
          ? {
              type: "image_search",
              url: monitoredActivity.screenshotUrl,
              title: monitoredActivity.title,
            }
          : undefined,
      });
      await svc.updateActivity(wallId, monitoredActivity.id, {
        summary,
        archivedToSectionId: archiveSectionId,
      });
    } finally {
      setArchiving(false);
    }
  };

  if (!open) return null;

  const isStreamConnected =
    Boolean(screenStream) &&
    screenStream!.getVideoTracks().some((t) => t.readyState === "live");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <video ref={hiddenVideoRef} muted playsInline className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />

      <div className="relative flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[92vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-gradient-to-r from-indigo-950 via-slate-900 to-violet-950 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-slate-950 shadow">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold sm:text-lg">
                即時截圖互動出題台
              </h2>
              <p className="text-[11px] text-slate-300">
                一鍵截取簡報畫面或貼上圖片，立即推送互動題到全班手機與大屏
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyDesktopPairingCode}
              title="複製給 Windows 桌面懸浮小幫手使用（含講師免重登授權，貼上一次即可在 PPT 上直接派題、截圖、抽籤、搶答）"
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                copiedPairCode
                  ? "border-emerald-400 bg-emerald-500 text-white"
                  : "border-white/20 bg-white/10 text-amber-200 hover:bg-white/20"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              {copiedPairCode ? "✓ 已複製小幫手連線碼" : "複製桌面小幫手連線碼"}
            </button>

            <div className="inline-flex flex-wrap rounded-xl bg-white/10 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab("create")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  tab === "create" ? "bg-white text-slate-900" : "text-slate-200 hover:text-white"
                }`}
              >
                {editingBankId ? "✏️ 編輯題目" : "➕ 出新題"}
              </button>
              <button
                type="button"
                onClick={() => setTab("bank")}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                  tab === "bank" ? "bg-white text-slate-900" : "text-slate-200 hover:text-white"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                題庫 ({questionBank.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("monitor")}
                disabled={!monitoredActivity}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition disabled:opacity-40 ${
                  tab === "monitor" ? "bg-white text-slate-900" : "text-slate-200 hover:text-white"
                }`}
              >
                📊 即時監控
                {activeActivity && (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  tab === "history" ? "bg-white text-slate-900" : "text-slate-200 hover:text-white"
                }`}
              >
                <History className="mr-1 inline h-3.5 w-3.5" />
                紀錄 ({activities.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "create" && (
            <div className="space-y-5">
              {editingBankId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
                  <span>✏️ 正在編輯題庫題目（完成後請點「更新題庫題目」或直接推送）</span>
                  <button
                    type="button"
                    onClick={resetComposer}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    取消編輯／改出新題
                  </button>
                </div>
              )}
              {/* Step 1: Screen Capture / Screenshot Box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">
                      1. 題目底圖／截圖（選填；「圖上點選」「圖上拖曳配對」必填）
                    </p>
                    <p className="text-xs text-slate-500">
                      {isStreamConnected
                        ? "✅ 已連結簡報畫面！整堂課按「📸 擷取目前畫面」即可免詢問秒截"
                        : "點「連結簡報畫面」整堂課只需授權一次，或直接按 Ctrl+V 貼上剪貼簿截圖"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isStreamConnected ? (
                      <>
                        <button
                          type="button"
                          onClick={handleCaptureClick}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
                        >
                          <Camera className="h-4 w-4" />
                          📸 擷取目前畫面
                        </button>
                        <button
                          type="button"
                          onClick={onDisconnectScreen}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                          title="中斷簡報畫面連結"
                        >
                          <MonitorOff className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCaptureClick}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
                      >
                        <Monitor className="h-4 w-4" />
                        📡 連結簡報畫面並截圖
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      上傳圖片
                    </button>
                  </div>
                </div>

                {capturedDataUrl ? (
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-indigo-700">
                        {cropMode
                          ? "✂️ 請在下方截圖上拖曳框選要保留的區域"
                          : "已擷取題目截圖（也可隨時再按 Ctrl+V 覆蓋）"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {cropMode ? (
                          <>
                            <button
                              type="button"
                              onClick={applyCrop}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-500"
                            >
                              套用裁切
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCropMode(false);
                                setCropRect(null);
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-600"
                            >
                              取消
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setCropMode(true);
                              setCropRect(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Crop className="h-3.5 w-3.5" />
                            框選裁切
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCapturedDataUrl("");
                            setCropMode(false);
                            setCropRect(null);
                          }}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="移除截圖"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div
                      className={`relative mx-auto inline-block max-w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-900 select-none ${
                        cropMode ? "cursor-crosshair" : ""
                      }`}
                      onPointerDown={(e) => {
                        if (!cropMode) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        cropDragStart.current = { x, y };
                        setCropRect({ x, y, w: 0, h: 0 });
                      }}
                      onPointerMove={(e) => {
                        if (!cropMode || !cropDragStart.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const cx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        const cy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                        const sx = cropDragStart.current.x;
                        const sy = cropDragStart.current.y;
                        setCropRect({
                          x: Math.min(sx, cx),
                          y: Math.min(sy, cy),
                          w: Math.abs(cx - sx),
                          h: Math.abs(cy - sy),
                        });
                      }}
                      onPointerUp={() => {
                        cropDragStart.current = null;
                      }}
                    >
                      <img
                        ref={cropImgRef}
                        src={capturedDataUrl}
                        crossOrigin="anonymous"
                        alt="已擷取的簡報畫面"
                        draggable={false}
                        className="block max-h-60 w-auto object-contain"
                      />
                      {cropMode && cropRect && cropRect.w > 0.01 && cropRect.h > 0.01 && (
                        <div
                          className="pointer-events-none absolute border-2 border-amber-400 bg-amber-400/20 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                          style={{
                            left: `${cropRect.x * 100}%`,
                            top: `${cropRect.y * 100}%`,
                            width: `${cropRect.w * 100}%`,
                            height: `${cropRect.h * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/80 py-5 text-xs text-slate-400">
                    <ClipboardPaste className="h-4 w-4" />
                    <span>尚無截圖：可直接按 Ctrl+V 貼上截圖，或點擊上方「連結簡報畫面」</span>
                  </div>
                )}
              </div>

              {/* Step 2: Pick 1 of 6 Interactive Question Types */}
              <div>
                <p className="mb-2.5 text-sm font-extrabold text-slate-800">
                  2. 選擇即時互動題型
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {TYPE_CARDS.map(({ type, icon: Icon, accent }) => {
                    const meta = LIVE_ACTIVITY_META[type];
                    const selected = activityType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setActivityType(type)}
                        className={`flex items-start gap-2.5 rounded-2xl border-2 p-3 text-left transition ${
                          selected
                            ? "border-indigo-600 bg-indigo-50/70 shadow-sm"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className={`rounded-xl border p-2 ${accent}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-extrabold text-slate-900">
                            {meta.label}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {meta.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Question Details & Options */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-sm font-extrabold text-slate-800">
                  3. 題目設定（可留空直接秒出題）
                </p>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`題目標題（留空預設為「${LIVE_ACTIVITY_META[activityType].label}」）`}
                    maxLength={120}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="補充作答提示（選填，例如：請點出你覺得最關鍵的地方）"
                    maxLength={300}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Poll / Choice Options Config */}
                {(activityType === "poll" || activityType === "choice") && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-600">選項數量：</span>
                        {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleOptionCountChange(n)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                              optionCount === n
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => handleOptionLabelStyleChange("alpha")}
                            className={`rounded-md px-2 py-1 transition ${
                              optionLabelStyle === "alpha"
                                ? "bg-white text-indigo-700 shadow-xs"
                                : "text-slate-500 hover:text-slate-700"
                            }`}
                          >
                            A B C
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOptionLabelStyleChange("numeric")}
                            className={`rounded-md px-2 py-1 transition ${
                              optionLabelStyle === "numeric"
                                ? "bg-white text-indigo-700 shadow-xs"
                                : "text-slate-500 hover:text-slate-700"
                            }`}
                          >
                            1 2 3
                          </button>
                        </div>

                        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={allowMultiple}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setAllowMultiple(checked);
                              if (!checked) {
                                setCorrectOptions((prev) =>
                                  prev.length > 1 ? [prev[0]] : prev
                                );
                              }
                            }}
                            className="h-4 w-4 accent-indigo-600"
                          />
                          允許多選
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {customOptions.slice(0, optionCount).map((opt, idx) => {
                        const isCorrect =
                          activityType === "choice" && correctOptions.includes(opt);
                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 ${
                              isCorrect
                                ? "border-emerald-400 bg-emerald-50"
                                : "border-slate-200 bg-slate-50"
                            }`}
                          >
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const oldVal = opt;
                                const nextVal = e.target.value;
                                setCustomOptions((prev) =>
                                  prev.map((v, i) => (i === idx ? nextVal : v))
                                );
                                if (correctOptions.includes(oldVal)) {
                                  setCorrectOptions((prev) =>
                                    prev.map((c) => (c === oldVal ? nextVal : c))
                                  );
                                }
                              }}
                              className="w-full min-w-0 bg-transparent text-xs font-bold text-slate-800 outline-none"
                            />
                            {activityType === "choice" && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (allowMultiple) {
                                    setCorrectOptions((prev) =>
                                      prev.includes(opt)
                                        ? prev.filter((c) => c !== opt)
                                        : [...prev, opt]
                                    );
                                  } else {
                                    setCorrectOptions([opt]);
                                  }
                                }}
                                title="標記為正確答案"
                                className={`shrink-0 rounded-md p-1 transition ${
                                  isCorrect
                                    ? "bg-emerald-600 text-white"
                                    : "bg-white text-slate-400 hover:text-emerald-600"
                                }`}
                              >
                                <Check className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {activityType === "choice" && (
                      <p className="text-[11px] text-emerald-700">
                        💡 點擊選項右側的「✓」即可設定正確答案（目前正解：
                        {correctOptions.join("、") || "尚未設定"}）
                      </p>
                    )}
                  </div>
                )}

                {/* Rating Scale Config */}
                {activityType === "rating" && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs font-bold text-slate-600">評分尺度：</span>
                    {([5, 10] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setRatingMax(m)}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                          ratingMax === m
                            ? "bg-amber-500 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {m === 5 ? "1 – 5 顆星" : "1 – 10 分"}
                      </button>
                    ))}
                  </div>
                )}

                {/* Ordering Items Config (Drag & Drop + Up/Down) */}
                {activityType === "ordering" && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        排序項目（2–10 項，可拖曳或點 ↑↓ 調整順序）：
                      </span>
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-teal-700">
                        <input
                          type="checkbox"
                          checked={hasCorrectOrder}
                          onChange={(e) => setHasCorrectOrder(e.target.checked)}
                          className="h-4 w-4 accent-teal-600"
                        />
                        設定標準順序（全對自動加分 +40）
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      {orderingItems.map((item, idx) => (
                        <div
                          key={idx}
                          draggable
                          onDragStart={() => setDraggingOrderIdx(idx)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverOrderIdx !== idx) setDragOverOrderIdx(idx);
                          }}
                          onDragLeave={() => {
                            if (dragOverOrderIdx === idx) setDragOverOrderIdx(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggingOrderIdx !== null) {
                              moveComposerOrderingItem(draggingOrderIdx, idx);
                            }
                            setDraggingOrderIdx(null);
                            setDragOverOrderIdx(null);
                          }}
                          onDragEnd={() => {
                            setDraggingOrderIdx(null);
                            setDragOverOrderIdx(null);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                            dragOverOrderIdx === idx && draggingOrderIdx !== idx
                              ? "border-teal-500 bg-teal-50 ring-1 ring-teal-300"
                              : "border-slate-200 bg-slate-50"
                          }`}
                        >
                          <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-[11px] font-black text-white">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const val = e.target.value;
                              setOrderingItems((prev) =>
                                prev.map((v, i) => (i === idx ? val : v))
                              );
                            }}
                            placeholder={`項目 ${idx + 1}`}
                            maxLength={120}
                            className="min-w-0 flex-1 bg-transparent text-xs font-bold text-slate-800 outline-none"
                          />
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveComposerOrderingItem(idx, idx - 1)}
                            className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-teal-700 disabled:opacity-30"
                            title="上移"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderingItems.length - 1}
                            onClick={() => moveComposerOrderingItem(idx, idx + 1)}
                            className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-teal-700 disabled:opacity-30"
                            title="下移"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {orderingItems.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setOrderingItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="移除項目"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {orderingItems.length < 10 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOrderingItems((prev) => [...prev, `步驟 ${prev.length + 1}`])
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-teal-300 bg-teal-50/60 px-3 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          新增排序項目
                        </button>
                      )}
                      <p className="text-[11px] text-teal-700">
                        {hasCorrectOrder
                          ? "💡 上方 1 → N 即為標準正解順序；派題給學員時會自動打亂順序！"
                          : "💡 調查排序模式（不計對錯）：系統將統計全班共識平均排名"}
                      </p>
                    </div>
                  </div>
                )}

                {/* Drag & Drop Matching on Background Image Config */}
                {activityType === "drag_drop" && (
                  <DragDropQuestionEditor
                    backgroundUrl={capturedDataUrl}
                    value={dragDropConfig}
                    onChange={setDragDropConfig}
                  />
                )}

                {/* Instructor Private Note (Never shown to students; hidden by default in Question Bank) */}
                <div className="pt-1">
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-500">
                    <Lock className="h-3 w-3" />
                    講師私密備註（選填，僅存於題庫且預設隱藏防雷，絕不投影給學員）
                  </label>
                  <input
                    type="text"
                    value={teacherNote}
                    onChange={(e) => setTeacherNote(e.target.value)}
                    placeholder="例如：講解重點、出題時機、或補充解析（上課時不怕被投影看到）"
                    maxLength={500}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveToBank}
                  disabled={Boolean(busyMsg)}
                  className="inline-flex items-center gap-2 rounded-2xl border-2 border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-extrabold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  {busyMsg ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {editingBankId ? "更新題庫題目" : "存入題庫（備課用）"}
                </button>
                <button
                  type="button"
                  onClick={handleLaunchActivity}
                  disabled={Boolean(busyMsg)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                >
                  {busyMsg ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  {busyMsg || "立即推送給全班作答"}
                </button>
              </div>
            </div>
          )}

          {tab === "bank" && (
            <div className="space-y-4">
              {/* Top Projector-Safe Banner & Quick Add */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-indigo-950">
                    📚 本堂課備課題庫（可拖曳排序，上課一鍵派題）
                  </p>
                  <p className="text-[11px] text-indigo-700">
                    {projectorSafe
                      ? "🙈 投影防雷已開啟：所有正確答案與講師備註均已隱藏，可安心在投影幕上操作派題！"
                      : "👁️ 目前為備課檢視模式：已顯示正解與備註（投影前建議切回防雷模式）"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProjectorSafe((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shadow-xs transition ${
                      projectorSafe
                        ? "bg-emerald-600 text-white hover:bg-emerald-500"
                        : "border border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200"
                    }`}
                  >
                    {projectorSafe ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        防雷中（點此偷看答案）
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        隱藏正解與備註
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetComposer();
                      setTab("create");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    新增預備題目
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}

              {questionBank.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-14 text-center">
                  <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="mt-2 text-sm font-bold text-slate-600">
                    題庫目前還是空的
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    課前先在「➕ 出新題」截圖並設定好題型與正解，按下「💾 存入題庫」，上課就能一鍵秒派題！
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {questionBank.map((item, idx) => {
                    const meta = LIVE_ACTIVITY_META[item.type];
                    const subLabel =
                      item.type === "choice" || item.type === "poll"
                        ? item.allowMultiple
                          ? "複選"
                          : "單選"
                        : item.type === "ordering"
                          ? item.hasCorrectOrder
                            ? "計分正解"
                            : "調查排序"
                          : item.type === "rating"
                            ? `1-${item.ratingMax || 5}`
                            : "";

                    return (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDraggingBankId(item.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverBankId !== item.id) setDragOverBankId(item.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverBankId === item.id) setDragOverBankId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggingBankId && draggingBankId !== item.id) {
                            const fromIdx = questionBank.findIndex((q) => q.id === draggingBankId);
                            const toIdx = questionBank.findIndex((q) => q.id === item.id);
                            if (fromIdx >= 0 && toIdx >= 0) {
                              handleMoveBankItem(fromIdx, toIdx);
                            }
                          }
                          setDraggingBankId(null);
                          setDragOverBankId(null);
                        }}
                        onDragEnd={() => {
                          setDraggingBankId(null);
                          setDragOverBankId(null);
                        }}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 shadow-sm transition ${
                          dragOverBankId === item.id && draggingBankId !== item.id
                            ? "border-indigo-500 ring-2 ring-indigo-200"
                            : draggingBankId === item.id
                              ? "border-indigo-300 opacity-50"
                              : "border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="flex shrink-0 flex-col items-center gap-0.5 text-slate-400">
                            <GripVertical className="h-4 w-4 cursor-grab" />
                            <span className="text-[10px] font-black text-slate-500">
                              #{idx + 1}
                            </span>
                          </div>

                          {item.screenshotUrl && (
                            <img
                              src={item.screenshotUrl}
                              alt={item.title}
                              className="h-14 w-24 shrink-0 rounded-xl border border-slate-200 bg-slate-900 object-cover"
                            />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${meta.badgeColor}`}
                              >
                                {meta.label}
                                {subLabel ? ` · ${subLabel}` : ""}
                              </span>
                              {item.options && item.options.length > 0 && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {item.options.length} 個項目
                                </span>
                              )}
                              {item.type === "drag_drop" && item.dragDropConfig && (
                                <span className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-700">
                                  {item.dragDropConfig.items.length} 物件 ·{" "}
                                  {item.dragDropConfig.zones.length} 格位
                                </span>
                              )}
                              {(item.launchedCount || 0) > 0 && (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                  已派過 {item.launchedCount} 次
                                </span>
                              )}
                            </div>

                            <p className="mt-1 truncate text-sm font-extrabold text-slate-900">
                              {item.title}
                            </p>
                            {item.prompt && (
                              <p className="truncate text-xs text-slate-500">
                                {item.prompt}
                              </p>
                            )}

                            {/* Only show correct answer & private teacherNote when projectorSafe is OFF */}
                            {!projectorSafe && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                                {item.correctOptions && item.correctOptions.length > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    正解：
                                    {item.type === "ordering"
                                      ? item.correctOptions.join(" → ")
                                      : item.correctOptions.join("、")}
                                  </span>
                                )}
                                {item.type === "drag_drop" &&
                                  item.dragDropConfig &&
                                  item.dragDropConfig.zones.some(
                                    (z) =>
                                      Boolean(z.correctItemId) ||
                                      Boolean(z.correctItemIds?.length)
                                  ) && (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                                      <CheckCircle2 className="h-3 w-3" />
                                      正解：
                                      {item.dragDropConfig.zones
                                        .filter(
                                          (z) =>
                                            Boolean(z.correctItemId) ||
                                            Boolean(z.correctItemIds?.length)
                                        )
                                        .map((z) => {
                                          const ids =
                                            z.correctItemIds && z.correctItemIds.length > 0
                                              ? z.correctItemIds
                                              : z.correctItemId
                                                ? [z.correctItemId]
                                                : [];
                                          const names = ids
                                            .map(
                                              (id) =>
                                                item.dragDropConfig?.items.find(
                                                  (it) => it.id === id
                                                )?.label || "?"
                                            )
                                            .join("、");
                                          return `${z.label}=${names}`;
                                        })
                                        .join(" ｜ ")}
                                    </span>
                                  )}
                                {item.teacherNote && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                                    <Lock className="h-3 w-3" />
                                    備註：{item.teacherNote}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveBankItem(idx, idx - 1)}
                              className="rounded-md border border-slate-200 bg-slate-50 p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30"
                              title="上移"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === questionBank.length - 1}
                              onClick={() => handleMoveBankItem(idx, idx + 1)}
                              className="rounded-md border border-slate-200 bg-slate-50 p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-30"
                              title="下移"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(busyMsg)}
                            onClick={() => handleLaunchFromBank(item)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
                          >
                            {busyMsg ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            )}
                            一鍵派題
                          </button>

                          <button
                            type="button"
                            onClick={() => loadBankItemIntoComposer(item)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
                            title="編輯此題"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`確定從題庫刪除「${item.title}」？`)) {
                                svc.deleteQuestionBankItem(wallId, item.id);
                              }
                            }}
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="刪除"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "monitor" && monitoredActivity && (
            <div className="space-y-4">
              {/* Top status & controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
                        LIVE_ACTIVITY_META[monitoredActivity.type].badgeColor
                      }`}
                    >
                      {LIVE_ACTIVITY_META[monitoredActivity.type].label}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        monitoredActivity.status === "active"
                          ? "bg-emerald-100 text-emerald-700"
                          : monitoredActivity.status === "revealed"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {monitoredActivity.status === "active"
                        ? "🟢 作答進行中"
                        : monitoredActivity.status === "revealed"
                          ? "👁️ 已揭曉結果"
                          : "⏹️ 已結束"}
                    </span>
                    <span className="text-xs font-extrabold text-indigo-700">
                      已作答：{responses.length}
                      {participantCount > 0 ? ` / ${participantCount} 人` : " 人"}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-extrabold text-slate-900">
                    {monitoredActivity.title}
                  </h3>
                  {monitoredActivity.prompt && (
                    <p className="text-xs text-slate-600">{monitoredActivity.prompt}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {monitoredActivity.status === "active" && (
                    <button
                      type="button"
                      onClick={handleRevealResults}
                      disabled={Boolean(busyMsg)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-400 disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      揭曉結果給全班
                    </button>
                  )}
                  {monitoredActivity.status !== "closed" && (
                    <button
                      type="button"
                      onClick={handleCloseActivity}
                      disabled={Boolean(busyMsg)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-500 disabled:opacity-50"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      結束作答
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab("create")}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    出下一題
                  </button>
                </div>
              </div>

              {/* Screenshot thumbnail (for non-hotspot/non-drag_drop types, since they render directly on screenshot) */}
              {monitoredActivity.screenshotUrl &&
                monitoredActivity.type !== "hotspot" &&
                monitoredActivity.type !== "drag_drop" && (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                    <img
                      src={monitoredActivity.screenshotUrl}
                      alt={monitoredActivity.title}
                      className="mx-auto max-h-56 w-auto object-contain"
                    />
                  </div>
                )}

              {monitoredActivity.type === "handwriting" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                  💡 批改加分：點擊下方學員作品卡片（或放大檢視）中的「✓ 正確」，系統會自動幫該學員從 10 分加分至 40 分！
                </div>
              )}

              {/* Real-Time Visualization */}
              <ActivityResultsView
                activity={monitoredActivity}
                responses={responses}
                showCorrectAnswer={monitoredActivity.status !== "active"}
                onGradeResponse={(uid, isCorrect) =>
                  svc.gradeActivityResponse(wallId, monitoredActivity.id, uid, isCorrect)
                }
              />

              {/* Archive result onto a Wallplus section card */}
              {sections.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                    <Archive className="h-4 w-4 text-indigo-600" />
                    <span>將本題截圖與統計結果張貼到 Wallplus 牆面供全班留存討論：</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={archiveSectionId}
                      onChange={(e) => setArchiveSectionId(e.target.value)}
                      className="rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {sections.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleArchiveToWall}
                      disabled={archiving}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      {archiving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : monitoredActivity.archivedToSectionId ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      )}
                      {monitoredActivity.archivedToSectionId ? "再次張貼到牆上" : "張貼到牆面"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "history" && (
            <div className="space-y-2.5">
              {activities.length === 0 ? (
                <div className="py-14 text-center text-sm text-slate-400">
                  這堂課還沒有發起過即時互動題，點「➕ 出新題」開始第一題吧！
                </div>
              ) : (
                activities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-indigo-300"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedActivityId(act.id);
                        setTab("monitor");
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {act.screenshotUrl && (
                        <img
                          src={act.screenshotUrl}
                          alt={act.title}
                          className="h-12 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                              LIVE_ACTIVITY_META[act.type].badgeColor
                            }`}
                          >
                            {LIVE_ACTIVITY_META[act.type].label}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {act.summary ? `${act.summary.responseCount} 人作答` : "進行中"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-bold text-slate-900">
                          {act.title}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSaveHistoryToBank(act)}
                        disabled={Boolean(busyMsg)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                        title="將此題存入題庫以供未來重複使用"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        存入題庫
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`確定刪除「${act.title}」及其作答紀錄？`)) {
                            svc.deleteActivity(wallId, act.id);
                          }
                        }}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="刪除此題"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
