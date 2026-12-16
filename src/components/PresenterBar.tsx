"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Bell,
  BellRing,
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
  unreadDanmakuCount?: number;
  onToggleDanmakuNotify?: () => void;
  isDanmakuNotifyEnabled?: boolean;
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
  unreadDanmakuCount = 0,
  onToggleDanmakuNotify,
  isDanmakuNotifyEnabled = false,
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
    <div className="no-print border-b border-white/10 bg-slate-900/80 px-4 py-2 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-full flex-col gap-2">
        {/* Compact single-row controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-white/5">
              <button
                type="button"
                onClick={onStepPrev}
                disabled={visibleCount <= 1 || wall.status === "dismissed"}
                className="flex items-center gap-0.5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                title="退回上一步驟"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                上一步
              </button>
              <div className="h-4 w-px bg-white/15" />
              <button
                type="button"
                onClick={onStepNext}
                disabled={!hasNextHidden || wall.status === "dismissed"}
                className="flex items-center gap-0.5 bg-indigo-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:opacity-50"
                title="像放映 PPT 一樣，開放下一個隱藏區段給學員"
              >
                顯示下一步
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10">
              <input
                type="checkbox"
                checked={wall.autoLockPrevious}
                onChange={(e) => onToggleAutoLock(e.target.checked)}
                className="h-3 w-3 accent-indigo-500"
              />
              自動鎖定上一區段
            </label>

            <span className="hidden text-[11px] text-slate-400 lg:inline">
              {visibleCount}/{sorted.length} 區段 · {participantCount} 人 · {postCount} 貼文
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onOpenLiveStudio && (
              <button
                type="button"
                onClick={onOpenLiveStudio}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold shadow-sm transition ${
                  hasActiveActivity
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white ring-2 ring-emerald-300/60"
                    : "bg-gradient-to-r from-amber-500 to-rose-500 text-white hover:brightness-110"
                }`}
                title="截取簡報畫面或直接出即時互動題（投票／選擇／問答文字雲／評分／圖上點選／電寫）"
              >
                <Zap className="h-3.5 w-3.5" />
                {hasActiveActivity ? "互動進行中" : "截圖出題"}
              </button>
            )}

            {onOpenDanmakuDrawer && (
              <button
                type="button"
                onClick={onOpenDanmakuDrawer}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
                title="管理課堂彈幕提問與即時文字雲"
              >
                <MessageSquare className="h-3.5 w-3.5 text-sky-300" />
                彈幕
                {danmakuCount > 0 && (
                  <span className="rounded-full bg-indigo-500 px-1.5 text-[10px] font-extrabold text-white">
                    {danmakuCount}
                  </span>
                )}
              </button>
            )}

            {onToggleDanmakuNotify && (
              <button
                type="button"
                onClick={
                  isDanmakuNotifyEnabled && unreadDanmakuCount > 0 && onOpenDanmakuDrawer
                    ? onOpenDanmakuDrawer
                    : onToggleDanmakuNotify
                }
                className={`relative flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  isDanmakuNotifyEnabled
                    ? "bg-emerald-600 text-white ring-2 ring-emerald-300/60"
                    : "border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                }`}
                title="開啟背景系統通知：播放 PowerPoint 或縮小視窗時，學員發問會在右下角彈出提醒；有新提問時顯示紅點，點擊直接查看！"
              >
                {isDanmakuNotifyEnabled ? (
                  <BellRing className={`h-3.5 w-3.5 ${unreadDanmakuCount > 0 ? "animate-bounce" : ""}`} />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
                {isDanmakuNotifyEnabled ? "提問通知中" : "提問通知"}
                {unreadDanmakuCount > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-black text-white shadow">
                    +{unreadDanmakuCount}
                  </span>
                )}
              </button>
            )}

            {onOpenGames && (
              <button
                type="button"
                onClick={onOpenGames}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  hasActiveBuzzer
                    ? "bg-rose-600 text-white ring-2 ring-rose-300/70"
                    : "border border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                }`}
                title="隨機抽籤點人與全班即時搶答"
              >
                <Dices className="h-3.5 w-3.5" />
                {hasActiveBuzzer ? "搶答進行中" : "抽籤／搶答"}
              </button>
            )}

            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
                title="查看即時積分排行榜與手動加分"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-300" />
                排行榜
              </button>
            )}

            <Link
              href={`/wall/${wall.id}/live`}
              target="_blank"
              className="flex items-center gap-1 rounded-lg border border-violet-400/30 bg-violet-500/15 px-2.5 py-1 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25"
              title="開啟全螢幕大屏投影頁（支援飛彈幕、即時文字雲與互動統計，適合雙螢幕投放）"
            >
              <Tv className="h-3.5 w-3.5" />
              大屏投影
            </Link>

            {onPreviewStudent && (
              <button
                type="button"
                onClick={onPreviewStudent}
                className="flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
                title="預覽學員從連結進入時看到的純淨畫面"
              >
                <Eye className="h-3.5 w-3.5" />
                學員預覽
              </button>
            )}

            <button
              type="button"
              onClick={onAddSection}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
            >
              <Plus className="h-3.5 w-3.5" />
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
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
                title="切換貼文排序方式（即時同步給全體學員，釘選貼文仍置頂）"
              >
                {wall.postSortOrder === "oldest" ? (
                  <>
                    <ArrowUpNarrowWide className="h-3.5 w-3.5 text-amber-300" />
                    最舊在上
                  </>
                ) : (
                  <>
                    <ArrowDownWideNarrow className="h-3.5 w-3.5 text-emerald-300" />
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
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
                  title="即時更換牆面背景色系"
                >
                  <Palette className="h-3.5 w-3.5 text-pink-300" />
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
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/15"
            >
              <QrCode className="h-3.5 w-3.5 text-sky-300" />
              QR 分享
            </button>

            {wall.status === "dismissed" ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onReopenClass}
                  className="flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  恢復上課
                </button>
                <button
                  type="button"
                  onClick={onOpenTakeaway}
                  className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-xs font-bold text-slate-950 shadow transition hover:brightness-110"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  {wall.takeawayStatus === "published"
                    ? "Takeaway"
                    : "發佈 Takeaway"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenTakeaway}
                className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-3 py-1 text-xs font-bold text-white shadow transition hover:brightness-110"
              >
                <GraduationCap className="h-3.5 w-3.5" />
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
                ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-100"
                : sec.visibility === "locked"
                ? "border-amber-400/35 bg-amber-500/15 text-amber-100"
                : "border-slate-600/50 bg-slate-800/70 text-slate-400";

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
                className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition hover:brightness-110 ${badgeStyles}`}
                title={`點擊切換模式（目前：${stateText} → 切換為 ${
                  nextState === "open"
                    ? "開放投稿"
                    : nextState === "locked"
                    ? "唯讀鎖定"
                    : "隱藏"
                }）`}
              >
                {sec.visibility === "open" && <Eye className="h-2.5 w-2.5 text-emerald-300" />}
                {sec.visibility === "locked" && <Lock className="h-2.5 w-2.5 text-amber-300" />}
                {sec.visibility === "hidden" && <EyeOff className="h-2.5 w-2.5 text-slate-400" />}
                <span className="max-w-[105px] truncate font-medium">
                  {idx + 1}. {sec.title}
                </span>
                <span className="rounded bg-black/25 px-1 text-[9px] font-bold">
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
