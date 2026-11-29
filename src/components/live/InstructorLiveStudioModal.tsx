"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  BarChart3,
  Brush,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Crop,
  Eye,
  History,
  ListChecks,
  Loader2,
  MapPin,
  MessageSquareText,
  Monitor,
  MonitorOff,
  Play,
  Plus,
  Square,
  Star,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type {
  LiveActivity,
  LiveActivityResponse,
  LiveActivityType,
  Section,
} from "@/types/wallplus";
import { getWallService } from "@/lib/data/wall-service";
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
];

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

  const [tab, setTab] = useState<"create" | "monitor" | "history">(
    activeActivity ? "monitor" : "create"
  );
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(
    activeActivity?.id || null
  );
  const [responses, setResponses] = useState<LiveActivityResponse[]>([]);

  // Composer state
  const [activityType, setActivityType] = useState<LiveActivityType>("poll");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [optionCount, setOptionCount] = useState<number>(4);
  const [customOptions, setCustomOptions] = useState<string[]>(
    DEFAULT_OPTION_LETTERS.slice(0, 4)
  );
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [correctOptions, setCorrectOptions] = useState<string[]>(["A"]);
  const [ratingMax, setRatingMax] = useState<5 | 10>(5);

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

  // Keep options array synced with optionCount
  const handleOptionCountChange = (count: number) => {
    setOptionCount(count);
    setCustomOptions((prev) =>
      Array.from({ length: count }, (_, i) => prev[i] || DEFAULT_OPTION_LETTERS[i])
    );
    setCorrectOptions((prev) =>
      prev.filter((c) => DEFAULT_OPTION_LETTERS.slice(0, count).includes(c))
    );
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
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      setCapturedDataUrl(canvas.toDataURL("image/jpeg", 0.9));
    }
    setCropMode(false);
    setCropRect(null);
  };

  const handleLaunchActivity = async () => {
    setErrorMsg("");
    if (activityType === "hotspot" && !capturedDataUrl) {
      setErrorMsg("「圖上點選」需要先擷取或貼上一張題目截圖喔！");
      return;
    }
    const cleanOptions =
      activityType === "poll" || activityType === "choice"
        ? customOptions
            .slice(0, optionCount)
            .map((o, i) => o.trim() || DEFAULT_OPTION_LETTERS[i])
        : undefined;

    if (activityType === "choice" && correctOptions.length === 0) {
      setErrorMsg("「選擇題」請至少點選一個正確答案（正解）！");
      return;
    }

    setBusyMsg("正在上傳截圖並派題給全班...");
    try {
      // Close any previously open activity cleanly first
      if (activeActivity) {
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
      }

      let screenshotUrl: string | undefined;
      if (capturedDataUrl) {
        const res = await fetch(capturedDataUrl);
        const blob = await res.blob();
        const uploaded = await svc.uploadMedia(
          wallId,
          instructorUid,
          blob,
          `question_${Date.now()}.jpg`
        );
        screenshotUrl = uploaded.url;
      }

      const defaultTitle = LIVE_ACTIVITY_META[activityType].label;
      const created = await svc.createActivity(wallId, {
        type: activityType,
        title: title.trim() || defaultTitle,
        prompt: prompt.trim() || undefined,
        screenshotUrl,
        options: cleanOptions,
        allowMultiple:
          activityType === "poll" || activityType === "choice"
            ? allowMultiple
            : undefined,
        correctOptions:
          activityType === "choice"
            ? correctOptions.filter((c) => cleanOptions?.includes(c))
            : undefined,
        ratingMax: activityType === "rating" ? ratingMax : undefined,
      });

      setSelectedActivityId(created.id);
      setTitle("");
      setPrompt("");
      setTab("monitor");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "派題失敗，請重試");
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

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab("create")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  tab === "create" ? "bg-white text-slate-900" : "text-slate-200 hover:text-white"
                }`}
              >
                ➕ 出新題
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
              {/* Step 1: Screen Capture / Screenshot Box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-800">
                      1. 題目截圖（選填；「圖上點選」必填）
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

                      <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={allowMultiple}
                          onChange={(e) => setAllowMultiple(e.target.checked)}
                          className="h-4 w-4 accent-indigo-600"
                        />
                        允許多選
                      </label>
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
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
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

              {/* Screenshot thumbnail (for non-hotspot types, since hotspot renders pins directly on screenshot) */}
              {monitoredActivity.screenshotUrl &&
                monitoredActivity.type !== "hotspot" && (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                    <img
                      src={monitoredActivity.screenshotUrl}
                      alt={monitoredActivity.title}
                      className="mx-auto max-h-56 w-auto object-contain"
                    />
                  </div>
                )}

              {/* Real-Time Visualization */}
              <ActivityResultsView
                activity={monitoredActivity}
                responses={responses}
                showCorrectAnswer={monitoredActivity.status !== "active"}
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
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
