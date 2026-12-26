"use client";

import React from "react";
import { Award, Minus, Plus, Trophy, Users, X } from "lucide-react";
import {
  POINTS_PER_ACTIVITY,
  POINTS_PER_BUZZER_WIN,
  POINTS_PER_CHOICE_CORRECT,
  POINTS_PER_COMMENT,
  POINTS_PER_DANMAKU,
  POINTS_PER_DRAW_ANSWER,
  POINTS_PER_LIKE,
  POINTS_PER_POST,
  type Participant,
} from "@/types/wallplus";

export interface RankedParticipant extends Participant {
  totalScore: number;
  rank: number;
}

/**
 * Ranks participants deterministically by totalScore desc, then joinedAt asc.
 * Tied scores share the same rank (standard competition ranking: 1, 2, 2, 4).
 */
export function rankParticipants(participants: Participant[]): RankedParticipant[] {
  const withScore = participants.map((p) => {
    const computed =
      (p.postCount || 0) * POINTS_PER_POST +
      (p.commentCount || 0) * POINTS_PER_COMMENT +
      (p.likeCount || 0) * POINTS_PER_LIKE +
      (p.danmakuCount || 0) * POINTS_PER_DANMAKU +
      (p.activityPoints || 0) +
      (p.bonusPoints || 0);
    const totalScore = Math.max(p.score || 0, computed);
    return { ...p, totalScore };
  });

  withScore.sort((a, b) => b.totalScore - a.totalScore || a.joinedAt - b.joinedAt);

  let currentRank = 1;
  return withScore.map((p, idx) => {
    if (idx > 0 && p.totalScore < withScore[idx - 1].totalScore) {
      currentRank = idx + 1;
    }
    return { ...p, rank: currentRank };
  });
}

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  participants: Participant[];
  currentUid?: string;
  isInstructor: boolean;
  onAwardBonus?: (uid: string, delta: number) => Promise<void> | void;
}

export function LeaderboardModal({
  open,
  onClose,
  participants,
  currentUid,
  isInstructor,
  onAwardBonus,
}: LeaderboardModalProps) {
  if (!open) return null;

  const ranked = rankParticipants(participants);
  const me = currentUid ? ranked.find((p) => p.uid === currentUid) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-amber-100" />
            <div>
              <h2 className="text-base font-extrabold sm:text-lg">
                課堂即時積分排行榜
              </h2>
              <p className="text-[11px] text-amber-50">
                全部參與者 {ranked.length} 人 · 互動即時自動加分
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clear Scoring Rules Panel */}
        <div className="border-b border-amber-100 bg-amber-50/70 px-5 py-2.5 text-[11px] text-slate-700">
          <p className="mb-1 font-extrabold text-amber-800">🏆 課堂加分機制說明</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 leading-relaxed">
            <span>貼文 <b>+{POINTS_PER_POST}</b></span>
            <span>留言 <b>+{POINTS_PER_COMMENT}</b></span>
            <span>彈幕 <b>+{POINTS_PER_DANMAKU}</b></span>
            <span>按讚 <b>+{POINTS_PER_LIKE}</b></span>
            <span>即時互動回應 <b>+{POINTS_PER_ACTIVITY}</b></span>
            <span className="text-emerald-700">選擇／排序／電寫答對 <b>+{POINTS_PER_CHOICE_CORRECT}</b></span>
            <span>抽籤有回答 <b>+{POINTS_PER_DRAW_ANSWER}</b></span>
            <span className="text-rose-700">搶答成功 <b>+{POINTS_PER_BUZZER_WIN}</b></span>
          </div>
        </div>

        {/* Current Student Personal Summary */}
        {me && !isInstructor && (
          <div className="border-b border-indigo-100 bg-indigo-50/80 px-5 py-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-indigo-600">你的目前成績</p>
                <p className="text-base font-black text-slate-900">
                  {me.nickname} · 第 {me.rank} 名
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-black text-indigo-700">
                  {me.totalScore} <span className="text-xs font-bold">分</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  貼文 {me.postCount || 0} · 留言 {me.commentCount || 0} · 彈幕{" "}
                  {me.danmakuCount || 0} · 按讚 {me.likeCount || 0} · 互動{" "}
                  {me.activityCount || 0}
                  {(me.bonusPoints || 0) !== 0
                    ? ` · 老師 ${me.bonusPoints! > 0 ? "+" : ""}${me.bonusPoints}`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Ranked List */}
        <div className="flex-1 overflow-y-auto p-4">
          {ranked.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              <Users className="mx-auto h-9 w-9 opacity-50" />
              <p className="mt-2">尚無學員加入本堂課</p>
            </div>
          ) : (
            <div className="space-y-2">
              {ranked.map((p) => {
                const isMe = p.uid === currentUid;
                const medal =
                  p.rank === 1
                    ? "🥇"
                    : p.rank === 2
                      ? "🥈"
                      : p.rank === 3
                        ? "🥉"
                        : `#${p.rank}`;
                return (
                  <div
                    key={p.uid}
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
                      isMe
                        ? "border-indigo-400 bg-indigo-50/70 ring-1 ring-indigo-200"
                        : p.rank <= 3
                          ? "border-amber-200 bg-amber-50/40"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-8 shrink-0 text-center text-base font-black text-slate-700">
                        {medal}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-slate-900">
                          {p.nickname}
                          {isMe && (
                            <span className="ml-1.5 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              你
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          貼文 {p.postCount || 0} · 留言 {p.commentCount || 0} · 彈幕{" "}
                          {p.danmakuCount || 0} · 按讚 {p.likeCount || 0} · 互動{" "}
                          {p.activityCount || 0}
                          {(p.bonusPoints || 0) !== 0
                            ? ` · 老師 ${p.bonusPoints! > 0 ? "+" : ""}${p.bonusPoints}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-0.5 rounded-xl bg-amber-100 px-2.5 py-1 text-sm font-black text-amber-800">
                        <Award className="h-3.5 w-3.5 text-amber-600" />
                        {p.totalScore}
                      </span>

                      {isInstructor && onAwardBonus && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onAwardBonus(p.uid, 10)}
                            title="老師加 10 分"
                            className="inline-flex items-center rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                          >
                            <Plus className="h-3 w-3" />
                            10
                          </button>
                          <button
                            type="button"
                            onClick={() => onAwardBonus(p.uid, -10)}
                            title="扣 10 分"
                            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
