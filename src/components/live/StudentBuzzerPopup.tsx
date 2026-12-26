"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, Trophy, Zap } from "lucide-react";
import type { WallBuzzerState } from "@/types/wallplus";

interface StudentBuzzerPopupProps {
  buzzer: WallBuzzerState;
  currentUid?: string;
  onClaim: () => Promise<void>;
  onNeedJoin: () => void;
}

export function StudentBuzzerPopup({
  buzzer,
  currentUid,
  onClaim,
  onNeedJoin,
}: StudentBuzzerPopupProps) {
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState("");

  if (buzzer.status === "closed") return null;

  const isWinner = buzzer.status === "claimed" && buzzer.winnerUid === currentUid;

  const handlePress = async () => {
    if (!currentUid) {
      onNeedJoin();
      return;
    }
    if (claiming || buzzer.status !== "open") return;
    setClaiming(true);
    setClaimError("");
    try {
      await onClaim();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "搶答失敗，請再試一次");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-white p-7 text-center text-slate-900 shadow-2xl">
        {claimError && (
          <p className="mb-3 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700">
            {claimError}
          </p>
        )}
        {buzzer.status === "open" ? (
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-700">
              <Zap className="h-3.5 w-3.5" />
              全班搶答開始！
            </span>
            <h3 className="text-xl font-black text-slate-900">
              {buzzer.prompt || "誰來搶答這題？"}
            </h3>
            <button
              type="button"
              disabled={claiming}
              onClick={handlePress}
              className="mx-auto flex h-44 w-44 flex-col items-center justify-center rounded-full bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500 text-white shadow-[0_0_40px_rgba(244,63,94,0.55)] ring-8 ring-rose-200 transition active:scale-95 disabled:opacity-60"
            >
              {claiming ? (
                <Loader2 className="h-12 w-12 animate-spin" />
              ) : (
                <>
                  <Zap className="h-12 w-12 fill-current" />
                  <span className="mt-1 text-2xl font-black tracking-wider">
                    我要搶答
                  </span>
                </>
              )}
            </button>
            <p className="text-xs text-slate-500">手速最快者勝出！</p>
          </div>
        ) : (
          <div className="space-y-3 py-2">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
                isWinner
                  ? "bg-emerald-100 text-emerald-600"
                  : "bg-amber-100 text-amber-600"
              }`}
            >
              {isWinner ? (
                <Trophy className="h-9 w-9" />
              ) : (
                <CheckCircle2 className="h-9 w-9" />
              )}
            </div>
            <h3 className="text-2xl font-black text-slate-900">
              {isWinner ? "🎉 你搶答成功了！" : `⚡ ${buzzer.winnerName} 搶先作答`}
            </h3>
            {typeof buzzer.elapsedMs === "number" && (
              <p className="text-sm font-bold text-indigo-600">
                反應時間：{(buzzer.elapsedMs / 1000).toFixed(2)} 秒
              </p>
            )}
            <p className="text-xs text-slate-500">
              等待講師開啟下一輪或關閉搶答視窗...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
