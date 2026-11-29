"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  LayoutGrid,
  MapPin,
  Star,
  X,
} from "lucide-react";
import type {
  LiveActivity,
  LiveActivityResponse,
  LiveActivitySummary,
} from "@/types/wallplus";
import { computeActivitySummary } from "@/lib/live-analytics";
import { WordCloudView } from "./WordCloudView";

interface ActivityResultsViewProps {
  activity: LiveActivity;
  /** Live responses array (for instructor / projection view). If omitted, uses activity.summary */
  responses?: LiveActivityResponse[];
  dark?: boolean;
  /** Whether to highlight correct answers for choice questions */
  showCorrectAnswer?: boolean;
}

export function ActivityResultsView({
  activity,
  responses,
  dark = false,
  showCorrectAnswer = false,
}: ActivityResultsViewProps) {
  const [shortViewMode, setShortViewMode] = useState<"cloud" | "cards">("cloud");
  const [lightboxImg, setLightboxImg] = useState<{
    url: string;
    authorName: string;
  } | null>(null);

  const summary: LiveActivitySummary = useMemo(() => {
    if (responses) return computeActivitySummary(activity, responses);
    return (
      activity.summary || {
        responseCount: 0,
        updatedAt: activity.updatedAt,
      }
    );
  }, [activity, responses]);

  const revealCorrect =
    showCorrectAnswer ||
    activity.status === "revealed" ||
    activity.status === "closed";

  // 1. Poll & Choice Bar Chart
  if (activity.type === "poll" || activity.type === "choice") {
    const options = activity.options || [];
    const counts = summary.optionCounts || {};
    const totalRespondents = Math.max(summary.responseCount, 1);

    return (
      <div className="space-y-3">
        {activity.type === "choice" &&
          revealCorrect &&
          typeof summary.correctRate === "number" && (
            <div
              className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold ${
                dark
                  ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                  : "border border-emerald-200 bg-emerald-50 text-emerald-700"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                正解：{(activity.correctOptions || []).join("、")}
              </span>
              <span>全班答對率：{summary.correctRate}%</span>
            </div>
          )}

        <div className="space-y-2.5">
          {options.map((opt) => {
            const count = counts[opt] || 0;
            const pct =
              summary.responseCount > 0
                ? Math.round((count / totalRespondents) * 100)
                : 0;
            const isCorrect =
              activity.type === "choice" &&
              revealCorrect &&
              (activity.correctOptions || []).includes(opt);

            return (
              <div
                key={opt}
                className={`relative overflow-hidden rounded-xl border px-3.5 py-2.5 ${
                  isCorrect
                    ? dark
                      ? "border-emerald-400/60 bg-emerald-950/50"
                      : "border-emerald-400 bg-emerald-50/70"
                    : dark
                      ? "border-white/10 bg-white/5"
                      : "border-slate-200 bg-slate-50"
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isCorrect
                      ? dark
                        ? "bg-emerald-500/30"
                        : "bg-emerald-200/80"
                      : dark
                        ? "bg-indigo-500/30"
                        : "bg-indigo-100/90"
                  }`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between gap-2 text-sm font-bold">
                  <span className="flex items-center gap-2">
                    {isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    <span className={dark ? "text-white" : "text-slate-900"}>
                      {opt}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-xs font-extrabold ${
                      dark ? "text-slate-200" : "text-slate-700"
                    }`}
                  >
                    {count} 票 ({pct}%)
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. Rating Scale Distribution
  if (activity.type === "rating") {
    const max = activity.ratingMax || 5;
    const avg = summary.averageRating || 0;
    const dist = summary.ratingDistribution || {};
    const maxBucket = Math.max(...Object.values(dist), 1);

    return (
      <div className="space-y-4">
        <div
          className={`flex flex-wrap items-center justify-center gap-4 rounded-2xl border p-5 ${
            dark
              ? "border-amber-400/20 bg-amber-500/10"
              : "border-amber-200 bg-amber-50/70"
          }`}
        >
          <div className="flex items-baseline gap-1.5">
            <span className="text-4xl font-black text-amber-500">
              {avg.toFixed(1)}
            </span>
            <span
              className={`text-sm font-bold ${
                dark ? "text-amber-200/80" : "text-amber-700"
              }`}
            >
              / {max}
            </span>
          </div>
          {max === 5 && (
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`h-6 w-6 ${
                    n <= Math.round(avg)
                      ? "fill-amber-400 text-amber-400"
                      : dark
                        ? "text-white/20"
                        : "text-slate-300"
                  }`}
                />
              ))}
            </div>
          )}
          <span
            className={`text-xs font-semibold ${
              dark ? "text-slate-300" : "text-slate-600"
            }`}
          >
            （共 {summary.responseCount} 人評分）
          </span>
        </div>

        <div className="flex h-36 items-end justify-between gap-1.5 rounded-2xl border border-slate-200/20 bg-black/5 px-3 pt-4 pb-2">
          {Array.from({ length: max }, (_, i) => i + 1).map((score) => {
            const c = dist[String(score)] || 0;
            const hPct = Math.round((c / maxBucket) * 100);
            return (
              <div
                key={score}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              >
                <span
                  className={`text-[10px] font-bold ${
                    dark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {c > 0 ? c : ""}
                </span>
                <div
                  className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-amber-500 to-yellow-400 transition-all duration-500"
                  style={{ height: `${Math.max(hPct, c > 0 ? 8 : 2)}%` }}
                />
                <span
                  className={`text-xs font-extrabold ${
                    dark ? "text-white" : "text-slate-800"
                  }`}
                >
                  {score}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. Short Answer (Word Cloud + Response Cards)
  if (activity.type === "short_answer") {
    const texts = responses
      ? responses
          .filter((r) => r.text?.trim())
          .map((r) => ({ authorName: r.authorName, text: r.text!.trim() }))
      : summary.sampleTexts || [];

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span
            className={`text-xs font-semibold ${
              dark ? "text-slate-300" : "text-slate-500"
            }`}
          >
            共 {texts.length} 則文字回覆
          </span>
          <div
            className={`inline-flex rounded-xl p-0.5 text-xs font-bold ${
              dark ? "bg-white/10" : "bg-slate-100"
            }`}
          >
            <button
              type="button"
              onClick={() => setShortViewMode("cloud")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                shortViewMode === "cloud"
                  ? dark
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-indigo-700 shadow-sm"
                  : dark
                    ? "text-slate-300"
                    : "text-slate-500"
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              文字雲
            </button>
            <button
              type="button"
              onClick={() => setShortViewMode("cards")}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                shortViewMode === "cards"
                  ? dark
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-indigo-700 shadow-sm"
                  : dark
                    ? "text-slate-300"
                    : "text-slate-500"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              卡片牆
            </button>
          </div>
        </div>

        {shortViewMode === "cloud" ? (
          <WordCloudView words={summary.topWords || []} dark={dark} />
        ) : texts.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            尚無學員提交文字作答
          </p>
        ) : (
          <div className="grid max-h-[360px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {texts.map((t, idx) => (
              <div
                key={`${t.authorName}-${idx}`}
                className={`rounded-xl border p-3 text-sm ${
                  dark
                    ? "border-white/10 bg-white/5 text-white"
                    : "border-slate-200 bg-white text-slate-800 shadow-sm"
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{t.text}</p>
                <p
                  className={`mt-1.5 text-[11px] font-semibold ${
                    dark ? "text-indigo-300" : "text-indigo-600"
                  }`}
                >
                  — {t.authorName}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 4. Hotspot Pin Map on Screenshot
  if (activity.type === "hotspot") {
    const pins = summary.hotspots || [];
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              dark ? "text-rose-300" : "text-rose-600"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            共標記 {pins.length} 個熱點位置
          </span>
        </div>
        {activity.screenshotUrl ? (
          <div className="relative overflow-hidden rounded-2xl border border-slate-200/30 bg-slate-950">
            <img
              src={activity.screenshotUrl}
              alt={activity.title}
              className="block max-h-[420px] w-full object-contain"
            />
            {pins.map((p, idx) => (
              <div
                key={`${p.authorName}-${idx}`}
                title={p.authorName}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              >
                <span className="absolute -inset-2.5 rounded-full bg-rose-500/30 blur-[2px]" />
                <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-rose-500 shadow-md" />
              </div>
            ))}
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-400">
            此題未附截圖底圖
          </p>
        )}
      </div>
    );
  }

  // 5. Handwriting / Drawing Gallery
  if (activity.type === "handwriting") {
    const drawings = responses
      ? responses
          .filter((r) => r.drawingUrl)
          .map((r) => ({ authorName: r.authorName, imageUrl: r.drawingUrl! }))
      : summary.sampleDrawings || [];

    return (
      <div className="space-y-3">
        <p
          className={`text-xs font-semibold ${
            dark ? "text-slate-300" : "text-slate-500"
          }`}
        >
          共收到 {drawings.length} 份手寫／圈畫作品（點圖放大）
        </p>

        {drawings.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            尚無學員提交手寫作答
          </p>
        ) : (
          <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
            {drawings.map((d, idx) => (
              <button
                key={`${d.authorName}-${idx}`}
                type="button"
                onClick={() =>
                  setLightboxImg({ url: d.imageUrl, authorName: d.authorName })
                }
                className={`group overflow-hidden rounded-xl border text-left transition hover:ring-2 hover:ring-indigo-500 ${
                  dark
                    ? "border-white/15 bg-slate-900"
                    : "border-slate-200 bg-white shadow-sm"
                }`}
              >
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <img
                    src={d.imageUrl}
                    alt={`${d.authorName} 的電寫作答`}
                    className="h-full w-full object-contain transition group-hover:scale-105"
                  />
                </div>
                <div
                  className={`truncate px-2.5 py-1.5 text-xs font-bold ${
                    dark ? "text-slate-200" : "text-slate-700"
                  }`}
                >
                  {d.authorName}
                </div>
              </button>
            ))}
          </div>
        )}

        {lightboxImg && (
          <div
            onClick={() => setLightboxImg(null)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-slate-900 p-3 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between px-1 text-white">
                <span className="text-sm font-bold">
                  ✏️ {lightboxImg.authorName} 的作答
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxImg(null)}
                  className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <img
                src={lightboxImg.url}
                alt={lightboxImg.authorName}
                className="max-h-[78vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
