"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  MessageSquare,
  Palette,
  Plus,
  QrCode,
  Trophy,
  Tv,
  Unlock,
  Zap,
} from "lucide-react";
import {
  WALL_THEMES,
  type PostSortOrder,
  type Section,
  type SectionVisibility,
  type Wall,
} from "@/types/wallplus";

interface PresenterBarProps {
  wall: Wall;
  sections: Section[];
  participantCount: number;
  postCount: number;
  onStepNext: () => void;
  onStepPrev: () => void;
  onSetSectionVisibility: (sectionId: string, visibility: SectionVisibility) => void;
  onToggleAutoLock: (enabled: boolean) => void;
  onChangePostSortOrder?: (order: PostSortOrder) => void;
  onChangeTheme?: (themeId: string) => void;
  onAddSection: () => void;
  onOpenQr: () => void;
  onOpenTakeaway: () => void;
  onReopenClass: () => void;
  onPreviewStudent?: () => void;
  onOpenLiveStudio?: () => void;
  hasActiveActivity?: boolean;
  onOpenDanmakuDrawer?: () => void;
  danmakuCount?: number;
  onOpenGames?: () => void;
  hasActiveBuzzer?: boolean;
  onOpenLeaderboard?: () => void;
}

export function PresenterBar({
  wall,
  sections,
  participantCount,
  postCount,
  onStepNext,
  onStepPrev,
  onSetSectionVisibility,
  onToggleAutoLock,
  onChangePostSortOrder,
  onChangeTheme,
  onAddSection,
  onOpenQr,
  onOpenTakeaway,
  onReopenClass,
  onPreviewStudent,
  onOpenLiveStudio,
  hasActiveActivity = false,
  onOpenDanmakuDrawer,
  danmakuCount = 0,
  onOpenGames,
  hasActiveBuzzer = false,
  onOpenLeaderboard,
}: PresenterBarProps) {
  const [themeOpen, setThemeOpen] = useState(false);
  const themeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!themeOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (themeRef.current && !themeRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [themeOpen]);

  const sorted = [...sections].sort((a, b) => a.order - b.order);
  const visibleCount = sorted.filter((s) => s.visibility !== "hidden").length;
  const hasNextHidden = sorted.some((s) => s.visibility === "hidden");

  return (
    <div className="no-print border-b border-purple-200/80 bg-[#FFFDF7]/95 px-4 py-2 text-slate-800 shadow-xs backdrop-blur-md">
      <div className="mx-auto flex max-w-full flex-col gap-2">
        {/* Compact single-row controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center overflow-hidden rounded-full border border-purple-300 bg-white">
              <button
                type="button"
                onClick={onStepPrev}
                disabled={visibleCount <= 1 || wall.status === "dismissed"}
                className="flex items-center gap-0.5 px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-40"
                title="退回上一步驟"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                上一步
              </button>
              <div className="h-4 w-px bg-purple-200" />
              <button
                type="button"
                onClick={onStepNext}
                disabled={!hasNextHidden || wall.status === "dismissed"}
                className="flex items-center gap-0.5 bg-purple-100 px-3.5 py-1 text-xs font-extrabold text-purple-950 transition hover:bg-purple-200 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                title="像放映 PPT 一樣，開放下一個隱藏區段給學員"
              >
                顯示下一步
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-purple-100/60">
              <input
                type="checkbox"
                checked={wall.autoLockPrevious}
                onChange={(e) => onToggleAutoLock(e.target.checked)}
                className="h-3 w-3 accent-purple-600"
              />
              自動鎖定上一區段
            </label>

            <span className="hidden text-[11px] font-semibold text-slate-600 lg:inline">
              {visibleCount}/{sorted.length} 區段 · {participantCount} 人 · {postCount} 貼文
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenLiveStudio && (
              <button
                type="button"
                onClick={onOpenLiveStudio}
                className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                  hasActiveActivity
                    ? "border-emerald-400 bg-emerald-100 text-emerald-950 ring-2 ring-emerald-200"
                    : "border-rose-300 bg-rose-100 text-rose-950 hover:bg-rose-200"
                }`}
                title="管理課前備課題庫，或即時出題（投票／選擇／問答／評分／圖上點選／電寫／拖曳排序／圖上配對）"
              >
                <Zap className="h-3.5 w-3.5" />
                {hasActiveActivity ? "互動進行中" : "題庫／出題"}
              </button>
            )}

            {onOpenDanmakuDrawer && (
              <button
                type="button"
                onClick={onOpenDanmakuDrawer}
                className="flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100 px-3 py-1 text-xs font-bold text-sky-950 transition hover:bg-sky-200"
                title="管理課堂彈幕提問與即時文字雲"
              >
                <MessageSquare className="h-3.5 w-3.5 text-sky-700" />
                彈幕
                {danmakuCount > 0 && (
                  <span className="rounded-full bg-sky-200 px-1.5 text-[10px] font-extrabold text-sky-950">
                    {danmakuCount}
                  </span>
                )}
              </button>
            )}

            {onOpenGames && (
              <button
                type="button"
                onClick={onOpenGames}
                className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                  hasActiveBuzzer
                    ? "border-rose-400 bg-rose-200 text-rose-950 ring-2 ring-rose-300"
                    : "border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200"
                }`}
                title="隨機抽籤點人與全班即時搶答"
              >
                <Dices className="h-3.5 w-3.5 text-amber-800" />
                {hasActiveBuzzer ? "搶答進行中" : "抽籤／搶答"}
              </button>
            )}

            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex items-center gap-1 rounded-full border border-yellow-300 bg-yellow-100 px-3 py-1 text-xs font-bold text-amber-950 transition hover:bg-yellow-200"
                title="查看即時積分排行榜與手動加分"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-700" />
                排行榜
              </button>
            )}

            <Link
              href={`/wall/${wall.id}/live`}
              target="_blank"
              className="flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-3 py-1 text-xs font-bold text-violet-950 transition hover:bg-violet-200"
              title="開啟全螢幕大屏投影頁（支援飛彈幕、即時文字雲與互動統計，適合雙螢幕投放）"
            >
              <Tv className="h-3.5 w-3.5 text-violet-700" />
              大屏投影
            </Link>

            {onPreviewStudent && (
              <button
                type="button"
                onClick={onPreviewStudent}
                className="flex items-center gap-1 rounded-full border border-teal-300 bg-teal-100 px-3 py-1 text-xs font-bold text-teal-950 transition hover:bg-teal-200"
                title="預覽學員從連結進入時看到的純淨畫面"
              >
                <Eye className="h-3.5 w-3.5 text-teal-700" />
                學員預覽
              </button>
            )}

            <button
              type="button"
              onClick={onAddSection}
              className="flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-900 transition hover:bg-slate-200"
            >
              <Plus className="h-3.5 w-3.5 text-slate-700" />
              新增區段
            </button>

            {onChangePostSortOrder && (
              <button
                type="button"
                onClick={() =>
                  onChangePostSortOrder(
                    wall.postSortOrder === "oldest" ? "newest" : "oldest"
                  )
                }
                className="flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-900 transition hover:bg-slate-200"
                title="切換貼文排序方式（即時同步給全體學員，釘選貼文仍置頂）"
              >
                {wall.postSortOrder === "oldest" ? (
                  <>
                    <ArrowUpNarrowWide className="h-3.5 w-3.5 text-amber-700" />
                    最舊在上
                  </>
                ) : (
                  <>
                    <ArrowDownWideNarrow className="h-3.5 w-3.5 text-emerald-700" />
                    最新在上
                  </>
                )}
              </button>
            )}

            {onChangeTheme && (
              <div ref={themeRef} className="relative">
                <button
                  type="button"
                  onClick={() => setThemeOpen((v) => !v)}
                  className="flex items-center gap-1 rounded-full border border-pink-300 bg-pink-100 px-3 py-1 text-xs font-bold text-pink-950 transition hover:bg-pink-200"
                  title="即時更換牆面背景色系"
                >
                  <Palette className="h-3.5 w-3.5 text-pink-700" />
                  背景
                </button>

                {themeOpen && (
                  <div className="fixed left-1/2 top-24 z-50 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-2xl sm:left-auto sm:right-4 sm:translate-x-0">
                    <div className="max-h-80 space-y-3 overflow-y-auto pr-0.5">
                      <div>
                        <p className="mb-1.5 text-xs font-bold text-slate-700">
                          精選清新桌布（即時同步給全體學員）
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {WALL_THEMES.filter((t) => Boolean(t.imageUrl)).map((t) => {
                            const active = wall.themeId === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  onChangeTheme(t.id);
                                  setThemeOpen(false);
                                }}
                                className={`rounded-xl p-1 text-center transition ${
                                  active
                                    ? "ring-2 ring-indigo-600 ring-offset-1"
                                    : "hover:bg-slate-100"
                                }`}
                              >
                                <div
                                  className="relative flex h-12 items-center justify-center overflow-hidden rounded-lg border border-black/10 bg-cover bg-center"
                                  style={{ backgroundImage: `url(${t.imageUrl})` }}
                                >
                                  {active && (
                                    <span className="rounded-full bg-indigo-600 p-1 text-white shadow">
                                      <Check className="h-3 w-3" />
                                    </span>
                                  )}
                                </div>
                                <span className="mt-1 block truncate text-[11px] font-medium text-slate-700">
                                  {t.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-bold text-slate-500">
                          純色漸層背景
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {WALL_THEMES.filter((t) => !t.imageUrl).map((t) => {
                            const active = wall.themeId === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  onChangeTheme(t.id);
                                  setThemeOpen(false);
                                }}
                                className={`rounded-xl p-1 text-center transition ${
                                  active
                                    ? "ring-2 ring-indigo-600 ring-offset-1"
                                    : "hover:bg-slate-100"
                                }`}
                              >
                                <div
                                  className={`relative flex h-8 items-center justify-center rounded-lg border border-black/10 ${t.bgClass}`}
                                >
                                  {active && (
                                    <Check
                                      className={`h-3.5 w-3.5 ${
                                        t.isLight ? "text-indigo-700" : "text-white"
                                      }`}
                                    />
                                  )}
                                </div>
                                <span className="mt-1 block truncate text-[11px] font-medium text-slate-700">
                                  {t.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenQr}
              className="flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100 px-3 py-1 text-xs font-bold text-sky-950 transition hover:bg-sky-200"
            >
              <QrCode className="h-3.5 w-3.5 text-sky-700" />
              QR 分享
            </button>

            {wall.status === "dismissed" ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReopenClass}
                  className="flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-950 transition hover:bg-emerald-200"
                >
                  <Unlock className="h-3.5 w-3.5 text-emerald-700" />
                  恢復上課
                </button>
                <button
                  type="button"
                  onClick={onOpenTakeaway}
                  className="flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-3.5 py-1 text-xs font-extrabold text-orange-950 transition hover:bg-orange-200"
                >
                  <GraduationCap className="h-3.5 w-3.5 text-orange-800" />
                  {wall.takeawayStatus === "published"
                    ? "Takeaway"
                    : "發佈 Takeaway"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenTakeaway}
                className="flex items-center gap-1 rounded-full border border-orange-300 bg-orange-100 px-3.5 py-1 text-xs font-extrabold text-orange-950 transition hover:bg-orange-200"
              >
                <GraduationCap className="h-3.5 w-3.5 text-orange-800" />
                下課 · Takeaway
              </button>
            )}
          </div>
        </div>

        {/* Slim step-by-step quick toggle pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {sorted.map((sec, idx) => {
            const nextState: SectionVisibility =
              sec.visibility === "hidden"
                ? "open"
                : sec.visibility === "open"
                ? "locked"
                : "hidden";
            const badgeStyles =
              sec.visibility === "open"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : sec.visibility === "locked"
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-purple-200/80 bg-white/80 text-slate-500";

            const stateText =
              sec.visibility === "open"
                ? "開放"
                : sec.visibility === "locked"
                ? "唯讀"
                : "隱藏";

            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSetSectionVisibility(sec.id, nextState)}
                className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition hover:brightness-95 ${badgeStyles}`}
                title={`點擊切換模式（目前：${stateText} → 切換為 ${
                  nextState === "open"
                    ? "開放投稿"
                    : nextState === "locked"
                    ? "唯讀鎖定"
                    : "隱藏"
                }）`}
              >
                {sec.visibility === "open" && <Eye className="h-2.5 w-2.5 text-emerald-500" />}
                {sec.visibility === "locked" && <Lock className="h-2.5 w-2.5 text-amber-500" />}
                {sec.visibility === "hidden" && <EyeOff className="h-2.5 w-2.5 text-slate-400" />}
                <span className="max-w-[105px] truncate font-medium">
                  {idx + 1}. {sec.title}
                </span>
                <span
                  className={`rounded px-1 text-[9px] font-bold ${
                    sec.visibility === "open"
                      ? "bg-emerald-200/70 text-emerald-800"
                      : sec.visibility === "locked"
                      ? "bg-amber-200/70 text-amber-800"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {stateText}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
