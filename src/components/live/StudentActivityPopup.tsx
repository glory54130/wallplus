"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Brush,
  Check,
  CheckCircle2,
  ChevronDown,
  GripVertical,
  Loader2,
  MapPin,
  Puzzle,
  RotateCcw,
  Send,
  Star,
  X,
  Zap,
} from "lucide-react";
import type { LiveActivity, LiveActivityResponse } from "@/types/wallplus";
import { getWallService } from "@/lib/data/wall-service";
import {
  evaluateChoiceCorrect,
  evaluateDragDropCorrect,
  evaluateOrderingCorrect,
  formatZoneAssignedIds,
  getZoneCorrectIds,
  isZoneAssignmentCorrect,
  LIVE_ACTIVITY_META,
  parseZoneAssignedIds,
  shuffleOrderingItems,
} from "@/lib/live-analytics";
import { DrawingCanvas } from "@/components/attachments/DrawingCanvas";
import { ActivityResultsView } from "./ActivityResultsView";
import { getTileColorStyle } from "./DragDropQuestionEditor";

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
  const [orderedItems, setOrderedItems] = useState<string[]>([]);
  const [draggingOrderIdx, setDraggingOrderIdx] = useState<number | null>(null);
  const [dragOverOrderIdx, setDragOverOrderIdx] = useState<number | null>(null);
  const [textAnswer, setTextAnswer] = useState("");
  const [ratingVal, setRatingVal] = useState<number>(0);
  const [hotspot, setHotspot] = useState<{ x: number; y: number } | null>(null);
  const [zoneAssignments, setZoneAssignments] = useState<Record<string, string>>({});
  const [selectedDragItemId, setSelectedDragItemId] = useState<string | null>(null);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dragOverZoneId, setDragOverZoneId] = useState<string | null>(null);
  const [openDrawStudio, setOpenDrawStudio] = useState(false);

  // Auto-open popup whenever a new activity arrives
  useEffect(() => {
    setMinimized(false);
    setErrorMsg("");
    setOpenDrawStudio(false);
    setSelectedOptions([]);
    setOrderedItems(
      activity.type === "ordering"
        ? shuffleOrderingItems(
            activity.options || [],
            `${activity.id}:${studentUid || "anon"}`
          )
        : []
    );
    setTextAnswer("");
    setRatingVal(0);
    setHotspot(null);
    setZoneAssignments({});
    setSelectedDragItemId(null);
    setDraggingItemId(null);
    setDragOverZoneId(null);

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
          if (mine.selectedOptions) {
            setSelectedOptions(mine.selectedOptions);
            if (activity.type === "ordering" && mine.selectedOptions.length > 0) {
              setOrderedItems(mine.selectedOptions);
            }
          }
          if (mine.text) setTextAnswer(mine.text);
          if (mine.rating) setRatingVal(mine.rating);
          if (mine.point) setHotspot(mine.point);
          if (mine.zoneAssignments) setZoneAssignments(mine.zoneAssignments);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingMine(false);
      });

    return () => {
      cancelled = true;
    };
  }, [svc, wallId, activity.id, activity.type, studentUid]);

  // Refresh my response when activity is revealed (e.g. so handwriting grading result appears immediately)
  useEffect(() => {
    if (!studentUid || activity.status !== "revealed") return;
    let cancelled = false;
    svc
      .getMyActivityResponse(wallId, activity.id, studentUid)
      .then((mine) => {
        if (!cancelled && mine) setSubmitted(mine);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [svc, wallId, activity.id, activity.status, activity.updatedAt, studentUid]);

  const moveOrderedItem = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setOrderedItems((prev) => {
      if (toIdx < 0 || toIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const assignItemToZone = (zoneId: string, itemId: string) => {
    const cfg = activity.dragDropConfig;
    const isCategory = cfg?.mode === "category";
    const reusable = cfg?.reusableItems !== false;
    setZoneAssignments((prev) => {
      const next = { ...prev };
      if (!reusable) {
        for (const [zid, raw] of Object.entries(next)) {
          const filtered = parseZoneAssignedIds(raw).filter((id) => id !== itemId);
          if (filtered.length > 0) {
            next[zid] = formatZoneAssignedIds(filtered);
          } else {
            delete next[zid];
          }
        }
      }
      if (isCategory) {
        const cur = parseZoneAssignedIds(next[zoneId]);
        if (!cur.includes(itemId)) {
          next[zoneId] = formatZoneAssignedIds([...cur, itemId]);
        }
      } else {
        next[zoneId] = itemId;
      }
      return next;
    });
  };

  const removeItemFromZone = (zoneId: string, itemId?: string) => {
    setZoneAssignments((prev) => {
      const next = { ...prev };
      if (!itemId) {
        delete next[zoneId];
      } else {
        const filtered = parseZoneAssignedIds(next[zoneId]).filter((id) => id !== itemId);
        if (filtered.length > 0) {
          next[zoneId] = formatZoneAssignedIds(filtered);
        } else {
          delete next[zoneId];
        }
      }
      return next;
    });
  };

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
      } else if (activity.type === "ordering") {
        const seq = overrides?.selectedOptions ?? orderedItems;
        if (seq.length === 0) {
          setErrorMsg("目前沒有可排序的項目");
          setSubmitting(false);
          return;
        }
        resp.selectedOptions = seq;
        if (activity.hasCorrectOrder && activity.correctOptions?.length) {
          resp.isCorrect = evaluateOrderingCorrect(seq, activity.correctOptions);
        }
      } else if (activity.type === "drag_drop") {
        const assign = overrides?.zoneAssignments ?? zoneAssignments;
        const zones = activity.dragDropConfig?.zones || [];
        if (Object.keys(assign).length === 0) {
          setErrorMsg("請至少將一個物件拖曳或點選放入格位中");
          setSubmitting(false);
          return;
        }
        resp.zoneAssignments = assign;
        const graded = evaluateDragDropCorrect(assign, zones);
        if (typeof graded === "boolean") {
          resp.isCorrect = graded;
        }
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

  const isDragDropAnswering =
    !loadingMine &&
    !(isRevealed && activity.summary) &&
    activity.type === "drag_drop";

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-slate-950/75 backdrop-blur-sm sm:items-center sm:p-4 ${
        isDragDropAnswering ? "items-stretch p-0" : "items-end p-0"
      }`}
    >
      <div
        className={`flex w-full max-w-xl flex-col overflow-hidden border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl ${
          isDragDropAnswering
            ? "h-[100dvh] rounded-none sm:h-[88vh]"
            : "max-h-[92dvh] rounded-t-3xl sm:max-h-[90vh]"
        }`}
      >
        {/* Header */}
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-violet-600 text-white ${
            isDragDropAnswering ? "px-3 py-2 sm:px-5 sm:py-3" : "items-start px-5 py-3.5"
          }`}
        >
          {isDragDropAnswering ? (
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <Zap className="h-4 w-4 shrink-0 text-amber-300" />
              <h3 className="truncate text-sm font-extrabold sm:text-base">
                {activity.title}
              </h3>
              {submitted && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              )}
            </div>
          ) : (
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
          )}

          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="shrink-0 whitespace-nowrap rounded-xl bg-white/15 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/25"
            title="縮小回互動牆"
          >
            <ChevronDown className="inline h-3.5 w-3.5" />
            收合
          </button>
        </div>

        {/* Scrollable Body (or Locked Top/Bottom Split for Drag & Drop on Mobile!) */}
        <div
          className={
            isDragDropAnswering
              ? "flex min-h-0 flex-1 flex-col overflow-hidden p-2.5 sm:p-4"
              : "flex-1 space-y-4 overflow-y-auto p-5"
          }
        >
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
                    ? "🎉 恭喜答對了！（獲得 40 分）"
                    : `你的選擇：${(submitted.selectedOptions || []).join("、")}（再接再厲！）`}
                </div>
              )}

              {activity.type === "ordering" &&
                activity.hasCorrectOrder &&
                submitted &&
                typeof submitted.isCorrect === "boolean" && (
                  <div
                    className={`rounded-2xl border p-3.5 text-center text-sm font-extrabold ${
                      submitted.isCorrect
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {submitted.isCorrect
                      ? "🎉 恭喜順序完全正確！（獲得 40 分）"
                      : `你的排序：${(submitted.selectedOptions || []).join(" → ")}（再接再厲！）`}
                  </div>
                )}

              {activity.type === "handwriting" &&
                submitted &&
                typeof submitted.isCorrect === "boolean" && (
                  <div
                    className={`rounded-2xl border p-3.5 text-center text-sm font-extrabold ${
                      submitted.isCorrect
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {submitted.isCorrect
                      ? "🎉 老師批改正確！（獲得 40 分）"
                      : "📝 老師已批改：再接再厲！（參與作答 +10 分）"}
                  </div>
                )}

              {activity.type === "drag_drop" &&
                submitted &&
                typeof submitted.isCorrect === "boolean" && (() => {
                  const zones = (activity.dragDropConfig?.zones || []).filter(
                    (z) => getZoneCorrectIds(z).length > 0
                  );
                  const rightCount = zones.filter((z) =>
                    isZoneAssignmentCorrect(submitted.zoneAssignments?.[z.id], z)
                  ).length;
                  const unit = activity.dragDropConfig?.mode === "category" ? "區" : "格";
                  return (
                    <div
                      className={`rounded-2xl border p-3.5 text-center text-sm font-extrabold ${
                        submitted.isCorrect
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      {submitted.isCorrect
                        ? `🎉 恭喜全部配對正確（${rightCount}/${zones.length} ${unit}，獲得 40 分）！`
                        : `你答對了 ${rightCount} / ${zones.length} ${unit}（再接再厲！）`}
                    </div>
                  );
                })()}

              {activity.screenshotUrl &&
                activity.type !== "hotspot" &&
                activity.type !== "drag_drop" && (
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
              {/* Screenshot display (except hotspot & drag_drop which have interactive overlays below) */}
              {activity.screenshotUrl &&
                activity.type !== "hotspot" &&
                activity.type !== "drag_drop" && (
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
                        ✅ 你目前已送出的電寫作答
                        {submitted.isCorrect === true
                          ? "（🎉 老師已批改正確 +40 分！）"
                          : submitted.isCorrect === false
                            ? "（📝 老師已批改：再接再厲）"
                            : "："}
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

              {/* 6. Ordering / Drag-and-Drop Sorting */}
              {activity.type === "ordering" && (
                <div className="space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-teal-700">
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    請拖曳卡片或點擊右側 ↑／↓ 按鈕，由上到下排出正確順序：
                  </p>
                  <div className="space-y-2">
                    {orderedItems.map((item, idx) => (
                      <div
                        key={`${item}-${idx}`}
                        draggable={canAnswer}
                        onDragStart={() => setDraggingOrderIdx(idx)}
                        onDragOver={(e) => {
                          if (!canAnswer) return;
                          e.preventDefault();
                          if (dragOverOrderIdx !== idx) setDragOverOrderIdx(idx);
                        }}
                        onDragLeave={() => {
                          if (dragOverOrderIdx === idx) setDragOverOrderIdx(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggingOrderIdx !== null) {
                            moveOrderedItem(draggingOrderIdx, idx);
                          }
                          setDraggingOrderIdx(null);
                          setDragOverOrderIdx(null);
                        }}
                        onDragEnd={() => {
                          setDraggingOrderIdx(null);
                          setDragOverOrderIdx(null);
                        }}
                        className={`flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 transition ${
                          canAnswer ? "cursor-grab active:cursor-grabbing" : ""
                        } ${
                          dragOverOrderIdx === idx && draggingOrderIdx !== idx
                            ? "border-teal-500 bg-teal-50 ring-2 ring-teal-200"
                            : draggingOrderIdx === idx
                              ? "border-teal-300 bg-teal-50/50 opacity-60"
                              : "border-slate-200 bg-slate-50 hover:border-teal-300"
                        }`}
                      >
                        <GripVertical className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-xs font-black text-white">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">
                          {item}
                        </span>
                        {canAnswer && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveOrderedItem(idx, idx - 1)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30"
                              title="上移"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === orderedItems.length - 1}
                              onClick={() => moveOrderedItem(idx, idx + 1)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30"
                              title="下移"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 7. Drag & Drop Matching / Classification on Background Image */}
              {activity.type === "drag_drop" &&
                activity.screenshotUrl &&
                activity.dragDropConfig && (() => {
                  const cfg = activity.dragDropConfig;
                  const isCategory = cfg.mode === "category";
                  const itemById = new Map(cfg.items.map((it) => [it.id, it]));
                  const usedItemIds = new Set(
                    Object.values(zoneAssignments).flatMap((raw) =>
                      parseZoneAssignedIds(raw)
                    )
                  );
                  const trayItems = cfg.reusableItems
                    ? cfg.items
                    : cfg.items.filter((it) => !usedItemIds.has(it.id));
                  const allTrayAreImages =
                    trayItems.length > 0 && trayItems.every((it) => Boolean(it.imageUrl));

                  return (
                    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
                      {/* FIXED TOP PANE: Background Image with Drop Zones (NEVER scrolls away!) */}
                      <div className="shrink-0">
                        <div className="flex justify-center">
                          <div className="relative inline-block max-w-full overflow-hidden rounded-xl border-2 border-fuchsia-200 bg-slate-950 select-none">
                            <img
                              src={activity.screenshotUrl}
                              alt={activity.title}
                              draggable={false}
                              className="block max-h-[34dvh] w-auto object-contain sm:max-h-[44vh]"
                            />
                            {cfg.zones.map((z) => {
                              const assignedIds = parseZoneAssignedIds(zoneAssignments[z.id]);
                              const assignedItems = assignedIds
                                .map((id) => itemById.get(id))
                                .filter((it): it is NonNullable<typeof it> => Boolean(it));
                              const singleItem = !isCategory ? assignedItems[0] || null : null;
                              const singleStyle = singleItem
                                ? getTileColorStyle(singleItem.color)
                                : null;
                              const isOver = dragOverZoneId === z.id;
                              const gridColsClass =
                                assignedItems.length >= 7
                                  ? "grid-cols-4"
                                  : assignedItems.length >= 4
                                    ? "grid-cols-3"
                                    : assignedItems.length >= 2
                                      ? "grid-cols-2"
                                      : "grid-cols-1";

                              return (
                                <div
                                  key={z.id}
                                  onDragOver={(e) => {
                                    if (!canAnswer) return;
                                    e.preventDefault();
                                    if (dragOverZoneId !== z.id) setDragOverZoneId(z.id);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverZoneId === z.id) setDragOverZoneId(null);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    setDragOverZoneId(null);
                                    if (!canAnswer) return;
                                    const droppedId =
                                      e.dataTransfer.getData("text/plain") || draggingItemId;
                                    if (droppedId && itemById.has(droppedId)) {
                                      assignItemToZone(z.id, droppedId);
                                    }
                                    setDraggingItemId(null);
                                  }}
                                  onClick={() => {
                                    if (!canAnswer) return;
                                    if (selectedDragItemId) {
                                      assignItemToZone(z.id, selectedDragItemId);
                                      if (!cfg.reusableItems) {
                                        setSelectedDragItemId(null);
                                      }
                                    } else if (!isCategory && assignedIds.length > 0) {
                                      removeItemFromZone(z.id);
                                    }
                                  }}
                                  className={`absolute flex overflow-hidden rounded-lg border-2 transition ${
                                    isCategory
                                      ? "flex-col items-stretch justify-start p-0.5"
                                      : "items-center justify-center"
                                  } ${canAnswer ? "cursor-pointer" : ""} ${
                                    isOver
                                      ? "z-20 border-fuchsia-500 bg-fuchsia-400/35 ring-2 ring-fuchsia-300"
                                      : singleItem && singleStyle
                                        ? `z-10 ${singleStyle.bg} ${singleStyle.border} shadow-md`
                                        : selectedDragItemId
                                          ? "z-10 border-dashed border-fuchsia-500 bg-fuchsia-500/20 ring-2 ring-fuchsia-300/70"
                                          : assignedItems.length > 0
                                            ? "z-10 border-fuchsia-400 bg-white/88 shadow-md"
                                            : "z-10 border-dashed border-indigo-400 bg-white/55 hover:bg-white/80"
                                  }`}
                                  style={{
                                    left: `${z.x * 100}%`,
                                    top: `${z.y * 100}%`,
                                    width: `${z.w * 100}%`,
                                    height: `${z.h * 100}%`,
                                  }}
                                >
                                  {isCategory ? (
                                    <>
                                      {assignedItems.length > 0 && (
                                        <div
                                          className={`grid min-h-0 w-full flex-1 content-start gap-0.5 overflow-hidden pt-3 ${gridColsClass}`}
                                        >
                                          {assignedItems.map((it) => {
                                            const st = getTileColorStyle(it.color);
                                            const hasImg = Boolean(it.imageUrl);
                                            return (
                                              <button
                                                key={it.id}
                                                type="button"
                                                draggable={canAnswer}
                                                onDragStart={(e) => {
                                                  if (!canAnswer) return;
                                                  e.stopPropagation();
                                                  e.dataTransfer.setData("text/plain", it.id);
                                                  setDraggingItemId(it.id);
                                                }}
                                                onClick={(e) => {
                                                  if (!canAnswer) return;
                                                  e.stopPropagation();
                                                  removeItemFromZone(z.id, it.id);
                                                }}
                                                title={`${it.label}（點擊退回托盤）`}
                                                className={`flex items-center justify-center overflow-hidden rounded border shadow-2xs ${st.bg} ${st.border} ${st.text} ${
                                                  hasImg
                                                    ? "aspect-square w-full max-h-9 p-0.5"
                                                    : "px-1 py-0.5 text-[10px] font-extrabold"
                                                }`}
                                              >
                                                {hasImg ? (
                                                  <img
                                                    src={it.imageUrl}
                                                    alt={it.label}
                                                    draggable={false}
                                                    className="h-full w-full rounded-xs bg-white object-contain"
                                                  />
                                                ) : (
                                                  <span className="truncate">{it.label}</span>
                                                )}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                      <span className="pointer-events-none absolute right-0.5 bottom-0.5 rounded bg-slate-900/65 px-1 py-0 text-[9px] leading-tight font-black text-white">
                                        {z.label} {assignedItems.length > 0 ? `(${assignedItems.length})` : ""}
                                      </span>
                                    </>
                                  ) : singleItem ? (
                                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden p-0.5">
                                      {singleItem.imageUrl ? (
                                        <img
                                          src={singleItem.imageUrl}
                                          alt={singleItem.label}
                                          draggable={false}
                                          className="h-full w-full object-contain"
                                        />
                                      ) : (
                                        <span
                                          className={`truncate px-1 text-xs font-black sm:text-sm ${singleStyle?.text || "text-slate-900"}`}
                                        >
                                          {singleItem.label}
                                        </span>
                                      )}
                                      {canAnswer && (
                                        <span className="absolute -top-0.5 -right-0.5 rounded-bl bg-slate-900/70 p-0.5 text-white">
                                          <X className="h-2.5 w-2.5" />
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-black text-white">
                                      {z.label}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* INDEPENDENTLY SCROLLABLE BOTTOM TRAY (Guaranteed visible + 6-col picture grid on mobile!) */}
                      <div className="min-h-[130px] flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-2">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <p className="truncate text-[11px] font-bold text-fuchsia-700">
                            {trayItems.length === 0
                              ? "🎉 全部已放入！（點區塊內圖片可退回）"
                              : selectedDragItemId
                                ? "✨ 已選取！請點上方底圖區塊放入"
                                : cfg.reusableItems
                                  ? "點下方物件再點上方格位（可重複）"
                                  : `點圖片再點上方區塊（尚餘 ${trayItems.length} 個）`}
                          </p>
                          {canAnswer && Object.keys(zoneAssignments).length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setZoneAssignments({});
                                setSelectedDragItemId(null);
                              }}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              重設
                            </button>
                          )}
                        </div>
                        {trayItems.length > 0 && (
                          <div
                            className={
                              allTrayAreImages
                                ? "grid grid-cols-6 gap-1.5 sm:grid-cols-8"
                                : "flex flex-wrap gap-1.5"
                            }
                          >
                            {trayItems.map((item) => {
                              const style = getTileColorStyle(item.color);
                              const isSelected = selectedDragItemId === item.id;
                              const hasImg = Boolean(item.imageUrl);
                              return (
                                <div
                                  key={item.id}
                                  draggable={canAnswer}
                                  onDragStart={(e) => {
                                    if (!canAnswer) return;
                                    e.dataTransfer.setData("text/plain", item.id);
                                    setDraggingItemId(item.id);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingItemId(null);
                                    setDragOverZoneId(null);
                                  }}
                                  onClick={() => {
                                    if (!canAnswer) return;
                                    setSelectedDragItemId((prev) =>
                                      prev === item.id ? null : item.id
                                    );
                                  }}
                                  title={item.label}
                                  className={`flex items-center justify-center rounded-xl border-2 shadow-xs transition select-none ${
                                    canAnswer ? "cursor-pointer sm:cursor-grab sm:active:cursor-grabbing" : ""
                                  } ${style.bg} ${style.border} ${
                                    hasImg ? "aspect-square p-1" : "px-2.5 py-1.5"
                                  } ${
                                    isSelected
                                      ? "scale-105 ring-2 ring-fuchsia-500 ring-offset-1"
                                      : "hover:scale-[1.03]"
                                  }`}
                                >
                                  {hasImg ? (
                                    <img
                                      src={item.imageUrl}
                                      alt={item.label}
                                      draggable={false}
                                      className="h-full w-full rounded-lg bg-white object-contain"
                                    />
                                  ) : (
                                    <span className={`text-xs font-black sm:text-sm ${style.text}`}>
                                      {item.label}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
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
          <div
            className={`pb-safe flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 ${
              isDragDropAnswering ? "px-3 py-2" : "px-5 py-3"
            }`}
          >
            <span className="min-w-0 truncate text-xs text-slate-500">
              {submitted ? "✅ 已送出，可隨時修改" : "作答後即時同步給講師"}
            </span>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={submitting}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-4 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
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
