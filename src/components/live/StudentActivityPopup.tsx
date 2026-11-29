"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Brush,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  MapPin,
  Send,
  Star,
  Zap,
} from "lucide-react";
import type { LiveActivity, LiveActivityResponse } from "@/types/wallplus";
import { getWallService } from "@/lib/data/wall-service";
import {
  evaluateChoiceCorrect,
  LIVE_ACTIVITY_META,
} from "@/lib/live-analytics";
import { DrawingCanvas } from "@/components/attachments/DrawingCanvas";
import { ActivityResultsView } from "./ActivityResultsView";

interface StudentActivityPopupProps {
  wallId: string;
  activity: LiveActivity;
  studentUid: string;
  studentName: string;
  onNeedJoin: () => void;
}

export function StudentActivityPopup({
  wallId,
  activity,
  studentUid,
  studentName,
  onNeedJoin,
}: StudentActivityPopupProps) {
  const svc = useMemo(() => getWallService(), []);
  const [minimized, setMinimized] = useState(false);
  const [loadingMine, setLoadingMine] = useState(true);
  const [submitted, setSubmitted] = useState<LiveActivityResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Per-type draft state
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const [ratingVal, setRatingVal] = useState<number>(0);
  const [hotspot, setHotspot] = useState<{ x: number; y: number } | null>(null);
  const [openDrawStudio, setOpenDrawStudio] = useState(false);

  // Auto-open popup whenever a new activity arrives
  useEffect(() => {
    setMinimized(false);
    setErrorMsg("");
    setOpenDrawStudio(false);
    setSelectedOptions([]);
    setTextAnswer("");
    setRatingVal(0);
    setHotspot(null);

    if (!studentUid) {
      setLoadingMine(false);
      setSubmitted(null);
      return;
    }

    let cancelled = false;
    setLoadingMine(true);
    svc
      .getMyActivityResponse(wallId, activity.id, studentUid)
      .then((mine) => {
        if (cancelled) return;
        setSubmitted(mine);
        if (mine) {
          if (mine.selectedOptions) setSelectedOptions(mine.selectedOptions);
          if (mine.text) setTextAnswer(mine.text);
          if (mine.rating) setRatingVal(mine.rating);
          if (mine.point) setHotspot(mine.point);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMine(false);
      });

    return () => {
      cancelled = true;
    };
  }, [svc, wallId, activity.id, studentUid]);

  const isRevealed = activity.status === "revealed";
  const canAnswer = activity.status === "active";

  const handleSubmit = async (overrides?: Partial<LiveActivityResponse>) => {
    if (!studentUid) {
      onNeedJoin();
      return;
    }
    setErrorMsg("");
    setSubmitting(true);
    try {
      const resp: LiveActivityResponse = {
        uid: studentUid,
        authorName: studentName || "學員",
        updatedAt: Date.now(),
        ...overrides,
      };

      if (activity.type === "poll" || activity.type === "choice") {
        const opts = overrides?.selectedOptions ?? selectedOptions;
        if (opts.length === 0) {
          setErrorMsg("請先選擇至少一個選項");
          setSubmitting(false);
          return;
        }
        resp.selectedOptions = opts;
        if (activity.type === "choice") {
          resp.isCorrect = evaluateChoiceCorrect(opts, activity.correctOptions);
        }
      } else if (activity.type === "short_answer") {
        const txt = (overrides?.text ?? textAnswer).trim();
        if (!txt) {
          setErrorMsg("請輸入您的回答內容");
          setSubmitting(false);
          return;
        }
        resp.text = txt;
      } else if (activity.type === "rating") {
        const val = overrides?.rating ?? ratingVal;
        if (!val) {
          setErrorMsg("請點選評分");
          setSubmitting(false);
          return;
        }
        resp.rating = val;
      } else if (activity.type === "hotspot") {
        const pt = overrides?.point ?? hotspot;
        if (!pt) {
          setErrorMsg("請點擊上方圖片選擇位置");
          setSubmitting(false);
          return;
        }
        resp.point = pt;
      }

      await svc.submitActivityResponse(wallId, activity.id, resp);
      setSubmitted(resp);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "送出作答失敗，可能已結束作答"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleHandwritingSaved = async (blob: Blob, fileName: string) => {
    if (!studentUid) {
      onNeedJoin();
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const uploaded = await svc.uploadMedia(wallId, studentUid, blob, fileName);
      await handleSubmit({ drawingUrl: uploaded.url });
      setOpenDrawStudio(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "手寫作品上傳失敗");
      setSubmitting(false);
    }
  };

  // Full-screen Drawing Studio when answering a handwriting question
  if (openDrawStudio) {
    return (
      <DrawingCanvas
        busy={submitting}
        errorMsg={errorMsg}
        backgroundImageUrl={activity.screenshotUrl}
        saveLabel="送出作答"
        onSaved={handleHandwritingSaved}
        onCancel={() => setOpenDrawStudio(false)}
      />
    );
  }

  // Minimized floating pill
  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed top-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300 bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-extrabold text-white shadow-xl transition hover:scale-105"
      >
        <span className="h-2 w-2 animate-ping rounded-full bg-amber-300" />
        <Zap className="h-3.5 w-3.5 text-amber-300" />
        <span>
          {isRevealed ? "查看本題揭曉結果" : submitted ? "已作答（點此查看／修改）" : "老師出題中！點此作答"}
        </span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[90vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
                ⚡ {LIVE_ACTIVITY_META[activity.type].label}
              </span>
              {submitted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/25 px-2 py-0.5 text-[11px] font-bold text-emerald-100">
                  <CheckCircle2 className="h-3 w-3" />
                  已送出
                </span>
              )}
            </div>
            <h3 className="mt-1 text-base font-extrabold sm:text-lg">
              {activity.title}
            </h3>
            {activity.prompt && (
              <p className="mt-0.5 text-xs text-indigo-100">{activity.prompt}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="shrink-0 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/25"
            title="縮小回互動牆"
          >
            <ChevronDown className="inline h-4 w-4" />
            收合
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loadingMine ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : isRevealed && activity.summary ? (
            <div className="space-y-4">
              {activity.type === "choice" && submitted && typeof submitted.isCorrect === "boolean" && (
                <div
                  className={`rounded-2xl border p-3.5 text-center text-sm font-extrabold ${
                    submitted.isCorrect
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {submitted.isCorrect
                    ? "🎉 恭喜答對了！"
                    : `你的選擇：${(submitted.selectedOptions || []).join("、")}（再接再厲！）`}
                </div>
              )}

              {activity.screenshotUrl && activity.type !== "hotspot" && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                  <img
                    src={activity.screenshotUrl}
                    alt={activity.title}
                    className="mx-auto max-h-56 w-auto object-contain"
                  />
                </div>
              )}

              <ActivityResultsView activity={activity} showCorrectAnswer />
            </div>
          ) : (
            <>
              {/* Screenshot display (except hotspot which has interactive tap overlay below) */}
              {activity.screenshotUrl && activity.type !== "hotspot" && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                  <img
                    src={activity.screenshotUrl}
                    alt={activity.title}
                    className="mx-auto max-h-64 w-auto object-contain"
                  />
                </div>
              )}

              {/* 1. Poll / Choice */}
              {(activity.type === "poll" || activity.type === "choice") && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-500">
                    {activity.allowMultiple ? "可複選多個選項：" : "請點選一個選項："}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(activity.options || []).map((opt) => {
                      const active = selectedOptions.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={!canAnswer}
                          onClick={() => {
                            if (activity.allowMultiple) {
                              setSelectedOptions((prev) =>
                                prev.includes(opt)
                                  ? prev.filter((o) => o !== opt)
                                  : [...prev, opt]
                              );
                            } else {
                              setSelectedOptions([opt]);
                            }
                          }}
                          className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-4 py-3.5 text-left text-base font-extrabold transition ${
                            active
                              ? "border-indigo-600 bg-indigo-600 text-white shadow-md"
                              : "border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/50"
                          }`}
                        >
                          <span className="truncate">{opt}</span>
                          {active && <Check className="h-5 w-5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Short Answer */}
              {activity.type === "short_answer" && (
                <div className="space-y-2">
                  <textarea
                    rows={4}
                    maxLength={800}
                    value={textAnswer}
                    onChange={(e) => setTextAnswer(e.target.value)}
                    placeholder="輸入你的想法或答案（送出後講師端會即時匯入文字雲／卡片牆）..."
                    className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:text-sm"
                  />
                </div>
              )}

              {/* 3. Rating */}
              {activity.type === "rating" && (
                <div className="space-y-3 py-2 text-center">
                  <p className="text-xs font-bold text-slate-500">
                    請點擊給分（1 ～ {activity.ratingMax || 5}）：
                  </p>
                  {(activity.ratingMax || 5) === 5 ? (
                    <div className="flex items-center justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRatingVal(n)}
                          className="p-1 transition hover:scale-110"
                        >
                          <Star
                            className={`h-11 w-11 ${
                              n <= ratingVal
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRatingVal(n)}
                          className={`rounded-xl py-3 text-base font-extrabold transition ${
                            ratingVal === n
                              ? "bg-amber-500 text-white shadow-md"
                              : "bg-slate-100 text-slate-700 hover:bg-amber-100"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 4. Hotspot Click-on-Screenshot */}
              {activity.type === "hotspot" && activity.screenshotUrl && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1 text-xs font-bold text-rose-600">
                    <MapPin className="h-3.5 w-3.5" />
                    請直接點擊下方圖片標記你的位置（可重新點擊移動）
                  </p>
                  <div
                    onClick={(e) => {
                      if (!canAnswer) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = Math.max(
                        0,
                        Math.min(1, (e.clientX - rect.left) / rect.width)
                      );
                      const y = Math.max(
                        0,
                        Math.min(1, (e.clientY - rect.top) / rect.height)
                      );
                      setHotspot({ x, y });
                    }}
                    className="relative cursor-crosshair overflow-hidden rounded-2xl border-2 border-rose-300 bg-slate-950"
                  >
                    <img
                      src={activity.screenshotUrl}
                      alt={activity.title}
                      draggable={false}
                      className="block max-h-[50vh] w-full object-contain"
                    />
                    {hotspot && (
                      <div
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                        style={{
                          left: `${hotspot.x * 100}%`,
                          top: `${hotspot.y * 100}%`,
                        }}
                      >
                        <span className="absolute -inset-3 animate-ping rounded-full bg-rose-500/50" />
                        <span className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-rose-600 shadow-lg">
                          <MapPin className="h-3.5 w-3.5 text-white" />
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 5. Handwriting / Image Annotation */}
              {activity.type === "handwriting" && (
                <div className="space-y-3 text-center">
                  {submitted?.drawingUrl && (
                    <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/40 p-2">
                      <p className="mb-1 text-xs font-bold text-emerald-700">
                        ✅ 你目前已送出的電寫作答：
                      </p>
                      <img
                        src={submitted.drawingUrl}
                        alt="已送出的電寫作品"
                        className="mx-auto max-h-48 rounded-xl object-contain"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!canAnswer}
                    onClick={() => {
                      if (!studentUid) {
                        onNeedJoin();
                        return;
                      }
                      setOpenDrawStudio(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Brush className="h-4 w-4" />
                    {submitted?.drawingUrl
                      ? "重新手寫／圈畫作答"
                      : activity.screenshotUrl
                        ? "開啟全螢幕畫布（直接在題圖上圈畫）"
                        : "開啟全螢幕多色手寫畫布"}
                  </button>
                </div>
              )}
            </>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Sticky Footer Submit (for non-handwriting, non-revealed active questions) */}
        {canAnswer && activity.type !== "handwriting" && (
          <div className="pb-safe flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <span className="text-xs text-slate-500">
              {submitted ? "✅ 已送出，結束前可隨時更新答案" : "作答後即時同步給講師"}
            </span>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {submitted ? "更新作答" : "送出作答"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
