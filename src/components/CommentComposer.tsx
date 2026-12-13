"use client";

import React, { useRef, useState } from "react";
import {
  Brush,
  Camera,
  Loader2,
  MapPin,
  Mic,
  Monitor,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Video,
} from "lucide-react";
import {
  MAX_UPLOAD_BYTES,
  type AttachmentType,
  type PostAttachment,
} from "@/types/wallplus";
import { formatFileSize } from "@/lib/utils";
import {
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

interface CommentComposerProps {
  wallId: string;
  postId: string;
  currentUid?: string;
  currentName?: string;
  isInstructor: boolean;
  onRequireJoin: () => void;
}

type CommentToolView =
  | "none"
  | "camera"
  | "video"
  | "audio"
  | "screen"
  | "draw"
  | "location";

export function CommentComposer({
  wallId,
  postId,
  currentUid,
  currentName,
  isInstructor,
  onRequireJoin,
}: CommentComposerProps) {
  const svc = getWallService();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<PostAttachment | undefined>(
    undefined
  );
  const [showTools, setShowTools] = useState(false);
  const [toolView, setToolView] = useState<CommentToolView>("none");
  const [busyMessage, setBusyMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [dismissedUrl, setDismissedUrl] = useState<string | null>(null);

  const ensureJoined = (): { uid: string; name: string } | null => {
    if (!currentUid || !currentName) {
      onRequireJoin();
      return null;
    }
    return { uid: currentUid, name: currentName };
  };

  const uploadBlob = async (
    blob: Blob,
    fileName: string,
    type: AttachmentType,
    durationSec?: number
  ) => {
    const user = ensureJoined();
    if (!user) return;
    if (blob.size > MAX_UPLOAD_BYTES) {
      setErrorMsg(`檔案大小不可超過 ${formatFileSize(MAX_UPLOAD_BYTES)}。`);
      return;
    }
    setErrorMsg("");
    setBusyMessage("正在上傳附件...");
    try {
      const uploaded = await svc.uploadMedia(wallId, user.uid, blob, fileName);
      setAttachment({
        type,
        url: uploaded.url,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
        durationSec,
      });
      setToolView("none");
      setShowTools(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "上傳失敗，請重試");
    } finally {
      setBusyMessage("");
    }
  };

  const handleFilesAutoUpload = async (files: File[]) => {
    if (!files.length) return;
    const user = ensureJoined();
    if (!user) return;
    setErrorMsg("");

    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (files.length > 1 && imageFiles.length >= 2) {
      const limited = imageFiles.slice(0, 12);
      for (const f of limited) {
        if (f.size > MAX_UPLOAD_BYTES) {
          setErrorMsg(`「${f.name}」超過 ${formatFileSize(MAX_UPLOAD_BYTES)}。`);
          return;
        }
      }
      setBusyMessage(`正在上傳 ${limited.length} 張圖片...`);
      try {
        const urls: string[] = [];
        for (const f of limited) {
          const uploaded = await svc.uploadMedia(wallId, user.uid, f, f.name);
          urls.push(uploaded.url);
        }
        setAttachment({
          type: "album",
          urls,
          title: `多圖相簿（${urls.length} 張圖片）`,
        });
        setShowTools(false);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "相簿上傳失敗");
      } finally {
        setBusyMessage("");
      }
      return;
    }

    const file = files[0];
    const detectedType = detectAttachmentTypeForFile(file);
    await uploadBlob(file, file.name, detectedType);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (!list.length) return;
    await handleFilesAutoUpload(list);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (busyMessage) return;

    // 1. Check clipboard for pasted image/screenshot/file
    const items = e.clipboardData?.items;
    const pastedFiles: File[] = [];
    if (items) {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === "file") {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      const normalized = pastedFiles.map((f) => {
        if (f.type.startsWith("image/") && (!f.name || f.name === "image.png")) {
          const ext = f.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
          return new File([f], `comment_shot_${Date.now()}.${ext}`, {
            type: f.type,
          });
        }
        return f;
      });
      await handleFilesAutoUpload(normalized);
      return;
    }

    // 2. Auto-detect pasted URL / YouTube / Google Drive / Google Maps / Coordinates
    if (!attachment) {
      const pastedText = e.clipboardData?.getData("text/plain")?.trim();
      if (!pastedText) return;
      const candidate = extractLocationFromInput(pastedText)
        ? pastedText
        : extractFirstUrlFromText(pastedText);
      if (candidate && candidate !== dismissedUrl) {
        setBusyMessage("正在自動判別連結...");
        try {
          const detected = await resolveSmartInputToAttachment(candidate);
          if (detected) {
            setAttachment(detected);
            setDismissedUrl(null);
          }
        } finally {
          setBusyMessage("");
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLFormElement>) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      if (!isDragging) setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLFormElement>) => {
    if (!e.dataTransfer.files?.length) return;
    e.preventDefault();
    setIsDragging(false);
    if (busyMessage) return;
    await handleFilesAutoUpload(Array.from(e.dataTransfer.files));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyMessage || toolView !== "none") return;

    const user = ensureJoined();
    if (!user) return;

    let finalAttachment = attachment;
    let finalText = text.trim();

    // Auto-detect URL / coordinates typed directly in comment text
    if (!finalAttachment && finalText) {
      const candidate = extractLocationFromInput(finalText)
        ? finalText
        : extractFirstUrlFromText(finalText);
      if (candidate && candidate !== dismissedUrl) {
        setBusyMessage("正在自動判別連結...");
        try {
          const detected = await resolveSmartInputToAttachment(candidate);
          if (detected) {
            finalAttachment = detected;
            if (finalText === candidate) {
              finalText = "";
            }
          }
        } finally {
          setBusyMessage("");
        }
      }
    }

    if (!finalText && !finalAttachment) return;

    setErrorMsg("");
    setBusyMessage("發送留言中...");
    try {
      await svc.addComment(wallId, postId, {
        authorUid: user.uid,
        authorName: user.name,
        authorRole: isInstructor ? "instructor" : "student",
        text: finalText,
        attachment: finalAttachment,
      });
      setText("");
      setAttachment(undefined);
      setDismissedUrl(null);
      setShowTools(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "留言失敗，請重試");
    } finally {
      setBusyMessage("");
    }
  };

  if (toolView === "draw") {
    return (
      <DrawingCanvas
        busy={Boolean(busyMessage)}
        errorMsg={errorMsg}
        onSaved={(blob, name) => uploadBlob(blob, name, "draw")}
        onCancel={() => setToolView("none")}
      />
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`space-y-1.5 rounded-xl pt-1 transition ${
        isDragging ? "bg-indigo-50 p-1.5 ring-2 ring-indigo-400" : ""
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Attachment Preview Chip */}
      {attachment && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-1.5 text-[11px]">
          <div className="flex min-w-0 items-center gap-2">
            {attachment.url &&
              (attachment.type === "camera" ||
                attachment.type === "draw" ||
                attachment.type === "image_search" ||
                attachment.type === "gif" ||
                attachment.mimeType?.startsWith("image/")) && (
                <img
                  src={attachment.url}
                  alt="留言預覽"
                  className="h-8 w-8 shrink-0 rounded object-cover"
                />
              )}
            <div className="min-w-0">
              <span className="inline-block rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                {getAttachmentTypeLabel(attachment)}
              </span>
              <p className="truncate font-semibold text-slate-700">
                {attachment.title ||
                  attachment.placeName ||
                  attachment.fileName ||
                  attachment.url ||
                  "已附加內容"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (attachment.url) setDismissedUrl(attachment.url);
              setAttachment(undefined);
            }}
            className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
            title="移除附件"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Input Row */}
      <div className="flex w-full items-center gap-1 max-[480px]:gap-1.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={Boolean(busyMessage)}
          title="上傳任意檔案（圖片／多圖相簿／影片／音訊／文件）"
          className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-40 max-[480px]:p-2"
        >
          <Paperclip className="h-3 w-3 max-[480px]:h-3.5 max-[480px]:w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setShowTools((v) => !v)}
          disabled={Boolean(busyMessage)}
          title="開啟現場拍照／錄影／錄音／塗鴉／定位工具"
          className={`shrink-0 rounded-lg border p-1.5 transition disabled:opacity-40 max-[480px]:p-2 ${
            showTools
              ? "border-indigo-400 bg-indigo-50 text-indigo-600"
              : "border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:text-indigo-600"
          }`}
        >
          <Plus className="h-3 w-3 max-[480px]:h-3.5 max-[480px]:w-3.5" />
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
          placeholder="留言、貼上連結／定位，或 Ctrl+V 貼截圖..."
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] outline-none focus:border-indigo-400 max-[480px]:px-2.5 max-[480px]:py-2 max-[480px]:text-base"
        />

        <button
          type="submit"
          disabled={
            Boolean(busyMessage) ||
            toolView !== "none" ||
            (!text.trim() && !attachment)
          }
          className="shrink-0 rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-500 disabled:opacity-40 max-[480px]:p-2"
        >
          {busyMessage ? (
            <Loader2 className="h-3 w-3 animate-spin max-[480px]:h-3.5 max-[480px]:w-3.5" />
          ) : (
            <Send className="h-3 w-3 max-[480px]:h-3.5 max-[480px]:w-3.5" />
          )}
        </button>
      </div>

      {/* Expandable Live Capture Tools + Accepted Formats Hint */}
      {showTools && toolView === "none" && (
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setToolView("camera")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <Camera className="h-3 w-3 text-sky-600" />
              拍照
            </button>
            <button
              type="button"
              onClick={() => setToolView("video")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <Video className="h-3 w-3 text-sky-600" />
              錄影
            </button>
            <button
              type="button"
              onClick={() => setToolView("audio")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <Mic className="h-3 w-3 text-sky-600" />
              錄音
            </button>
            <button
              type="button"
              onClick={() => setToolView("screen")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <Monitor className="h-3 w-3 text-sky-600" />
              錄螢幕
            </button>
            <button
              type="button"
              onClick={() => setToolView("draw")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <Brush className="h-3 w-3 text-violet-600" />
              塗鴉
            </button>
            <button
              type="button"
              onClick={() => setToolView("location")}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-indigo-300"
            >
              <MapPin className="h-3 w-3 text-orange-500" />
              定位
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            自動判別：Ctrl+V 截圖、拖曳檔案（圖／相簿／影／音／PDF）、連結、YouTube、Drive、Google 地圖／座標
          </p>
        </div>
      )}

      {/* Active Hardware Capture Tool inside Comment Drawer */}
      {toolView === "camera" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <CameraCapture
            busy={Boolean(busyMessage)}
            onCaptured={(blob, name) => uploadBlob(blob, name, "camera")}
            onCancel={() => setToolView("none")}
          />
        </div>
      )}
      {toolView === "video" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <VideoRecorder
            onRecorded={(blob, name, dur) => uploadBlob(blob, name, "video", dur)}
            onCancel={() => setToolView("none")}
          />
        </div>
      )}
      {toolView === "audio" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <AudioRecorder
            onRecorded={(blob, name, dur) => uploadBlob(blob, name, "audio", dur)}
            onCancel={() => setToolView("none")}
          />
        </div>
      )}
      {toolView === "screen" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <ScreenRecorder
            onRecorded={(blob, name, dur) => uploadBlob(blob, name, "screen", dur)}
            onCancel={() => setToolView("none")}
          />
        </div>
      )}
      {toolView === "location" && (
        <div className="rounded-xl border border-slate-200 bg-white p-2">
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
              setShowTools(false);
            }}
            onCancel={() => setToolView("none")}
          />
        </div>
      )}

      {busyMessage && (
        <p className="text-[10px] font-medium text-indigo-600">{busyMessage}</p>
      )}
      {errorMsg && (
        <p className="text-[10px] font-medium text-rose-600">{errorMsg}</p>
      )}
    </form>
  );
}
