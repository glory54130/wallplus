"use client";

import React, { useEffect, useState } from "react";
import { Globe, Loader2, Search } from "lucide-react";
import type { PostAttachment } from "@/types/wallplus";
import { getAuthHeaders } from "@/lib/client-auth-header";
import { normalizeUrl } from "@/lib/utils";

export type MediaSearchKind = "web_search";

interface MediaSearchPanelProps {
  kind: MediaSearchKind;
  initialQuery?: string;
  onSelect: (attachment: PostAttachment) => void;
  onCancel: () => void;
}

interface WebItem {
  title: string;
  url: string;
  description: string;
}

const QUICK_TAGS = ["生成式 AI", "設計思考", "教學法", "腦力激盪"];

export function MediaSearchPanel({
  kind,
  initialQuery = "",
  onSelect,
  onCancel,
}: MediaSearchPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [webResults, setWebResults] = useState<WebItem[]>([]);
  const [error, setError] = useState("");

  const runSearch = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    setError("");

    const maybeUrl = normalizeUrl(q);
    if (maybeUrl) {
      onSelect({
        type: "web_search",
        url: maybeUrl,
        title: maybeUrl,
      });
      return;
    }

    setLoading(true);
    setSearched(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/search/web?q=${encodeURIComponent(q)}`, {
        headers: authHeaders,
      });
      if (!res.ok) throw new Error("搜尋服務暫時忙碌，請稍後再試");
      const data = (await res.json()) as { results?: WebItem[] };
      setWebResults(data.results || []);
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

  return (
    <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <Globe className="h-4 w-4 text-indigo-600" />
          <span>站內網路搜尋</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          ← 返回選單
        </button>
      </div>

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
            placeholder="輸入關鍵字搜尋網頁，或直接貼上網址..."
            className="w-full py-2 text-base outline-none sm:text-sm"
          />
        </div>
        <button
          type="button"
          disabled={loading || !query.trim()}
          onClick={() => void runSearch(query)}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-500 disabled:opacity-40"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          搜尋
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-500">熱門試搜：</span>
        {QUICK_TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => {
              setQuery(tag);
              void runSearch(tag);
            }}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
          >
            {tag}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      {!loading && searched && webResults.length === 0 && !error && (
        <p className="py-6 text-center text-xs text-slate-500">
          找不到相關結果，請換個關鍵字試試看，或直接貼上網址
        </p>
      )}

      {webResults.length > 0 && (
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {webResults.map((item) => (
            <button
              key={item.url}
              type="button"
              onClick={() =>
                onSelect({
                  type: "web_search",
                  url: item.url,
                  title: item.title,
                  description: item.description,
                })
              }
              className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40"
            >
              <p className="line-clamp-1 text-sm font-bold text-indigo-700">
                {item.title}
              </p>
              <p className="line-clamp-1 text-[11px] text-emerald-700">
                {item.url}
              </p>
              {item.description && (
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                  {item.description}
                </p>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
