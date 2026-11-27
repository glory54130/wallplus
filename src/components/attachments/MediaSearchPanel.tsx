"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  Youtube,
} from "lucide-react";
import type { PostAttachment } from "@/types/wallplus";
import { extractYouTubeId, normalizeUrl } from "@/lib/utils";

export type MediaSearchKind = "youtube" | "image_search" | "gif" | "web_search";

interface MediaSearchPanelProps {
  kind: MediaSearchKind;
  initialQuery?: string;
  onSelect: (attachment: PostAttachment) => void;
  onCancel: () => void;
}

interface YTItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnailUrl: string;
  url: string;
}

interface ImgItem {
  url: string;
  thumbnailUrl: string;
  title: string;
  source?: string;
}

interface WebItem {
  title: string;
  url: string;
  description: string;
}

const CONFIG: Record<
  MediaSearchKind,
  {
    label: string;
    placeholder: string;
    endpoint: string;
    quickTags: string[];
    accentBg: string;
    borderClass: string;
  }
> = {
  youtube: {
    label: "搜尋 YouTube 影片",
    placeholder: "輸入關鍵字搜尋影片，或直接貼上 YouTube 網址...",
    endpoint: "/api/search/youtube",
    quickTags: ["AI 教學", "簡報技巧", "破冰遊戲", "輕音樂"],
    accentBg: "bg-red-600 hover:bg-red-500",
    borderClass: "border-orange-200 bg-orange-50/40",
  },
  image_search: {
    label: "站內影像搜尋",
    placeholder: "輸入中英文關鍵字搜尋圖片，或直接貼上圖片網址...",
    endpoint: "/api/search/images",
    quickTags: ["台北", "coffee", "classroom", "nature", "teamwork"],
    accentBg: "bg-orange-500 hover:bg-orange-400",
    borderClass: "border-orange-200 bg-orange-50/40",
  },
  gif: {
    label: "搜尋 GIF 動圖",
    placeholder: "輸入英文關鍵字搜尋 GIF（如 cat, happy），或貼上 GIF 網址...",
    endpoint: "/api/search/gif",
    quickTags: ["cat", "happy", "fireworks", "earth", "wave"],
    accentBg: "bg-orange-500 hover:bg-orange-400",
    borderClass: "border-orange-200 bg-orange-50/40",
  },
  web_search: {
    label: "站內網路搜尋",
    placeholder: "輸入關鍵字搜尋網頁，或直接貼上網址...",
    endpoint: "/api/search/web",
    quickTags: ["生成式 AI", "設計思考", "教學法", "腦力激盪"],
    accentBg: "bg-indigo-600 hover:bg-indigo-500",
    borderClass: "border-indigo-200 bg-indigo-50/40",
  },
};

