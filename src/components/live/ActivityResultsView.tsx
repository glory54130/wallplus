"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  LayoutGrid,
  MapPin,
  Puzzle,
  Star,
  X,
  XCircle,
} from "lucide-react";
import type {
  LiveActivity,
  LiveActivityResponse,
  LiveActivitySummary,
} from "@/types/wallplus";
import { computeActivitySummary, getZoneCorrectIds } from "@/lib/live-analytics";
import { DragItemMiniThumb } from "./DragDropQuestionEditor";
import { WordCloudView } from "./WordCloudView";

interface ActivityResultsViewProps {
  activity: LiveActivity;
  /** Live responses array (for instructor / projection view). If omitted, uses activity.summary */
  responses?: LiveActivityResponse[];
  dark?: boolean;
  /** Whether to highlight correct answers for choice / ordering / handwriting questions */
  showCorrectAnswer?: boolean;
  /** Instructor callback to grade a student's response (e.g., handwriting) */
  onGradeResponse?: (uid: string, isCorrect: boolean | null) => Promise<void> | void;
}

export function ActivityResultsView({
  activity,
  responses,
  dark = false,
  showCorrectAnswer = false,
  onGradeResponse,
}: ActivityResultsViewProps) {
  const [shortViewMode, setShortViewMode] = useState<"cloud" | "cards">("cloud");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [gradingUid, setGradingUid] = useState<string | null>(null);

  const handleGrade = async (uid: string, nextVal: boolean | null) => {
    if (!onGradeResponse) return;
    setGradingUid(uid);
    try {
      await onGradeResponse(uid, nextVal);
    } finally {
      setGradingUid(null);
    }
  };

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

  // 5. Handwriting / Drawing Gallery (with instructor grading & lightbox navigation)
  if (activity.type === "handwriting") {
    const drawings: Array<{
      uid?: string;
      authorName: string;
      imageUrl: string;
      isCorrect?: boolean;
    }> = responses
      ? responses
          .filter((r) => r.drawingUrl)
          .map((r) => ({
            uid: r.uid,
            authorName: r.authorName,
            imageUrl: r.drawingUrl!,
            isCorrect: r.isCorrect,
          }))
      : summary.sampleDrawings || [];

    const canGrade = Boolean(onGradeResponse && responses);
    const activeLightbox =
      lightboxIdx !== null && drawings[lightboxIdx] ? drawings[lightboxIdx] : null;
    const gradedCount = drawings.filter((d) => typeof d.isCorrect === "boolean").length;
    const correctCount = drawings.filter((d) => d.isCorrect === true).length;

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={`text-xs font-semibold ${
              dark ? "text-slate-300" : "text-slate-500"
            }`}
          >
            共收到 {drawings.length} 份電寫作品（點圖放大{canGrade ? "並可逐份批改加分" : ""}）
          </p>
          {gradedCount > 0 && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                dark
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              已批改 {gradedCount}/{drawings.length} 份 · 答對 {correctCount} 人（
              {Math.round((correctCount / gradedCount) * 100)}%）
            </span>
          )}
        </div>

        {drawings.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            尚無學員提交電寫作答
          </p>
        ) : (
          <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
            {drawings.map((d, idx) => {
              const isBusy = Boolean(d.uid && gradingUid === d.uid);
              return (
                <div
                  key={`${d.uid || d.authorName}-${idx}`}
                  className={`group overflow-hidden rounded-xl border transition ${
                    d.isCorrect === true
                      ? dark
                        ? "border-emerald-400/70 bg-emerald-950/40"
                        : "border-emerald-400 bg-emerald-50/40 shadow-sm"
                      : d.isCorrect === false
                        ? dark
                          ? "border-rose-400/60 bg-rose-950/30"
                          : "border-rose-300 bg-rose-50/40 shadow-sm"
                        : dark
                          ? "border-white/15 bg-slate-900"
                          : "border-slate-200 bg-white shadow-sm"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="relative block aspect-video w-full overflow-hidden bg-slate-100 text-left"
                  >
                    <img
                      src={d.imageUrl}
                      alt={`${d.authorName} 的電寫作答`}
                      className="h-full w-full object-contain transition group-hover:scale-105"
                    />
                    {d.isCorrect === true && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
                        <Check className="h-3 w-3" />
                        正確 +40
                      </span>
                    )}
                    {d.isCorrect === false && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
                        <X className="h-3 w-3" />
                        再加油
                      </span>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5">
                    <span
                      className={`truncate text-xs font-bold ${
                        dark ? "text-slate-200" : "text-slate-700"
                      }`}
                    >
                      {d.authorName}
                    </span>

                    {canGrade && d.uid && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleGrade(d.uid!, d.isCorrect === true ? null : true)
                          }
                          title={d.isCorrect === true ? "取消正確標記" : "批改為正確（加分至 40 分）"}
                          className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                            d.isCorrect === true
                              ? "bg-emerald-600 text-white shadow-sm"
                              : dark
                                ? "bg-white/10 text-emerald-300 hover:bg-emerald-600 hover:text-white"
                                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          正確
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            handleGrade(d.uid!, d.isCorrect === false ? null : false)
                          }
                          title={d.isCorrect === false ? "取消標記" : "標記為不正確"}
                          className={`inline-flex items-center rounded-lg p-1 text-[11px] font-bold transition disabled:opacity-50 ${
                            d.isCorrect === false
                              ? "bg-rose-600 text-white shadow-sm"
                              : dark
                                ? "bg-white/10 text-rose-300 hover:bg-rose-600 hover:text-white"
                                : "bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white"
                          }`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeLightbox && lightboxIdx !== null && (
          <div
            onClick={() => setLightboxIdx(null)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-slate-900 p-3 shadow-2xl"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-white">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">
                    ✏️ {activeLightbox.authorName} 的電寫作答（{lightboxIdx + 1} / {drawings.length}）
                  </span>
                  {activeLightbox.isCorrect === true && (
                    <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-xs font-extrabold text-emerald-300">
                      ✅ 已批改正確（+40 分）
                    </span>
                  )}
                  {activeLightbox.isCorrect === false && (
                    <span className="rounded-full bg-rose-500/25 px-2.5 py-0.5 text-xs font-extrabold text-rose-300">
                      ❌ 再接再厲
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {drawings.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxIdx((lightboxIdx - 1 + drawings.length) % drawings.length)
                        }
                        className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                        title="上一份"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxIdx((lightboxIdx + 1) % drawings.length)
                        }
                        className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                        title="下一份"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(null)}
                    className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl bg-white/5">
                <img
                  src={activeLightbox.imageUrl}
                  alt={activeLightbox.authorName}
                  className="max-h-[70vh] w-auto rounded-xl object-contain"
                />
              </div>

              {canGrade && activeLightbox.uid && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={gradingUid === activeLightbox.uid}
                    onClick={() =>
                      handleGrade(
                        activeLightbox.uid!,
                        activeLightbox.isCorrect === true ? null : true
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-extrabold transition disabled:opacity-50 ${
                      activeLightbox.isCorrect === true
                        ? "bg-emerald-500 text-white ring-2 ring-emerald-300"
                        : "bg-emerald-600/90 text-white hover:bg-emerald-500"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {activeLightbox.isCorrect === true ? "已標記正確（點擊取消）" : "✅ 批改正確（加分至 40 分）"}
                  </button>
                  <button
                    type="button"
                    disabled={gradingUid === activeLightbox.uid}
                    onClick={() =>
                      handleGrade(
                        activeLightbox.uid!,
                        activeLightbox.isCorrect === false ? null : false
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-50 ${
                      activeLightbox.isCorrect === false
                        ? "bg-rose-500 text-white ring-2 ring-rose-300"
                        : "bg-white/10 text-rose-200 hover:bg-rose-600 hover:text-white"
                    }`}
                  >
                    <XCircle className="h-4 w-4" />
                    {activeLightbox.isCorrect === false ? "已標記不正確（點擊取消）" : "標記不正確"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 6. Ordering / Drag-and-Drop Ranking Results
  if (activity.type === "ordering") {
    const ranks = summary.orderingRanks || [];
    const totalItems = Math.max((activity.options || []).length, ranks.length, 1);

    return (
      <div className="space-y-3">
        {activity.hasCorrectOrder &&
          revealCorrect &&
          activity.correctOptions &&
          activity.correctOptions.length > 0 && (
            <div
              className={`space-y-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                dark
                  ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                  : "border border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  標準正確順序：
                </span>
                {typeof summary.correctRate === "number" && (
                  <span>全班全對率：{summary.correctRate}%</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {activity.correctOptions.map((item, idx) => (
                  <span
                    key={`${item}-${idx}`}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                      dark ? "bg-emerald-500/30 text-white" : "bg-white text-emerald-800 shadow-xs"
                    }`}
                  >
                    <span className="opacity-70">{idx + 1}.</span>
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

        <div className="flex items-center justify-between text-xs">
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              dark ? "text-teal-300" : "text-teal-700"
            }`}
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            全班共識排序（依平均名次由前到後，共 {summary.responseCount} 人作答）
          </span>
        </div>

        {ranks.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            尚無學員提交排序結果
          </p>
        ) : (
          <div className="space-y-2">
            {ranks.map((r, idx) => {
              // Convert avgRank (1 = best, totalItems = worst) into a 15%..100% bar width
              const strength =
                summary.responseCount > 0 && totalItems > 1
                  ? Math.round(
                      ((totalItems - r.avgRank) / (totalItems - 1)) * 85 + 15
                    )
                  : summary.responseCount > 0
                    ? 100
                    : 0;
              const matchesCorrectPos =
                activity.hasCorrectOrder &&
                revealCorrect &&
                activity.correctOptions?.[idx] === r.item;

              return (
                <div
                  key={`${r.item}-${idx}`}
                  className={`relative overflow-hidden rounded-xl border px-3.5 py-2.5 ${
                    matchesCorrectPos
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
                      matchesCorrectPos
                        ? dark
                          ? "bg-emerald-500/30"
                          : "bg-emerald-200/70"
                        : dark
                          ? "bg-teal-500/30"
                          : "bg-teal-100/90"
                    }`}
                    style={{ width: `${strength}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2 text-sm font-bold">
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                          idx === 0
                            ? "bg-amber-400 text-slate-950"
                            : dark
                              ? "bg-white/15 text-white"
                              : "bg-slate-200 text-slate-800"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className={dark ? "text-white" : "text-slate-900"}>
                        {r.item}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-xs font-extrabold ${
                        dark ? "text-slate-200" : "text-slate-600"
                      }`}
                    >
                      {summary.responseCount > 0
                        ? `平均第 ${r.avgRank} 名 · ${r.firstPlaceCount} 人排第 1`
                        : "等待作答"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 7. Drag & Drop Matching / Classification Results on Background Image
  if (activity.type === "drag_drop" && activity.dragDropConfig) {
    const cfg = activity.dragDropConfig;
    const isCategory = cfg.mode === "category";
    const itemById = new Map(cfg.items.map((it) => [it.id, it]));
    const stats = summary.zoneStats || {};
    const totalResp = Math.max(summary.responseCount, 1);
    const hasGrading = cfg.zones.some((z) => getZoneCorrectIds(z).length > 0);

    return (
      <div className="space-y-3">
        {hasGrading && revealCorrect && typeof summary.correctRate === "number" && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-bold ${
              dark
                ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                : "border border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              已揭曉各{isCategory ? "分類區塊" : "格位"}正解與全班配對統計
            </span>
            <span>全班全對率：{summary.correctRate}%</span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs">
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
              dark ? "text-fuchsia-300" : "text-fuchsia-700"
            }`}
          >
            <Puzzle className="h-3.5 w-3.5" />
            共 {summary.responseCount} 位學員提交{isCategory ? "分類" : "配對"}
          </span>
        </div>

        {activity.screenshotUrl && (
          <div className="flex justify-center">
            <div className="relative inline-block max-w-full overflow-hidden rounded-2xl border border-slate-200/30 bg-slate-950">
              <img
                src={activity.screenshotUrl}
                alt={activity.title}
                className="block max-h-[380px] w-auto object-contain"
              />
              {cfg.zones.map((z) => {
                const counts = stats[z.id] || {};
                const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
                const topEntry = sorted[0];
                const topItem = topEntry ? itemById.get(topEntry[0]) : null;
                const topPct =
                  topEntry && summary.responseCount > 0
                    ? Math.round((topEntry[1] / totalResp) * 100)
                    : 0;
                const corIds = getZoneCorrectIds(z);
                const showCor = revealCorrect && corIds.length > 0;
                const corItems = corIds
                  .map((id) => itemById.get(id))
                  .filter((it): it is NonNullable<typeof it> => Boolean(it));
                const singleDisplayItem = showCor ? corItems[0] || null : topItem;
                const singleCorPct =
                  !isCategory && corIds[0] && summary.responseCount > 0
                    ? Math.round(((counts[corIds[0]] || 0) / totalResp) * 100)
                    : 0;
                const categoryPreviewItems = showCor
                  ? corItems
                  : sorted
                      .slice(0, 8)
                      .map(([id]) => itemById.get(id))
                      .filter((it): it is NonNullable<typeof it> => Boolean(it));

                return (
                  <div
                    key={z.id}
                    className={`absolute flex flex-col items-center justify-center overflow-hidden rounded-lg border-2 p-0.5 text-center shadow ${
                      showCor
                        ? "border-emerald-400 bg-emerald-500/25"
                        : topItem
                          ? "border-fuchsia-400 bg-fuchsia-500/20"
                          : "border-dashed border-white/70 bg-slate-900/50 text-white"
                    }`}
                    style={{
                      left: `${z.x * 100}%`,
                      top: `${z.y * 100}%`,
                      width: `${z.w * 100}%`,
                      height: `${z.h * 100}%`,
                    }}
                  >
                    {!isCategory && singleDisplayItem ? (
                      <>
                        {singleDisplayItem.imageUrl ? (
                          <img
                            src={singleDisplayItem.imageUrl}
                            alt={singleDisplayItem.label}
                            className="min-h-0 max-h-[76%] max-w-[92%] flex-1 rounded bg-white/95 object-contain p-0.5 shadow-xs"
                          />
                        ) : (
                          <div className="flex min-h-0 max-w-[94%] flex-1 items-center justify-center">
                            <DragItemMiniThumb item={singleDisplayItem} size="sm" />
                          </div>
                        )}
                        <span
                          className={`mt-0.5 max-w-full truncate rounded px-1 text-[9px] font-black leading-tight text-white shadow ${
                            showCor ? "bg-emerald-600/95" : "bg-fuchsia-600/95"
                          }`}
                        >
                          {showCor ? `✓ ${singleCorPct}%` : `${topPct}%`}
                        </span>
                      </>
                    ) : isCategory && categoryPreviewItems.length > 0 ? (
                      <>
                        <div className="flex min-h-0 w-full flex-1 flex-wrap content-center items-center justify-center gap-0.5 overflow-hidden p-0.5">
                          {categoryPreviewItems.slice(0, 8).map((it) =>
                            it.imageUrl ? (
                              <img
                                key={it.id}
                                src={it.imageUrl}
                                alt={it.label}
                                className="h-6 w-6 rounded border border-white/80 bg-white object-contain shadow-2xs sm:h-8 sm:w-8"
                              />
                            ) : (
                              <DragItemMiniThumb key={it.id} item={it} size="xs" />
                            )
                          )}
                        </div>
                        <span
                          className={`max-w-full truncate rounded px-1 text-[9px] font-black leading-tight text-white shadow ${
                            showCor ? "bg-emerald-600/95" : "bg-fuchsia-600/95"
                          }`}
                        >
                          {showCor ? `✓ ${corItems.length}項` : `${sorted.length}項`}
                        </span>
                      </>
                    ) : (
                      <span className="max-w-full truncate rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-black text-white">
                        {z.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Per-zone breakdown grid */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {cfg.zones.map((z) => {
            const counts = stats[z.id] || {};
            const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
            const corIds = getZoneCorrectIds(z);
            const corSet = new Set(corIds);
            return (
              <div
                key={z.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  dark
                    ? "border-white/10 bg-white/5 text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
                  <span>
                    {isCategory ? "區塊" : "格位"} {z.label}
                  </span>
                  {revealCorrect && corIds.length > 0 && (
                    <span className="inline-flex flex-wrap items-center gap-1 text-emerald-700">
                      <span>✓ 正解：</span>
                      {corIds.map((id) => {
                        const corItem = itemById.get(id);
                        return (
                          <span
                            key={id}
                            className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 p-0.5"
                            title={corItem?.label || id}
                          >
                            {corItem ? (
                              <DragItemMiniThumb item={corItem} size="sm" />
                            ) : (
                              <span className="px-1 text-[11px] font-bold text-emerald-900">{id}</span>
                            )}
                          </span>
                        );
                      })}
                    </span>
                  )}
                </div>
                {sorted.length === 0 ? (
                  <p className="mt-1 text-[11px] opacity-60">尚無作答</p>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {sorted.map(([itemId, cnt]) => {
                      const it = itemById.get(itemId);
                      const pct = Math.round((cnt / totalResp) * 100);
                      const isRight = revealCorrect && corSet.has(itemId);
                      const isWrong = revealCorrect && corIds.length > 0 && !corSet.has(itemId);
                      return (
                        <span
                          key={itemId}
                          title={it?.label || itemId}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold ${
                            isRight
                              ? "border border-emerald-400 bg-emerald-100 text-emerald-950"
                              : isWrong
                                ? "border border-rose-300 bg-rose-100 text-rose-950"
                                : dark
                                  ? "bg-white/10 text-slate-200"
                                  : "border border-slate-200 bg-white text-slate-800"
                          }`}
                        >
                          {it ? (
                            <DragItemMiniThumb item={it} size="sm" />
                          ) : (
                            <span>{itemId}</span>
                          )}
                          <span>
                            {cnt}人 ({pct}%)
                          </span>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
}
