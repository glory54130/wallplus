"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  HardDrive,
  MapPin,
  Sparkles,
} from "lucide-react";
import type { PostAttachment } from "@/types/wallplus";
import { formatDuration, formatFileSize } from "@/lib/utils";

interface AttachmentRendererProps {
  attachment?: PostAttachment;
  fallbackAlt?: string;
  compact?: boolean;
}

export function AttachmentRenderer({
  attachment: att,
  fallbackAlt = "附件內容",
  compact = false,
}: AttachmentRendererProps) {
  const [albumIdx, setAlbumIdx] = useState(0);
  const [showDrivePreview, setShowDrivePreview] = useState(false);

  if (!att) return null;

  const imgMaxH = compact ? "max-h-44" : "max-h-64";
  const marginTop = compact ? "mt-1.5" : "mt-2.5";

  if (att.type === "youtube" && att.youtubeId) {
    const safeYtId = /^[a-zA-Z0-9_-]{11}$/.test(att.youtubeId) ? att.youtubeId : null;
    if (!safeYtId) return null;
    return (
      <div
        className={`${marginTop} overflow-hidden rounded-xl border border-slate-200 bg-black`}
      >
        <iframe
          src={`https://www.youtube.com/embed/${safeYtId}`}
          title={att.title || "YouTube"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="aspect-video w-full border-0"
        />
      </div>
    );
  }

  if (
    (att.type === "camera" ||
      att.type === "draw" ||
      att.type === "image_search" ||
      att.type === "gif") &&
    att.url
  ) {
    return (
      <a
        href={att.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className={`${marginTop} block overflow-hidden rounded-xl border border-slate-200 bg-slate-100`}
      >
        <img
          src={att.url}
          alt={att.title || fallbackAlt}
          draggable={false}
          className={`${imgMaxH} w-full object-cover`}
        />
      </a>
    );
  }

  if (att.type === "album" && att.urls && att.urls.length > 0) {
    const safeIdx = albumIdx % att.urls.length;
    return (
      <div
        className={`relative ${marginTop} overflow-hidden rounded-xl border border-slate-200 bg-slate-900`}
      >
        <img
          src={att.urls[safeIdx]}
          alt={`相簿第 ${safeIdx + 1} 張`}
          className={`${compact ? "h-40" : "h-56"} w-full object-contain`}
        />
        {att.urls.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setAlbumIdx(
                  (i) => (i - 1 + att.urls!.length) % att.urls!.length
                )
              }
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAlbumIdx((i) => (i + 1) % att.urls!.length)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
              {safeIdx + 1} / {att.urls.length}
            </span>
          </>
        )}
      </div>
    );
  }

  if ((att.type === "video" || att.type === "screen") && att.url) {
    return (
      <div
        className={`${marginTop} overflow-hidden rounded-xl border border-slate-200 bg-black`}
      >
        <video src={att.url} controls className={`${imgMaxH} w-full`} />
        {att.durationSec ? (
          <div className="bg-slate-900 px-2.5 py-1 text-[10px] text-slate-300">
            {att.type === "screen" ? "螢幕錄製" : "影片"} ·{" "}
            {formatDuration(att.durationSec)}
          </div>
        ) : null}
      </div>
    );
  }

  if (att.type === "audio" && att.url) {
    return (
      <div
        className={`${marginTop} rounded-xl border border-sky-200 bg-sky-50/70 p-2`}
      >
        <audio src={att.url} controls className="w-full" />
        {att.durationSec ? (
          <p className="mt-1 text-[10px] text-slate-500">
            語音錄製 · {formatDuration(att.durationSec)}
          </p>
        ) : null}
      </div>
    );
  }

  if (att.type === "upload" && att.url) {
    if (att.mimeType?.startsWith("image/")) {
      return (
        <a
          href={att.url}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className={`${marginTop} block overflow-hidden rounded-xl border border-slate-200`}
        >
          <img
            src={att.url}
            alt={att.fileName || "上傳圖片"}
            draggable={false}
            className={`${imgMaxH} w-full object-cover`}
          />
        </a>
      );
    }
    if (att.mimeType?.startsWith("video/")) {
      return (
        <div
          className={`${marginTop} overflow-hidden rounded-xl border border-slate-200 bg-black`}
        >
          <video src={att.url} controls className={`${imgMaxH} w-full`} />
        </div>
      );
    }
    if (att.mimeType?.startsWith("audio/")) {
      return (
        <div
          className={`${marginTop} rounded-xl border border-sky-200 bg-sky-50/70 p-2`}
        >
          <audio src={att.url} controls className="w-full" />
        </div>
      );
    }
    return (
      <a
        href={att.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className={`${marginTop} flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/80 p-2.5 transition hover:bg-slate-50`}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
          <FileText className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-slate-800">
            {att.fileName || "附件檔案"}
          </p>
          <p className="text-[10px] text-slate-500">
            {formatFileSize(att.fileSize)} · 點擊開啟或下載
          </p>
        </div>
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </a>
    );
  }

  if (att.type === "wallplus" && att.linkedWallId) {
    return (
      <Link
        href={`/wall/${att.linkedWallId}`}
        draggable={false}
        className={`${marginTop} flex items-center gap-2.5 rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 p-2.5 transition hover:brightness-95`}
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
          <Sparkles className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-bold uppercase text-violet-600">
            Wallplus 互動牆
          </span>
          <p className="truncate text-xs font-bold text-slate-900">
            {att.linkedWallTitle || att.linkedWallId}
          </p>
        </div>
        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-violet-500" />
      </Link>
    );
  }

  if (att.type === "gdrive" && att.url) {
    return (
      <div
        className={`${marginTop} overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/70`}
      >
        <div className="flex items-center gap-2.5 p-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <HardDrive className="h-3.5 w-3.5" />
          </div>
          <a
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            className="min-w-0 flex-1 hover:underline"
          >
            <p className="truncate text-xs font-bold text-slate-800">
              {att.title || "Google Drive 雲端檔案"}
            </p>
            <p className="truncate text-[10px] text-slate-500">{att.url}</p>
          </a>
          <a
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            className="shrink-0 text-emerald-600 hover:text-emerald-700"
            title="開新分頁開啟"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        {att.gdriveFileId && /^[a-zA-Z0-9_-]{10,120}$/.test(att.gdriveFileId) && (
          <div className="border-t border-emerald-200/70 bg-white/70 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => setShowDrivePreview((v) => !v)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {showDrivePreview ? "收合檔案預覽 ▲" : "展開雲端檔案預覽 ▼"}
            </button>
            {showDrivePreview && (
              <iframe
                src={`https://drive.google.com/file/d/${att.gdriveFileId}/preview`}
                title={att.title || "Google Drive 預覽"}
                className="mt-2 h-48 w-full rounded-lg border border-slate-200 bg-white"
                allow="autoplay"
              />
            )}
          </div>
        )}
      </div>
    );
  }

  if (att.type === "location") {
    const hasCoords =
      att.lat !== undefined &&
      att.lng !== undefined &&
      !(att.lat === 0 && att.lng === 0);
    const mapHref =
      att.url ||
      (hasCoords
        ? `https://www.google.com/maps/search/?api=1&query=${att.lat},${att.lng}`
        : "#");
    return (
      <div
        className={`${marginTop} overflow-hidden rounded-xl border border-orange-200 bg-white`}
      >
        {hasCoords && (
          <iframe
            title={att.placeName || "地圖位置"}
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${att.lng! - 0.01},${att.lat! - 0.008},${att.lng! + 0.01},${att.lat! + 0.008}&layer=mapnik&marker=${att.lat},${att.lng}`}
            className={`${compact ? "h-28" : "h-36"} w-full border-0`}
          />
        )}
        <a
          href={mapHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-orange-50"
        >
          <span className="flex items-center gap-1.5 truncate font-bold text-slate-800">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
            <span className="truncate">{att.placeName || att.title || "地圖定位"}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        </a>
      </div>
    );
  }

  if ((att.type === "link" || att.type === "web_search") && att.url) {
    return (
      <a
        href={att.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        className={`${marginTop} block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-indigo-300`}
      >
        {att.thumbnailUrl && (
          <img
            src={att.thumbnailUrl}
            alt={att.title || ""}
            draggable={false}
            className={`${compact ? "max-h-28" : "max-h-36"} w-full object-cover`}
          />
        )}
        <div className="p-2.5">
          <p className="line-clamp-2 text-xs font-bold text-slate-800">
            {att.title || att.url}
          </p>
          {att.description && !compact && (
            <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
              {att.description}
            </p>
          )}
          <p className="mt-1 flex items-center gap-1 truncate text-[10px] text-indigo-600">
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{att.url}</span>
          </p>
        </div>
      </a>
    );
  }

  return null;
}
