"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Cloud,
  MessageSquare,
  PictureInPicture2,
  Pin,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { DanmakuMessage } from "@/types/wallplus";
import { extractWordCloud } from "@/lib/live-analytics";
import { WordCloudView } from "./WordCloudView";

interface DanmakuDrawerModalProps {
  open: boolean;
  onClose: () => void;
  messages: DanmakuMessage[];
  isInstructor: boolean;
  danmakuEnabled: boolean;
  danmakuAnonymous: boolean;
  showOverlay: boolean;
  onToggleOverlay: (show: boolean) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onToggleAnonymous: (allow: boolean) => void;
  onTogglePin: (msg: DanmakuMessage) => void;
  onToggleAnswered: (msg: DanmakuMessage) => void;
  onDelete: (msgId: string) => void;
  onToggleFloatingDanmaku?: () => void;
  isFloatingDanmakuOpen?: boolean;
  floatingDanmakuError?: string;
  onToggleDanmakuNotify?: () => void;
  isDanmakuNotifyEnabled?: boolean;
  danmakuNotifySound?: boolean;
  onToggleDanmakuNotifySound?: (enabled: boolean) => void;
  danmakuNotifyError?: string;
}

export function DanmakuDrawerModal({
  open,
  onClose,
  messages,
  isInstructor,
  danmakuEnabled,
  danmakuAnonymous,
  showOverlay,
  onToggleOverlay,
  onToggleEnabled,
  onToggleAnonymous,
  onTogglePin,
  onToggleAnswered,
  onDelete,
  onToggleFloatingDanmaku,
  isFloatingDanmakuOpen = false,
  floatingDanmakuError = "",
  onToggleDanmakuNotify,
  isDanmakuNotifyEnabled = false,
  danmakuNotifySound = true,
  onToggleDanmakuNotifySound,
  danmakuNotifyError = "",
}: DanmakuDrawerModalProps) {
  const [tab, setTab] = useState<"list" | "cloud">("list");

  const cloudWords = useMemo(
    () => extractWordCloud(messages.map((m) => m.text), 48),
    [messages]
  );

  if (!open) return null;

  const pinnedFirst = [...messages].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[88vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-sky-400" />
            <h2 className="text-base font-extrabold">
              課堂彈幕提問與即時文字雲（{messages.length}）
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Controls & Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-2.5">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab("list")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                tab === "list"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              彈幕清單
            </button>
            <button
              type="button"
              onClick={() => setTab("cloud")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                tab === "cloud"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              即時文字雲
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={showOverlay}
                onChange={(e) => onToggleOverlay(e.target.checked)}
                className="h-3.5 w-3.5 accent-indigo-600"
              />
              畫面飛彈幕
            </label>

            {isInstructor && (
              <>
                <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={danmakuEnabled}
                    onChange={(e) => onToggleEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  開放學員發彈幕
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={danmakuAnonymous}
                    onChange={(e) => onToggleAnonymous(e.target.checked)}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  允許匿名
                </label>
              </>
            )}
          </div>
        </div>

        {/* Background Notification (Recommended: 0% PPT obstruction) + Optional Mini Floating Strip */}
        {(onToggleDanmakuNotify || onToggleFloatingDanmaku) && (
          <div className="space-y-2 border-b border-cyan-200/70 bg-cyan-50/80 px-5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 text-cyan-950">
                <p className="font-bold">
                  播放 PowerPoint／縮小視窗時不漏接提問（完全不擋簡報）
                </p>
                <p className="text-[11px] text-cyan-800">
                  開啟「背景提問通知」後，平時畫面 100% 乾淨；學員發問時才會在系統右下角彈出通知並自動消失
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {onToggleDanmakuNotify && (
                  <button
                    type="button"
                    onClick={onToggleDanmakuNotify}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold shadow-sm transition ${
                      isDanmakuNotifyEnabled
                        ? "bg-emerald-600 text-white hover:bg-emerald-500"
                        : "bg-indigo-600 text-white hover:bg-indigo-500"
                    }`}
                  >
                    {isDanmakuNotifyEnabled ? (
                      <BellRing className="h-3.5 w-3.5" />
                    ) : (
                      <Bell className="h-3.5 w-3.5" />
                    )}
                    {isDanmakuNotifyEnabled ? "背景通知開啟中" : "開啟背景提問通知"}
                  </button>
                )}

                {onToggleDanmakuNotifySound && (
                  <button
                    type="button"
                    onClick={() => onToggleDanmakuNotifySound(!danmakuNotifySound)}
                    title={danmakuNotifySound ? "關閉提示音" : "開啟輕柔提示音"}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                      danmakuNotifySound
                        ? "border-indigo-200 bg-white text-indigo-700"
                        : "border-slate-200 bg-white/70 text-slate-400"
                    }`}
                  >
                    {danmakuNotifySound ? (
                      <Volume2 className="h-3.5 w-3.5" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" />
                    )}
                    提示音
                  </button>
                )}

                {onToggleFloatingDanmaku && (
                  <button
                    type="button"
                    onClick={onToggleFloatingDanmaku}
                    title="開啟迷你浮動小條（420×76，可拖到簡報角落）"
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                      isFloatingDanmakuOpen
                        ? "border-emerald-300 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <PictureInPicture2 className="h-3.5 w-3.5" />
                    {isFloatingDanmakuOpen ? "關閉迷你條" : "迷你浮動條"}
                  </button>
                )}
              </div>
            </div>
            {(danmakuNotifyError || floatingDanmakuError) && (
              <p className="font-semibold text-rose-600">
                {danmakuNotifyError || floatingDanmakuError}
              </p>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "cloud" ? (
            <div className="space-y-3">
              <WordCloudView
                words={cloudWords}
                emptyText="目前彈幕還不夠多，當學員輸入提問或心得後，文字雲會即時更新！"
              />
              {cloudWords.length > 0 && (
                <p className="text-center text-xs text-slate-400">
                  已自動濾除寒暄與停用詞，字體越大代表被提及次數越高
                </p>
              )}
            </div>
          ) : pinnedFirst.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-400">
              目前還沒有任何彈幕或提問，學員可從下方輸入列隨時發送！
            </div>
          ) : (
            <div className="space-y-2">
              {pinnedFirst.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-3 text-sm ${
                    m.pinned
                      ? "border-amber-300 bg-amber-50/70"
                      : m.answered
                        ? "border-slate-200 bg-slate-50 opacity-65"
                        : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-indigo-700">
                        {m.isAnonymous ? "匿名學員" : m.authorName}
                      </span>
                      {m.pinned && (
                        <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                          📌 已置頂
                        </span>
                      )}
                      {m.answered && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          ✅ 已回答
                        </span>
                      )}
                    </div>
                    <p className="mt-1 break-words text-slate-800">{m.text}</p>
                  </div>

                  {isInstructor && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePin(m)}
                        title={m.pinned ? "取消置頂" : "置頂到全場上方"}
                        className={`rounded-lg p-1.5 transition ${
                          m.pinned
                            ? "bg-amber-200 text-amber-900"
                            : "text-slate-400 hover:bg-amber-50 hover:text-amber-600"
                        }`}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleAnswered(m)}
                        title={m.answered ? "取消已回答標記" : "標記為已回答"}
                        className={`rounded-lg p-1.5 transition ${
                          m.answered
                            ? "bg-emerald-100 text-emerald-700"
                            : "text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(m.id)}
                        title="刪除彈幕"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
