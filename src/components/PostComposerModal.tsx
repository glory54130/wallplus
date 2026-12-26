"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Brush,
  Camera,
  Check,
  Loader2,
  MapPin,
  Mic,
  Monitor,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  CARD_COLORS,
  MAX_UPLOAD_BYTES,
  type AttachmentType,
  type CardColorId,
  type PollData,
  type Post,
  type PostAttachment,
  type Section,
} from "@/types/wallplus";
import { formatFileSize } from "@/lib/utils";
import {
  ACCEPTED_FORMATS_SUMMARY,
  detectAttachmentTypeForFile,
  extractFirstUrlFromText,
  extractLocationFromInput,
  getAttachmentTypeLabel,
  resolveSmartInputToAttachment,
} from "@/lib/smart-attachment";
import { getWallService } from "@/lib/data/wall-service";
import { CameraCapture } from "./attachments/CameraCapture";
import { VideoRecorder } from "./attachments/VideoRecorder";
import { AudioRecorder } from "./attachments/AudioRecorder";
import { ScreenRecorder } from "./attachments/ScreenRecorder";
import { DrawingCanvas } from "./attachments/DrawingCanvas";
import { LocationPicker } from "./attachments/LocationPicker";
import {
  MediaSearchPanel,
  type MediaSearchKind,
} from "./attachments/MediaSearchPanel";

interface PostComposerModalProps {
  open: boolean;
  wallId: string;
  sectionId: string;
  sectionTitle: string;
  authorUid: string;
  authorName: string;
  authorRole: "instructor" | "student";
  editingPost?: Post | null;
  movableSections?: Section[];
  onClose: () => void;
}

type ToolView =
  | "none"
  | "camera"
  | "video"
  | "audio"
  | "screen"
  | "draw"
  | "location"
  | "web_search";

