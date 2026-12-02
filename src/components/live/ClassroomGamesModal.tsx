"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  Dices,
  RotateCcw,
  Sparkles,
  Square,
  Users,
  X,
  Zap,
} from "lucide-react";
import type { Participant, Wall } from "@/types/wallplus";
import { generateId } from "@/lib/utils";

interface ClassroomGamesModalProps {
  open: boolean;
  onClose: () => void;
  wall: Wall;
  participants: Participant[];
  onUpdateWall: (
    patch: Partial<Pick<Wall, "buzzer" | "activeDraw">>
  ) => Promise<void>;
  onAwardBonus: (uid: string, delta: number) => Promise<void>;
}

export function ClassroomGamesModal({
  open,
  onClose,
  wall,
  participants,
  onUpdateWall,
  onAwardBonus,
}: ClassroomGamesModalProps) {
  const [tab, setTab] = useState<"draw" | "buzzer">(
    wall.buzzer && wall.buzzer.status !== "closed" ? "buzzer" : "draw"
  );

  // Lucky Draw state
  const [noRepeat, setNoRepeat] = useState(true);
  const [drawnUids, setDrawnUids] = useState<string[]>([]);
  const [rolling, setRolling] = useState(false);
  const [rollingName, setRollingName] = useState("");
  const [winner, setWinner] = useState<Participant | null>(null);
  const [bonusToast, setBonusToast] = useState("");
  const rollTimerRef = useRef<number | null>(null);

  // Buzzer state
  const [buzzerPrompt, setBuzzerPrompt] = useState("");

  useEffect(() => {
    return () => {
      if (rollTimerRef.current) window.clearTimeout(rollTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const pool = noRepeat
    ? participants.filter((p) => !drawnUids.includes(p.uid))
    : participants;

  const handleStartDraw = () => {
    if (rolling || pool.length === 0) return;
    setBonusToast("");
    setWinner(null);
    setRolling(true);

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    let ticks = 0;
    const totalTicks = 18;

    const step = () => {
      ticks += 1;
      const randomPeek = pool[Math.floor(Math.random() * pool.length)];
      setRollingName(randomPeek.nickname);

      if (ticks < totalTicks) {
        const delay = 55 + ticks * 12;
        rollTimerRef.current = window.setTimeout(step, delay);
      } else {
        setRolling(false);
        setRollingName(chosen.nickname);
        setWinner(chosen);
        const nextRound = (wall.activeDraw?.round || 0) + 1;
        setDrawnUids((prev) => (prev.includes(chosen.uid) ? prev : [...prev, chosen.uid]));
        onUpdateWall({
          activeDraw: {
            winnerUid: chosen.uid,
            winnerName: chosen.nickname,
            drawnAt: Date.now(),
            round: nextRound,
          },
        }).catch(() => {});
      }
    };

    step();
  };

  const handleClearDrawBanner = async () => {
    setWinner(null);
    await onUpdateWall({ activeDraw: null });
  };

  const handleStartBuzzer = async () => {
    setBonusToast("");
    await onUpdateWall({
      buzzer: {
        id: generateId("bz"),
        status: "open",
        prompt: buzzerPrompt.trim() || "誰來搶答這題？",
        startedAt: Date.now(),
        winnerUid: null,
        winnerName: null,
        claimedAt: null,
        elapsedMs: null,
      },
    });
  };

  const handleCloseBuzzer = async () => {
    await onUpdateWall({ buzzer: null });
  };

  const handleGiveBonus = async (uid: string, name: string, pts: number) => {
    await onAwardBonus(uid, pts);
    setBonusToast(`已幫「${name}」加 ${pts} 分！`);
    setTimeout(() => setBonusToast(""), 2500);
  };

  const buzzer = wall.buzzer;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-violet-900 via-indigo-900 to-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              {tab === "draw" ? (
                <Dices className="h-5 w-5" />
              ) : (
                <Zap className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold">課堂抽籤與即時搶答</h2>
              <p className="text-[11px] text-indigo-200">
                全班目前共 {participants.length} 位參與者 · 結果即時同步至 /live 大屏
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 bg-slate-50 px-5 py-2.5">
          <div className="grid w-full grid-cols-2 gap-1.5 rounded-xl bg-slate-200/80 p-1 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setTab("draw")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                tab === "draw"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Dices className="h-4 w-4" />
              隨機抽籤點人
            </button>
            <button
              type="button"
              onClick={() => setTab("buzzer")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                tab === "buzzer"
                  ? "bg-white text-rose-600 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Zap className="h-4 w-4" />
              全班即時搶答
              {buzzer && buzzer.status !== "closed" && (
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {bonusToast && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-center text-xs font-extrabold text-emerald-700">
              🎉 {bonusToast}
            </div>
          )}

          {tab === "draw" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={noRepeat}
                    onChange={(e) => setNoRepeat(e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  不重複抽出已抽過的人
                </label>

                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">
                    候選：{pool.length} / {participants.length} 人
                  </span>
                  {drawnUids.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDrawnUids([])}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      重設名單
                    </button>
                  )}
                </div>
              </div>

              {/* Slot Display */}
              <div className="flex min-h-[170px] flex-col items-center justify-center rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-6 text-center shadow-inner">
                {participants.length === 0 ? (
                  <div className="text-slate-400">
                    <Users className="mx-auto h-10 w-10 opacity-50" />
                    <p className="mt-2 text-sm font-semibold">
                      尚無學員加入，請先讓學員掃碼輸入暱稱
                    </p>
                  </div>
                ) : rolling ? (
                  <div>
                    <p className="text-xs font-bold text-indigo-500">抽籤滾動中...</p>
                    <p className="mt-2 animate-pulse text-4xl font-black text-indigo-700">
                      {rollingName}
                    </p>
                  </div>
                ) : winner ? (
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      恭喜抽中！
                    </div>
                    <p className="text-4xl font-black text-slate-900">
                      {winner.nickname}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleGiveBonus(winner.uid, winner.nickname, 10)}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-500"
                      >
                        <Award className="h-3.5 w-3.5" />
                        幫他加 10 分
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGiveBonus(winner.uid, winner.nickname, 20)}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-amber-400"
                      >
                        <Award className="h-3.5 w-3.5" />
                        加 20 分
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-slate-400">
                    點擊下方按鈕隨機抽出一位幸運學員！
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={rolling || pool.length === 0}
                  onClick={handleStartDraw}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110 disabled:opacity-40"
                >
                  <Dices className="h-5 w-5" />
                  {rolling ? "抽籤中..." : pool.length === 0 ? "全班皆已抽過（請按重設）" : "🎲 開始抽籤"}
                </button>
                {wall.activeDraw && (
                  <button
                    type="button"
                    onClick={handleClearDrawBanner}
                    className="rounded-2xl border border-slate-200 px-3.5 py-3.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    清除公告
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <input
                type="text"
                value={buzzerPrompt}
                onChange={(e) => setBuzzerPrompt(e.target.value)}
                placeholder="搶答提示（選填，例如：這張圖少了哪個關鍵步驟？）"
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500"
              />

              {/* Buzzer Live Stage */}
              <div className="flex min-h-[175px] flex-col items-center justify-center rounded-3xl border-2 border-rose-200 bg-gradient-to-br from-rose-50 via-white to-amber-50 p-6 text-center shadow-inner">
                {!buzzer || buzzer.status === "closed" ? (
                  <div className="text-slate-400">
                    <Zap className="mx-auto h-10 w-10 opacity-45" />
                    <p className="mt-2 text-sm font-semibold">
                      按下「開始搶答」後，全班手機與電腦將立刻彈出搶答按鈕！
                    </p>
                  </div>
                ) : buzzer.status === "open" ? (
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1 text-xs font-extrabold text-white">
                      <span className="h-2 w-2 animate-ping rounded-full bg-white" />
                      搶答開放中！
                    </span>
                    <p className="text-lg font-extrabold text-slate-900">
                      {buzzer.prompt || "誰來搶答這題？"}
                    </p>
                    <p className="text-xs text-slate-500">
                      正在等待全班第一位按下搶答鍵的學員...
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-700">
                      ⚡ 搶答成功！
                      {typeof buzzer.elapsedMs === "number"
                        ? `（${(buzzer.elapsedMs / 1000).toFixed(2)} 秒）`
                        : ""}
                    </span>
                    <p className="text-4xl font-black text-slate-900">
                      {buzzer.winnerName}
                    </p>
                    {buzzer.winnerUid && buzzer.winnerName && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleGiveBonus(buzzer.winnerUid!, buzzer.winnerName!, 10)
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-emerald-500"
                        >
                          <Award className="h-3.5 w-3.5" />
                          幫他加 10 分
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleGiveBonus(buzzer.winnerUid!, buzzer.winnerName!, 20)
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-white shadow hover:bg-amber-400"
                        >
                          <Award className="h-3.5 w-3.5" />
                          加 20 分
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartBuzzer}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
                >
                  <Zap className="h-5 w-5" />
                  {buzzer && buzzer.status !== "closed" ? "🔄 開始下一輪搶答" : "⚡ 開始搶答！"}
                </button>
                {buzzer && buzzer.status !== "closed" && (
                  <button
                    type="button"
                    onClick={handleCloseBuzzer}
                    className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 px-4 py-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    關閉
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