export function MediaSearchPanel({
  kind,
  initialQuery = "",
  onSelect,
  onCancel,
}: MediaSearchPanelProps) {
  const cfg = CONFIG[kind];
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [ytResults, setYtResults] = useState<YTItem[]>([]);
  const [imgResults, setImgResults] = useState<ImgItem[]>([]);
  const [webResults, setWebResults] = useState<WebItem[]>([]);
  const [error, setError] = useState("");

  const runSearch = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    setError("");

    // Smart direct URL paste support right inside the search bar!
    const maybeUrl = normalizeUrl(q);
    if (maybeUrl) {
      if (kind === "youtube") {
        const ytId = extractYouTubeId(maybeUrl);
        if (ytId) {
          onSelect({
            type: "youtube",
            url: maybeUrl,
            youtubeId: ytId,
            thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
            title: "YouTube 影片",
          });
          return;
        }
      } else if (kind === "image_search" || kind === "gif") {
        onSelect({
          type: kind,
          url: maybeUrl,
          title: kind === "gif" ? "GIF 動圖" : "網路圖片",
        });
        return;
      } else if (kind === "web_search") {
        onSelect({
          type: "web_search",
          url: maybeUrl,
          title: maybeUrl,
        });
        return;
      }
    }

    setLoading(true);
    setSearched(true);
    try {
      const res = await fetch(`${cfg.endpoint}?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error("搜尋服務暫時忙碌，請稍後再試");
      const data = (await res.json()) as { results?: unknown[] };
      const list = data.results || [];
      if (kind === "youtube") setYtResults(list as YTItem[]);
      else if (kind === "web_search") setWebResults(list as WebItem[]);
      else setImgResults(list as ImgItem[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "搜尋失敗，請稍後再試");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim()) {
      void runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, kind]);

  const Icon =
    kind === "youtube"
      ? Youtube
      : kind === "image_search"
      ? ImageIcon
      : kind === "gif"
      ? Film
      : Globe;

  return (
    <div className={`space-y-3 rounded-2xl border p-4 ${cfg.borderClass}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Icon className="h-4 w-4 text-orange-600" />
          <span>{cfg.label}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          ← 返回選單
        </button>
      </div>

      {/* Search Bar (div + Enter handler to avoid nested <form>) */}
      <div className="flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void runSearch(query);
              }
            }}
            placeholder={cfg.placeholder}
            className="w-full py-2 text-base outline-none sm:text-sm"
          />
        </div>
        <button
          type="button"
          disabled={loading || !query.trim()}
          onClick={() => void runSearch(query)}
          className={`flex shrink-0 items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold text-white transition disabled:opacity-40 ${cfg.accentBg}`}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          搜尋
        </button>
      </div>

      {/* Quick Keyword Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-500">熱門試搜：</span>
        {cfg.quickTags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => {
              setQuery(tag);
              void runSearch(tag);
            }}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700"
          >
            {tag}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          搜尋中...
        </div>
      )}

      {/* YouTube Visual Results Grid */}
      {!loading && kind === "youtube" && ytResults.length > 0 && (
        <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
          {ytResults.map((vid) => (
            <button
              key={vid.videoId}
              type="button"
              onClick={() =>
                onSelect({
                  type: "youtube",
                  url: vid.url,
                  youtubeId: vid.videoId,
                  thumbnailUrl: vid.thumbnailUrl,
                  title: vid.title,
                })
              }
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:border-red-400 hover:shadow-md"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                <img
                  src={vid.thumbnailUrl}
                  alt={vid.title}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition group-hover:opacity-100">
                  <span className="rounded-full bg-red-600 p-2 text-white shadow">
                    <Play className="h-4 w-4 fill-current" />
                  </span>
                </div>
                {vid.duration && (
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {vid.duration}
                  </span>
                )}
              </div>
              <div className="p-2">
                <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-800">
                  {vid.title}
                </p>
                {vid.channel && (
                  <p className="mt-0.5 truncate text-[10px] text-slate-500">
                    {vid.channel}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Image & GIF Visual Results Grid */}
      {!loading && (kind === "image_search" || kind === "gif") && imgResults.length > 0 && (
        <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3">
          {imgResults.map((img, idx) => (
            <button
              key={`${img.url}-${idx}`}
              type="button"
              onClick={() =>
                onSelect({
                  type: kind,
                  url: img.url,
                  thumbnailUrl: img.thumbnailUrl,
                  title: img.title,
                })
              }
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left transition hover:border-indigo-500 hover:ring-2 hover:ring-indigo-200"
            >
              <img
                src={img.thumbnailUrl}
                alt={img.title}
                loading="lazy"
                className="h-full w-full object-cover transition group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-1.5 opacity-90">
                <p className="truncate text-[10px] font-medium text-white">
                  {img.title}
                </p>
              </div>
              <span className="absolute right-1.5 top-1.5 rounded-full bg-indigo-600 p-1 text-white opacity-0 shadow transition group-hover:opacity-100">
                <Check className="h-3 w-3" />
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Web Search Results List */}
      {!loading && kind === "web_search" && webResults.length > 0 && (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
          {webResults.map((item, idx) => (
            <button
              key={`${item.url}-${idx}`}
              type="button"
              onClick={() =>
                onSelect({
                  type: "web_search",
                  url: item.url,
                  title: item.title,
                  description: item.description,
                })
              }
              className="flex w-full items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40"
            >
              <div className="min-w-0 flex-1">
                <p className="line-clamp-1 text-xs font-bold text-indigo-900">
                  {item.title}
                </p>
                {item.description && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                    {item.description}
                  </p>
                )}
                <p className="mt-1 truncate text-[10px] text-slate-400">
                  {item.url}
                </p>
              </div>
              <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading &&
        searched &&
        ((kind === "youtube" && ytResults.length === 0) ||
          ((kind === "image_search" || kind === "gif") && imgResults.length === 0) ||
          (kind === "web_search" && webResults.length === 0)) && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/80 py-6 text-center text-xs text-slate-500">
            找不到相符結果，試著換個關鍵字（GIF 建議用英文關鍵字），或直接貼上網址按搜尋！
          </div>
        )}
    </div>
  );
}
