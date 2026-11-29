"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  GraduationCap,
  Printer,
  QrCode,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { QrShareModal } from "@/components/QrShareModal";
import { getWallService } from "@/lib/data/wall-service";
import { downloadTextFile, formatDateTime } from "@/lib/utils";
import type { TakeawayDoc } from "@/types/wallplus";

export default function PublishedTakeawayPage() {
  const params = useParams<{ wallId: string }>();
  const wallId = params.wallId;
  const svc = useMemo(() => getWallService(), []);

  const [takeaway, setTakeaway] = useState<TakeawayDoc | null | undefined>(
    undefined
  );
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    return svc.subscribeTakeaway(wallId, "published", setTakeaway);
  }, [svc, wallId]);

  const handleCopy = async () => {
    if (!takeaway) return;
    try {
      await navigator.clipboard.writeText(takeaway.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/wall/${wallId}/takeaway`;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <Navbar compact studentFacing />

      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/wall/${wallId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            回到課程互動牆
          </Link>

          {takeaway && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "已複製文字" : "複製重點"}
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${takeaway.wallTitle}-Takeaway.md`,
                    takeaway.markdown
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                下載 Markdown
              </button>

              <button
                type="button"
                onClick={() => setShowQr(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <QrCode className="h-3.5 w-3.5" />
                分享 QR
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
              >
                <Printer className="h-3.5 w-3.5" />
                匯出 PDF / 列印
              </button>
            </div>
          )}
        </div>

        {takeaway === undefined ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-16 text-center text-sm text-slate-400">
            載入課後 Takeaway 中...
          </div>
        ) : takeaway === null ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-16 text-center">
            <GraduationCap className="mx-auto h-12 w-12 text-slate-300" />
            <h1 className="mt-4 text-xl font-bold text-slate-800">
              講師尚未發佈本堂課的 Takeaway
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              課程結束且講師確認摘要內容並發佈後，您就能在此瀏覽並匯出帶回家！
            </p>
          </div>
        ) : (
          <article className="takeaway-sheet overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            {/* Editorial Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 px-8 py-8 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Sparkles className="h-4 w-4" />
                Wallplus 課後互動精華 Takeaway
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {takeaway.wallTitle}
              </h1>
              <p className="mt-2 text-xs text-slate-300">
                發佈時間：{formatDateTime(takeaway.publishedAt || takeaway.updatedAt)}
              </p>

              {/* Interaction Metrics */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[11px] text-slate-300">參與學員</p>
                  <p className="text-xl font-extrabold">
                    {takeaway.stats.participantCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[11px] text-slate-300">共創貼文</p>
                  <p className="text-xl font-extrabold">{takeaway.stats.postCount}</p>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[11px] text-slate-300">留言互動</p>
                  <p className="text-xl font-extrabold">
                    {takeaway.stats.commentCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[11px] text-slate-300">按讚共鳴</p>
                  <p className="text-xl font-extrabold">
                    {takeaway.stats.reactionCount}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
                  <p className="text-[11px] text-slate-300">投票回應</p>
                  <p className="text-xl font-extrabold">
                    {takeaway.stats.pollVoteCount}
                  </p>
                </div>
              </div>
            </div>

            {/* Rendered Markdown Content */}
            <div className="p-8 sm:p-10">
              <MarkdownRenderer markdown={takeaway.markdown} />
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-8 py-4 text-center text-xs text-slate-400">
              由 Wallplus 互動教學協作牆產生 · 願你把今天的收穫帶回日常實踐！
              <span className="mt-1 block text-[11px] text-slate-400/80">
                © 2026 莊惠如 · Wallplus · PolyForm Noncommercial 1.0.0
              </span>
            </div>
          </article>
        )}
      </main>

      <QrShareModal
        open={showQr}
        onClose={() => setShowQr(false)}
        title={`${takeaway?.wallTitle || "課後精華"} — Takeaway`}
        subtitle="掃描 QR Code 立即在手機閱讀或收藏本堂課 Takeaway"
        url={shareUrl}
      />
    </div>
  );
}
