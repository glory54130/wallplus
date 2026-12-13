"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BellRing,
  Cloud,
  Eye,
  EyeOff,
  MessageSquare,
  QrCode,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { getWallService } from "@/lib/data/wall-service";
import { extractWordCloud, LIVE_ACTIVITY_META } from "@/lib/live-analytics";
import { rankParticipants } from "@/components/live/LeaderboardModal";
import type {
  DanmakuMessage,
  LiveActivity,
  LiveActivityResponse,
  Participant,
  Wall,
} from "@/types/wallplus";
import { ActivityResultsView } from "@/components/live/ActivityResultsView";
import { DanmakuOverlay } from "@/components/live/DanmakuOverlay";
import { useDanmakuNotifications } from "@/components/live/useDanmakuNotifications";
import { WordCloudView } from "@/components/live/WordCloudView";
import { QrShareModal } from "@/components/QrShareModal";

export default function LiveProjectionPage() {
  const params = useParams<{ wallId: string }>();
  const wallId = params.wallId;
  const { user } = useAuth();
  const svc = useMemo(() => getWallService(), []);

  const [wall, setWall] = useState<Wall | null | undefined>(undefined);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activities, setActivities] = useState<LiveActivity[]>([]);
  const [responses, setResponses] = useState<LiveActivityResponse[]>([]);
  const [danmaku, setDanmaku] = useState<DanmakuMessage[]>([]);

  const [mode, setMode] = useState<"auto" | "cloud" | "feed" | "leaderboard">("auto");
  const [showBullets, setShowBullets] = useState(true);
  const [showQr, setShowQr] = useState(false);

  const isInstructor = Boolean(user?.isInstructor);

  const { notifyEnabled, toggleNotify } = useDanmakuNotifications({
    wallTitle: wall?.title || "Wallplus 大屏",
    messages: danmaku,
  });

  useEffect(() => {
    const u1 = svc.subscribeWall(wallId, setWall);
    const u2 = svc.subscribeParticipants(wallId, setParticipants);
    const u3 = svc.subscribeActivities(wallId, setActivities);
    const u4 = svc.subscribeDanmaku(wallId, setDanmaku, 80);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [svc, wallId]);

  const activeActivity = useMemo(() => {
    if (wall?.activeActivityId) {
      const found = activities.find((a) => a.id === wall.activeActivityId);
      if (found) return found;
    }
    return activities.find((a) => a.status === "active" || a.status === "revealed") || null;
  }, [wall?.activeActivityId, activities]);

  useEffect(() => {
    if (!activeActivity || !isInstructor) {
      setResponses([]);
      return;
    }
    return svc.subscribeActivityResponses(wallId, activeActivity.id, setResponses);
  }, [svc, wallId, activeActivity?.id, isInstructor]);

  const danmakuWords = useMemo(
    () => extractWordCloud(danmaku.map((m) => m.text), 55),
    [danmaku]
  );

  const ranked = useMemo(() => rankParticipants(participants), [participants]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/wall/${wallId}`;

  if (wall === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        載入大屏投影模式...
      </div>
    );
  }

  if (wall === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-white">
        <p className="text-lg font-bold">找不到此互動牆</p>
        <Link href="/" className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold">
          返回首頁
        </Link>
      </div>
    );
  }

  const showActivityStage = mode === "auto" && Boolean(activeActivity);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white">
      {/* Big-Screen Flying Danmaku Overlay */}
      <DanmakuOverlay messages={danmaku} enabled={showBullets} lanes={8} large />

      {/* Top Projection Bar */}
      <header className="relative z-40 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/80 px-5 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link
            href={`/wall/${wall.id}`}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回互動牆
          </Link>
          <div>
            <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
              {wall.title}
            </h1>
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                加入代碼：{wall.id}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-sky-300" />
                {participants.length} 人在線
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 text-emerald-300" />
                {danmaku.length} 條彈幕
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white/10 p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMode("auto")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                mode === "auto" ? "bg-indigo-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              自動互動大屏
            </button>
            <button
              type="button"
              onClick={() => setMode("cloud")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                mode === "cloud" ? "bg-indigo-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              彈幕文字雲
            </button>
            <button
              type="button"
              onClick={() => setMode("feed")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                mode === "feed" ? "bg-indigo-600 text-white" : "text-slate-300 hover:text-white"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              提問牆
            </button>
            <button
              type="button"
              onClick={() => setMode("leaderboard")}
              className={`flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
                mode === "leaderboard" ? "bg-amber-500 text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              排行榜
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBullets((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              showBullets
                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                : "border-white/15 bg-white/5 text-slate-300"
            }`}
          >
            {showBullets ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            飛彈幕
          </button>

          <button
            type="button"
            onClick={toggleNotify}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              notifyEnabled
                ? "border-emerald-300 bg-emerald-600 text-white"
                : "border-cyan-400/40 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30"
            }`}
            title="開啟系統背景提問通知：播放 PPT 或縮小視窗時，學員發問才會在右下角彈出通知，完全不擋簡報！"
          >
            {notifyEnabled ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
            {notifyEnabled ? "提問通知中" : "提問通知"}
          </button>

          <button
            type="button"
            onClick={() => setShowQr(true)}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-900 shadow hover:bg-slate-100"
          >
            <QrCode className="h-3.5 w-3.5" />
            顯示 QR Code
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center p-6">
        {/* Live Buzzer / Lucky Draw Big-Screen Spotlight */}
        {wall.buzzer && wall.buzzer.status !== "closed" && (
          <div className="mb-5 rounded-3xl border-2 border-rose-400/70 bg-gradient-to-r from-rose-600/90 via-orange-600/90 to-amber-500/90 p-5 text-center shadow-2xl">
            {wall.buzzer.status === "open" ? (
              <>
                <p className="text-sm font-extrabold tracking-widest uppercase text-amber-100">
                  ⚡ 全班即時搶答開放中！
                </p>
                <p className="mt-1 text-3xl font-black text-white">
                  {wall.buzzer.prompt || "誰來搶答這題？"}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-extrabold text-amber-100">
                  🎉 搶答成功！
                  {typeof wall.buzzer.elapsedMs === "number"
                    ? `（${(wall.buzzer.elapsedMs / 1000).toFixed(2)} 秒）`
                    : ""}
                </p>
                <p className="mt-1 text-4xl font-black text-white">
                  ⚡ {wall.buzzer.winnerName}
                </p>
              </>
            )}
          </div>
        )}

        {wall.activeDraw && (
          <div className="mb-5 rounded-3xl border-2 border-amber-300/70 bg-gradient-to-r from-indigo-600/90 via-violet-600/90 to-fuchsia-600/90 p-5 text-center shadow-2xl">
            <p className="text-sm font-extrabold text-amber-200">
              🎲 第 {wall.activeDraw.round} 輪幸運抽籤結果
            </p>
            <p className="mt-1 text-4xl font-black text-white">
              恭喜「{wall.activeDraw.winnerName}」！
            </p>
          </div>
        )}

        {mode === "leaderboard" ? (
          <div className="space-y-4 rounded-3xl border border-white/15 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-2xl font-black text-amber-300">
                <Trophy className="h-7 w-7" />
                課堂即時積分排行榜（共 {ranked.length} 人）
              </h2>
              <span className="text-xs font-semibold text-slate-300">
                每貼文 +10 分 · 每彈幕 +10 分
              </span>
            </div>
            {ranked.length === 0 ? (
              <p className="py-16 text-center text-slate-400">尚無學員加入</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ranked.slice(0, 16).map((p) => (
                  <div
                    key={p.uid}
                    className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                      p.rank <= 3
                        ? "border-amber-400/50 bg-amber-500/15"
                        : "border-white/10 bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 text-center text-xl font-black">
                        {p.rank === 1 ? "🥇" : p.rank === 2 ? "🥈" : p.rank === 3 ? "🥉" : `#${p.rank}`}
                      </span>
                      <div>
                        <p className="text-base font-extrabold text-white">{p.nickname}</p>
                        <p className="text-xs text-slate-300">
                          貼文 {p.postCount || 0} · 彈幕 {p.danmakuCount || 0}
                          {(p.bonusPoints || 0) > 0 ? ` · 加分 +${p.bonusPoints}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-xl bg-amber-400 px-3 py-1 text-lg font-black text-slate-950">
                      {p.totalScore} 分
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : showActivityStage && activeActivity ? (
          <div className="space-y-5 rounded-3xl border border-white/15 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold text-white ${
                      LIVE_ACTIVITY_META[activeActivity.type].badgeColor
                    }`}
                  >
                    ⚡ {LIVE_ACTIVITY_META[activeActivity.type].label}
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                    {isInstructor
                      ? `已作答 ${responses.length} / ${Math.max(participants.length, responses.length)} 人`
                      : `已作答 ${activeActivity.summary?.responseCount || 0} 人`}
                  </span>
                </div>
                <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                  {activeActivity.title}
                </h2>
                {activeActivity.prompt && (
                  <p className="mt-1 text-sm text-slate-300">{activeActivity.prompt}</p>
                )}
              </div>
            </div>

            <div
              className={`grid gap-6 ${
                activeActivity.screenshotUrl && activeActivity.type !== "hotspot"
                  ? "lg:grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              {activeActivity.screenshotUrl && activeActivity.type !== "hotspot" && (
                <div className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-black/50 p-2">
                  <img
                    src={activeActivity.screenshotUrl}
                    alt={activeActivity.title}
                    className="max-h-[55vh] w-auto rounded-xl object-contain"
                  />
                </div>
              )}

              <div className="flex flex-col justify-center">
                <ActivityResultsView
                  activity={activeActivity}
                  responses={isInstructor ? responses : undefined}
                  dark
                  showCorrectAnswer={activeActivity.status !== "active"}
                />
              </div>
            </div>
          </div>
        ) : mode === "feed" ? (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-sky-200">
              💬 課堂彈幕與提問牆（最新 {danmaku.length} 則）
            </h2>
            {danmaku.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-white/15 py-20 text-center text-slate-400">
                等待學員從手機發送彈幕或提問...
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {danmaku.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl border p-4 backdrop-blur-sm ${
                      m.pinned
                        ? "border-amber-400/70 bg-amber-500/15"
                        : "border-white/10 bg-white/5"
                    }`}
                  >
                    <p className="text-base font-bold leading-relaxed text-white">
                      {m.text}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-indigo-300">
                      — {m.isAnonymous ? "匿名學員" : m.authorName}
                      {m.pinned ? " · 📌 置頂" : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl font-black text-white">
                  ☁️ 課堂即時彈幕文字雲
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  學員在 Wallplus 底部輸入彈幕或提問，關鍵字會即時匯聚於此；當講師截圖出題時，畫面將自動切換為即時作答統計大屏！
                </p>
              </div>
            </div>
            <WordCloudView
              words={danmakuWords}
              dark
              emptyText="請學員掃描右上角 QR Code 或輸入代碼加入，並在底部輸入彈幕，文字雲將即時動態生成！"
            />
          </div>
        )}
      </main>

      <QrShareModal
        open={showQr}
        onClose={() => setShowQr(false)}
        title={wall.title}
        wallCode={wall.id}
        url={shareUrl}
        shortUrl={wall.shortUrl}
        canCreateShortUrl={isInstructor}
        onSaveShortUrl={(shortUrl) => svc.updateWall(wall.id, { shortUrl })}
      />
    </div>
  );
}
