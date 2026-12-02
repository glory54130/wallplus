"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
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
import {
  extractGoogleDriveFileId,
  extractYouTubeId,
  formatFileSize,
  isLikelyGifUrl,
  isLikelyImageUrl,
  normalizeUrl,
} from "@/lib/utils";
import { getWallService } from "@/lib/data/wall-service";
import { AttachmentPicker } from "./AttachmentPicker";
import { CameraCapture } from "./attachments/CameraCapture";
import { VideoRecorder } from "./attachments/VideoRecorder";
import { AudioRecorder } from "./attachments/AudioRecorder";
import { ScreenRecorder } from "./attachments/ScreenRecorder";
import { DrawingCanvas } from "./attachments/DrawingCanvas";
import { PollBuilder } from "./attachments/PollBuilder";
import { AlbumUploader } from "./attachments/AlbumUploader";
import { LocationPicker } from "./attachments/LocationPicker";
import { WallplusPicker } from "./attachments/WallplusPicker";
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

type ToolView = "none" | "picker" | AttachmentType;

const URL_TOOL_CONFIG: Record<
  "link" | "gdrive",
  {
    title: string;
    placeholder: string;
    helperLabel?: string;
    helperUrl?: string;
    note?: string;
  }
> = {
  link: {
    title: "貼上網頁連結",
    placeholder: "https://example.com/article",
    note: "系統會自動抓取網頁標題與預覽縮圖",
  },
  gdrive: {
    title: "嵌入 Google Drive 檔案（支援卡片內展開預覽）",
    placeholder: "貼上 Google Drive / Docs / Slides / Sheets 共用連結",
    helperLabel: "開啟我的 Google Drive",
    helperUrl: "https://drive.google.com",
    note: "請確認檔案權限設為「知道連結的任何人皆可檢視」，貼文卡片將支援一鍵展開預覽",
  },
};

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
  const [urlInput, setUrlInput] = useState("");
  const [quickSearchSeed, setQuickSearchSeed] = useState("");
  const [busyMessage, setBusyMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const pasteUploadRef = useRef<((blob: Blob, fileName: string) => void) | null>(
    null
  );

  // Support direct Ctrl+V / Cmd+V screenshot & image pasting anywhere in the composer
  useEffect(() => {
    if (!open || toolView === "draw") return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (busyMessage) return;
      const items = e.clipboardData?.items;
      let imageFile: File | null = null;
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item.kind === "file" && item.type.startsWith("image/")) {
            imageFile = item.getAsFile();
            if (imageFile) break;
          }
        }
      }
      if (!imageFile && e.clipboardData?.files?.length) {
        for (let i = 0; i < e.clipboardData.files.length; i += 1) {
          const f = e.clipboardData.files[i];
          if (f.type.startsWith("image/")) {
            imageFile = f;
            break;
          }
        }
      }
      if (!imageFile) return;

      e.preventDefault();
      const ext =
        imageFile.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
      const fileName =
        imageFile.name && imageFile.name !== "image.png"
          ? imageFile.name
          : `screenshot_${Date.now()}.${ext}`;
      pasteUploadRef.current?.(imageFile, fileName);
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
    setBusyMessage(publishImmediately ? "正在上傳並發佈至牆面..." : "正在上傳檔案...");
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

  pasteUploadRef.current = (blob, fileName) => {
    void uploadBlobAsAttachment(blob, fileName, "upload");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadBlobAsAttachment(file, file.name, "upload");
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
    const file = e.dataTransfer.files[0];
    if (!file) return;
    await uploadBlobAsAttachment(file, file.name, "upload");
  };

  const handleAlbumConfirm = async (files: File[]) => {
    setErrorMsg("");
    setBusyMessage(`正在上傳 ${files.length} 張相簿圖片...`);
    try {
      const urls: string[] = [];
      for (const f of files) {
        const uploaded = await svc.uploadMedia(wallId, authorUid, f, f.name);
        urls.push(uploaded.url);
      }
      setAttachment({
        type: "album",
        urls,
        title: `相簿（${urls.length} 張圖片）`,
      });
      setToolView("none");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "相簿上傳失敗");
    } finally {
      setBusyMessage("");
    }
  };

  const resolveSmartUrl = async (
    raw: string,
    forcedType?: "link" | "gdrive"
  ) => {
    const normalized = normalizeUrl(raw);
    if (!normalized) {
      // Built-in Phase 2 in-app web search right inside Wallplus!
      setQuickSearchSeed(raw.trim());
      setToolView("web_search");
      return;
    }

    setErrorMsg("");
    const ytId = extractYouTubeId(normalized);
    if (!forcedType && ytId) {
      setAttachment({
        type: "youtube",
        url: normalized,
        youtubeId: ytId,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        title: "YouTube 影片",
      });
      setToolView("none");
      setUrlInput("");
      return;
    }

    const driveId = extractGoogleDriveFileId(normalized);
    if (forcedType === "gdrive" || (!forcedType && driveId)) {
      setAttachment({
        type: "gdrive",
        url: normalized,
        gdriveFileId: driveId || undefined,
        title: "Google Drive 檔案",
      });
      setToolView("none");
      setUrlInput("");
      return;
    }

    if (!forcedType && isLikelyGifUrl(normalized)) {
      setAttachment({
        type: "gif",
        url: normalized,
        title: "GIF 動圖",
      });
      setToolView("none");
      setUrlInput("");
      return;
    }

    if (!forcedType && isLikelyImageUrl(normalized)) {
      setAttachment({
        type: "image_search",
        url: normalized,
        title: "網路圖片",
      });
      setToolView("none");
      setUrlInput("");
      return;
    }

    // Fetch link metadata via /api/link-preview
    setBusyMessage("正在擷取網頁預覽資訊...");
    try {
      const res = await fetch("/api/link-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalized }),
      });
      const meta = (await res.json()) as {
        title?: string;
        description?: string;
        thumbnailUrl?: string;
      };
      setAttachment({
        type: "link",
        url: normalized,
        title: meta.title || normalized,
        description: meta.description,
        thumbnailUrl: meta.thumbnailUrl,
      });
      setToolView("none");
      setUrlInput("");
    } catch {
      setAttachment({
        type: "link",
        url: normalized,
        title: normalized,
      });
      setToolView("none");
      setUrlInput("");
    } finally {
      setBusyMessage("");
    }
  };

  const handleSelectTool = (type: AttachmentType) => {
    setErrorMsg("");
    setUrlInput("");
    setQuickSearchSeed("");
    if (type === "upload") {
      fileInputRef.current?.click();
      return;
    }
    setToolView(type);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim() && !attachment && !poll) {
      setErrorMsg("請至少輸入標題、內容，或附上一個多媒體／投票附件。");
      return;
    }
    setBusyMessage(editingPost ? "儲存修改中..." : "發佈貼文中...");
    try {
      if (editingPost) {
        await svc.updatePost(wallId, editingPost.id, {
          sectionId: targetSectionId,
          title: title.trim(),
          body: body.trim(),
          color,
          attachment,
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
          body: body.trim(),
          color,
          attachment,
          poll,
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "發佈失敗，請確認區段是否仍開放投稿");
    } finally {
      setBusyMessage("");
    }
  };

  const isUrlTool = toolView === "link" || toolView === "gdrive";
  const isMediaSearchTool =
    toolView === "youtube" ||
    toolView === "image_search" ||
    toolView === "gif" ||
    toolView === "web_search";

  if (toolView === "draw") {
    return (
      <DrawingCanvas
        busy={Boolean(busyMessage)}
        errorMsg={errorMsg}
        onSaved={(blob, name) => uploadBlobAsAttachment(blob, name, "draw")}
        onCancel={() => setToolView("picker")}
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
                放開滑鼠即可附加截圖或檔案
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

        {/* Hidden file input for "上傳" */}
        <input
          ref={fileInputRef}
          type="file"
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

          {/* Title & Body */}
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
            placeholder="寫下你的想法、問題或分享內容...（支援直接按 Ctrl+V 貼上截圖）"
            maxLength={4000}
            className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-base text-slate-800 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:text-sm"
          />

          {/* Current Attachment / Poll Preview Card (with visual thumbnail!) */}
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
                  <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    {poll ? "投票" : attachment?.type}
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

          {/* Attachment Picker Trigger OR Active Tool Panel */}
          {toolView === "none" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Paperclip className="h-4 w-4 shrink-0 text-indigo-500" />
                <span>可直接按 Ctrl+V 貼上截圖、拖曳檔案，或附加拍照、錄影、塗鴉、YouTube 等</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  快速上傳
                </button>
                <button
                  type="button"
                  onClick={() => setToolView("picker")}
                  className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  開啟 15 項附件選單
                </button>
              </div>
            </div>
          )}

          {toolView === "picker" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-inner">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">選擇附加內容</span>
                <button
                  type="button"
                  onClick={() => setToolView("none")}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  收合
                </button>
              </div>
              <AttachmentPicker
                onSelectType={handleSelectTool}
                onQuickPasteOrSearch={(raw) => resolveSmartUrl(raw)}
              />
            </div>
          )}

          {toolView === "camera" && (
            <CameraCapture
              busy={Boolean(busyMessage)}
              onCaptured={(blob, name, publishImmediately) =>
                uploadBlobAsAttachment(blob, name, "camera", undefined, publishImmediately)
              }
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "video" && (
            <VideoRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "video", dur)
              }
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "audio" && (
            <AudioRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "audio", dur)
              }
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "screen" && (
            <ScreenRecorder
              onRecorded={(blob, name, dur) =>
                uploadBlobAsAttachment(blob, name, "screen", dur)
              }
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "poll" && (
            <PollBuilder
              initial={poll}
              onConfirm={(p) => {
                setPoll(p);
                setAttachment({ type: "poll", title: p.question });
                setToolView("none");
              }}
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "album" && (
            <AlbumUploader
              onConfirm={handleAlbumConfirm}
              onCancel={() => setToolView("picker")}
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
              onCancel={() => setToolView("picker")}
            />
          )}

          {toolView === "wallplus" && (
            <WallplusPicker
              currentWallId={wallId}
              onSelected={(w) => {
                setAttachment({
                  type: "wallplus",
                  linkedWallId: w.id,
                  linkedWallTitle: w.title,
                  description: w.description,
                });
                setToolView("none");
              }}
              onCancel={() => setToolView("picker")}
            />
          )}

          {isMediaSearchTool && (
            <MediaSearchPanel
              kind={toolView as MediaSearchKind}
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
                setToolView("picker");
              }}
            />
          )}

          {isUrlTool && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-800">
                  {URL_TOOL_CONFIG[toolView].title}
                </p>
                {URL_TOOL_CONFIG[toolView].helperUrl && (
                  <a
                    href={URL_TOOL_CONFIG[toolView].helperUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    {URL_TOOL_CONFIG[toolView].helperLabel}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder={URL_TOOL_CONFIG[toolView].placeholder}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => resolveSmartUrl(urlInput, toolView)}
                  disabled={!urlInput.trim()}
                  className="flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  <Check className="h-4 w-4" />
                  套用
                </button>
              </div>

              {URL_TOOL_CONFIG[toolView].note && (
                <p className="text-xs text-slate-500">
                  {URL_TOOL_CONFIG[toolView].note}
                </p>
              )}

              <button
                type="button"
                onClick={() => setToolView("picker")}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                ← 返回 15 項附件選單
              </button>
            </div>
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
              disabled={
                Boolean(busyMessage) ||
                (toolView !== "none" && toolView !== "picker")
              }
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-40"
              title={
                toolView !== "none" && toolView !== "picker"
                  ? "請先完成上方附件工具的確認按鈕"
                  : undefined
              }
            >
              {toolView !== "none" && toolView !== "picker"
                ? "請先確認上方附件"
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