export function PostComposerModal({
  open,
  wallId,
  sectionId,
  sectionTitle,
  authorUid,
  authorName,
  authorRole,
  editingPost,
  movableSections = [],
  onClose,
}: PostComposerModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [targetSectionId, setTargetSectionId] = useState(
    editingPost?.sectionId || sectionId
  );
  const [title, setTitle] = useState(editingPost?.title || "");
  const [body, setBody] = useState(editingPost?.body || "");
  const [color, setColor] = useState<CardColorId>(editingPost?.color || "white");
  const [attachment, setAttachment] = useState<PostAttachment | undefined>(
    editingPost?.attachment
  );
  const [poll, setPoll] = useState<PollData | undefined>(editingPost?.poll);
  const [toolView, setToolView] = useState<ToolView>("none");
  const [smartInput, setSmartInput] = useState("");
  const [quickSearchSeed, setQuickSearchSeed] = useState("");
  const [busyMessage, setBusyMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [dismissedAutoUrl, setDismissedAutoUrl] = useState<string | null>(null);

  const pasteUploadRef = useRef<((files: File[]) => void) | null>(null);

  // Support direct Ctrl+V / Cmd+V screenshot & image pasting anywhere in the composer
  useEffect(() => {
    if (!open || toolView === "draw") return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (busyMessage) return;
      const items = e.clipboardData?.items;
      const imageFiles: File[] = [];
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item.kind === "file") {
            const f = item.getAsFile();
            if (f) imageFiles.push(f);
          }
        }
      }
      if (imageFiles.length === 0 && e.clipboardData?.files?.length) {
        for (let i = 0; i < e.clipboardData.files.length; i += 1) {
          imageFiles.push(e.clipboardData.files[i]);
        }
      }
      if (imageFiles.length === 0) return;

      e.preventDefault();
      const normalized = imageFiles.map((f) => {
        if (f.type.startsWith("image/") && (!f.name || f.name === "image.png")) {
          const ext = f.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
          return new File([f], `screenshot_${Date.now()}.${ext}`, {
            type: f.type,
          });
        }
        return f;
      });
      pasteUploadRef.current?.(normalized);
    };

    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [open, toolView, busyMessage]);

  if (!open) return null;

  const svc = getWallService();

  const uploadBlobAsAttachment = async (
    blob: Blob,
    fileName: string,
    type: AttachmentType,
    durationSec?: number,
    publishImmediately = false
  ) => {
    if (blob.size > MAX_UPLOAD_BYTES) {
      setErrorMsg(`檔案大小不可超過 ${formatFileSize(MAX_UPLOAD_BYTES)}。`);
      return;
    }
    setErrorMsg("");
    setBusyMessage(
      publishImmediately ? "正在上傳並發佈至牆面..." : "正在自動辨識並上傳檔案..."
    );
    try {
      const uploaded = await svc.uploadMedia(wallId, authorUid, blob, fileName);
      const nextAttachment: PostAttachment = {
        type,
        url: uploaded.url,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
        durationSec,
      };

      if (publishImmediately && !editingPost) {
        await svc.createPost({
          wallId,
          sectionId: targetSectionId,
          authorUid,
          authorName,
          authorRole,
          title: title.trim(),
          body: body.trim(),
          color,
          attachment: nextAttachment,
          poll,
        });
        onClose();
        return;
      }

      setAttachment(nextAttachment);
      setToolView("none");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "上傳失敗，請重試");
    } finally {
      setBusyMessage("");
    }
  };

  /** Auto-detect single or multiple files: 2+ images -> album, video -> video, audio -> audio, else upload */
  const handleFilesAutoUpload = async (files: File[]) => {
    if (!files.length) return;
    setErrorMsg("");

    // Multiple images -> automatically create Album (max 10 to match Firestore rules)
    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (files.length > 1 && imageFiles.length >= 2) {
      const limited = imageFiles.slice(0, 10);
      for (const f of limited) {
        if (f.size > MAX_UPLOAD_BYTES) {
          setErrorMsg(`檔案「${f.name}」超過 ${formatFileSize(MAX_UPLOAD_BYTES)} 上限。`);
          return;
        }
      }
      setBusyMessage(`正在上傳 ${limited.length} 張相簿圖片...`);
      try {
        const urls: string[] = [];
        for (const f of limited) {
          const uploaded = await svc.uploadMedia(wallId, authorUid, f, f.name);
          urls.push(uploaded.url);
        }
        setAttachment({
          type: "album",
          urls,
          title: `多圖相簿（${urls.length} 張圖片）`,
        });
        setToolView("none");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "相簿上傳失敗");
      } finally {
        setBusyMessage("");
      }
      return;
    }

    const file = files[0];
    const detectedType = detectAttachmentTypeForFile(file);
    await uploadBlobAsAttachment(file, file.name, detectedType);
  };

  pasteUploadRef.current = (files) => {
    void handleFilesAutoUpload(files);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!list.length) return;
    await handleFilesAutoUpload(list);
  };

  const handleDragOver = (e: React.DragEvent<HTMLFormElement>) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      if (!isDraggingFile) setIsDraggingFile(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLFormElement>) => {
    if (!e.dataTransfer.files?.length) return;
    e.preventDefault();
    setIsDraggingFile(false);
    if (busyMessage) return;
    await handleFilesAutoUpload(Array.from(e.dataTransfer.files));
  };

  const handleSmartDetect = async (raw: string, allowWebSearchFallback = true) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setErrorMsg("");
    setBusyMessage("正在自動判別連結與格式...");
    try {
      const detected = await resolveSmartInputToAttachment(trimmed);
      if (detected) {
        setAttachment(detected);
        setSmartInput("");
        setDismissedAutoUrl(null);
        setToolView("none");
        return;
      }
      if (allowWebSearchFallback) {
        setQuickSearchSeed(trimmed);
        setToolView("web_search");
      }
    } finally {
      setBusyMessage("");
    }
  };

  const handleBodyPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (attachment || busyMessage) return;
    const pastedText = e.clipboardData?.getData("text/plain")?.trim();
    if (!pastedText) return;
    const candidate =
      extractLocationFromInput(pastedText)
        ? pastedText
        : extractFirstUrlFromText(pastedText);
    if (candidate && candidate !== dismissedAutoUrl) {
      void handleSmartDetect(candidate, false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let finalAttachment = attachment;
    let finalBody = body.trim();

    // Auto-detect if user typed a URL/location in smartInput OR directly in body without clicking detect
    if (!finalAttachment) {
      const pendingSmart = smartInput.trim();
      const bodyCandidate =
        extractLocationFromInput(finalBody)
          ? finalBody
          : extractFirstUrlFromText(finalBody);

      const toDetect =
        pendingSmart ||
        (bodyCandidate && bodyCandidate !== dismissedAutoUrl ? bodyCandidate : "");

      if (toDetect) {
        setBusyMessage("正在自動判別連結與格式...");
        const detected = await resolveSmartInputToAttachment(toDetect);
        if (detected) {
          finalAttachment = detected;
          // If the body was ONLY the raw URL/coordinates, keep it clean (no duplicate raw URL text)
          if (!pendingSmart && finalBody === toDetect) {
            finalBody = "";
          }
        }
      }
    }

    if (!title.trim() && !finalBody && !finalAttachment && !poll) {
      setBusyMessage("");
      setErrorMsg("請至少輸入標題、內容，或貼上連結／上傳檔案。");
      return;
    }

    setBusyMessage(editingPost ? "儲存修改中..." : "發佈貼文中...");
    try {
      if (editingPost) {
        await svc.updatePost(wallId, editingPost.id, {
          sectionId: targetSectionId,
          title: title.trim(),
          body: finalBody,
          color,
          attachment: finalAttachment,
          poll,
        });
      } else {
        await svc.createPost({
          wallId,
          sectionId: targetSectionId,
          authorUid,
          authorName,
          authorRole,
          title: title.trim(),
          body: finalBody,
          color,
          attachment: finalAttachment,
          poll,
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "發佈失敗，請確認區段是否仍開放投稿"
      );
    } finally {
      setBusyMessage("");
    }
  };

  if (toolView === "draw") {
    return (
      <DrawingCanvas
        busy={Boolean(busyMessage)}
        errorMsg={errorMsg}
        onSaved={(blob, name) => uploadBlobAsAttachment(blob, name, "draw")}
        onCancel={() => setToolView("none")}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border bg-white text-slate-900 shadow-2xl transition sm:max-h-[90vh] sm:rounded-3xl ${
          isDraggingFile
            ? "border-indigo-500 ring-4 ring-indigo-500/30"
            : "border-slate-200"
        }`}
      >
        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-indigo-600/15 backdrop-blur-[1px]">
            <div className="rounded-2xl border-2 border-dashed border-indigo-500 bg-white/95 px-6 py-4 text-center shadow-lg">
              <Upload className="mx-auto h-7 w-7 text-indigo-600" />
              <p className="mt-1.5 text-sm font-bold text-indigo-700">
                放開滑鼠即可自動辨識並上傳（多張圖片自動建立相簿）
              </p>
            </div>
          </div>
        )}

        {/* Fixed Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              張貼至：{sectionTitle}
            </span>
            <h2 className="mt-1 text-lg font-bold sm:text-xl">
              {editingPost ? "編輯貼文卡片" : "新增貼文卡片"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Hidden multi-file input (auto-detects image/album/video/audio/document) */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {movableSections.length > 1 && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="shrink-0 font-bold text-slate-600">所屬區段：</span>
              <select
                value={targetSectionId}
                onChange={(e) => setTargetSectionId(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
              >
                {movableSections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Title & Body (Body also auto-detects pasted URLs / locations / Ctrl+V screenshots!) */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="輸入標題（選填）"
            maxLength={160}
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base font-bold text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />

          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onPaste={handleBodyPaste}
            placeholder="寫下你的想法、貼上任意連結／YouTube／Google 地圖，或直接按 Ctrl+V 貼上截圖..."
            maxLength={4000}
            className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-base text-slate-800 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:text-sm"
          />

          {/* Current Attachment Preview Card */}
          {(attachment || poll) && toolView === "none" && (
            <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 text-sm">
              {attachment?.url &&
                (attachment.type === "camera" ||
                  attachment.type === "draw" ||
                  attachment.type === "image_search" ||
                  attachment.type === "gif" ||
                  attachment.mimeType?.startsWith("image/")) && (
                  <div className="overflow-hidden rounded-xl bg-slate-900">
                    <img
                      src={attachment.url}
                      alt="附件預覽"
                      className="max-h-48 w-full object-contain"
                    />
                  </div>
                )}
              {attachment?.type === "youtube" && attachment.thumbnailUrl && (
                <div className="overflow-hidden rounded-xl bg-slate-900">
                  <img
                    src={attachment.thumbnailUrl}
                    alt="YouTube 預覽"
                    className="max-h-40 w-full object-cover"
                  />
                </div>
              )}
              {attachment?.type === "album" && attachment.urls?.[0] && (
                <div className="grid grid-cols-4 gap-1.5">
                  {attachment.urls.slice(0, 4).map((u, i) => (
                    <img
                      key={i}
                      src={u}
                      alt={`相簿 ${i + 1}`}
                      className="h-16 w-full rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {poll
                      ? "投票"
                      : attachment
                        ? `自動判別：${getAttachmentTypeLabel(attachment)}`
                        : ""}
                  </span>
                  <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                    {poll
                      ? `${poll.question}（${poll.options.length} 個選項）`
                      : attachment?.title ||
                        attachment?.placeName ||
                        attachment?.linkedWallTitle ||
                        attachment?.fileName ||
                        attachment?.url ||
                        "已附加多媒體內容（點下方「發佈貼文」即貼到牆上）"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (attachment?.url) {
                      setDismissedAutoUrl(attachment.url);
                    }
                    setAttachment(undefined);
                    setPoll(undefined);
                  }}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-100 hover:text-rose-600"
                  title="移除附件"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Unified Smart Auto-Detect Upload Bar (Replaces 15-button menu!) */}
          {toolView === "none" && (
            <div className="space-y-2.5 rounded-2xl border border-dashed border-indigo-200 bg-slate-50/80 p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100">
                  <Sparkles className="h-4 w-4 shrink-0 text-indigo-500" />
                  <input
                    type="text"
                    value={smartInput}
                    onChange={(e) => setSmartInput(e.target.value)}
                    onPaste={(e) => {
                      const text = e.clipboardData?.getData("text/plain")?.trim();
                      if (
                        text &&
                        (extractLocationFromInput(text) ||
                          extractFirstUrlFromText(text))
                      ) {
                        e.preventDefault();
                        void handleSmartDetect(text, false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSmartDetect(smartInput, true);
                      }
                    }}
                    placeholder="貼上連結、YouTube、Drive、地圖／座標，或輸入關鍵字搜尋..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 placeholder-slate-400 outline-none sm:text-sm"
                  />
                  {smartInput.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleSmartDetect(smartInput, true)}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-500"
                    >
                      <Check className="h-3 w-3" />
                      辨識
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500"
                >
                  <Upload className="h-3.5 w-3.5" />
                  選擇檔案上傳
                </button>
              </div>

              {/* Explicit Accepted Formats Notice */}
              <p className="text-[11px] leading-relaxed text-slate-500">
                <span className="font-bold text-indigo-700">自動判別支援格式：</span>
                {ACCEPTED_FORMATS_SUMMARY}（單檔上限 {formatFileSize(MAX_UPLOAD_BYTES)}）
              </p>

              {/* Compact Inline Live Capture Tools (hardware / live creation only) */}
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2">
                <span className="mr-1 text-[11px] font-semibold text-slate-400">
                  現場創作：
                </span>
                <button
                  type="button"
                  onClick={() => setToolView("camera")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Camera className="h-3 w-3 text-sky-600" />
                  拍照
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("video")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Video className="h-3 w-3 text-sky-600" />
                  錄影
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("audio")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Mic className="h-3 w-3 text-sky-600" />
                  錄音
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("screen")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Monitor className="h-3 w-3 text-sky-600" />
                  錄螢幕
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("draw")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Brush className="h-3 w-3 text-violet-600" />
                  塗鴉
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("location")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <MapPin className="h-3 w-3 text-orange-500" />
                  定位
                </button>
              </div>
            </div>
          )}

          {toolView === "camera" && (
            <CameraCapture
              busy={Boolean(busyMessage)}
              onCaptured={(blob, name, publishImmediately) =>
                uploadBlobAsAttachment(
                  blob,
                  name,
                  "camera",
                  undefined,
                  publishImmediately
                )
              }
              onCancel={() => setToolView("none")}
            />
          )}

          {toolView === "video" && (
            <VideoRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "video", dur)
              }
              onCancel={() => setToolView("none")}
            />
          )}

          {toolView === "audio" && (
            <AudioRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "audio", dur)
              }
              onCancel={() => setToolView("none")}
            />
          )}

          {toolView === "screen" && (
            <ScreenRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "screen", dur)
              }
              onCancel={() => setToolView("none")}
            />
          )}

          {toolView === "location" && (
            <LocationPicker
              onSelected={(place) => {
                setAttachment({
                  type: "location",
                  placeName: place.placeName,
                  address: place.address,
                  lat: place.lat,
                  lng: place.lng,
                });
                setToolView("none");
              }}
              onCancel={() => setToolView("none")}
            />
          )}

          {toolView === "web_search" && (
            <MediaSearchPanel
              kind={"web_search" as MediaSearchKind}
              initialQuery={quickSearchSeed}
              onSelect={(selectedAtt) => {
                setAttachment(selectedAtt);
                if (!title.trim() && selectedAtt.title) {
                  setTitle(selectedAtt.title.slice(0, 120));
                }
                setToolView("none");
                setQuickSearchSeed("");
              }}
              onCancel={() => {
                setQuickSearchSeed("");
                setToolView("none");
              }}
            />
          )}

          {/* Error / Busy Feedback */}
          {busyMessage && (
            <div className="flex items-center gap-2 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-700">
              <Loader2 className="h-4 w-4 animate-spin" />
              {busyMessage}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Fixed Footer: Card Color + Submit */}
        <div className="pb-safe flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-4 pt-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500">卡片色：</span>
            {CARD_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColor(c.id)}
                title={c.label}
                className={`h-6 w-6 rounded-full border transition ${
                  color === c.id
                    ? "scale-110 border-indigo-600 ring-2 ring-indigo-200"
                    : "border-slate-300"
                }`}
                style={{ backgroundColor: c.swatch }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={Boolean(busyMessage) || toolView !== "none"}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-40"
              title={
                toolView !== "none" ? "請先完成上方創作工具的確認按鈕" : undefined
              }
            >
              {toolView !== "none"
                ? "請先確認上方內容"
                : editingPost
                  ? "儲存變更"
                  : "發佈貼文"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
