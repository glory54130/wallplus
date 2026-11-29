"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  GraduationCap,
  Layers,
  MessageSquare,
  Presentation,
  QrCode,
  Sparkles,
  Video,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CopyrightFooter } from "@/components/CopyrightFooter";

export default function HomePage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim();
    if (!cleaned) return;
    // Allow pasting full URL or bare wall ID / short code (case-insensitive for WPxxxx codes)
    const match = cleaned.match(/\/wall\/([^/?#]+)/);
    let wallId = match ? match[1] : cleaned;
    if (/^wp[a-z0-9]{4}$/i.test(wallId)) {
      wallId = wallId.toUpperCase();
    }
    router.push(`/wall/${encodeURIComponent(wallId)}`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-indigo-950/60 to-slate-950 text-white">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:pt-20">
        {/* Hero */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-4 py-1.5 text-xs font-semibold text-indigo-200">
            <Sparkles className="h-3.5 w-3.5" />
            專為工作坊與互動課堂打造的協作牆
          </div>

          <h1 className="mt-6 bg-gradient-to-r from-white via-indigo-100 to-violet-200 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-6xl">
            像放映 PPT 一樣
            <br />
            掌控每一步課堂互動
          </h1>

          <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
            Wallplus 結合 PPT 式逐步解鎖區段、一鍵截圖即時出題、彈幕文字雲大屏與 15 種多媒體全班共創，
            下課時一鍵生成全融合 AI Takeaway，把整堂課的互動與靈感完整帶回家。
          </p>

          {/* Quick Actions */}
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/wall/demo-ai-workshop"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 px-6 py-3.5 text-base font-bold text-white shadow-xl shadow-indigo-500/25 transition hover:brightness-110 sm:w-auto"
            >
              立即體驗互動示範牆
              <ArrowRight className="h-5 w-5" />
            </Link>
            <Link
              href="/admin"
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 text-base font-semibold text-white transition hover:bg-white/10 sm:w-auto"
            >
              進入講師後台管理
            </Link>
          </div>

          {/* Student Quick Join Box */}
          <form
            onSubmit={handleJoin}
            className="mx-auto mt-10 flex max-w-lg flex-col gap-2 rounded-2xl border border-white/15 bg-white/5 p-2 backdrop-blur-sm sm:flex-row"
          >
            <div className="flex flex-1 items-center gap-2 px-3">
              <QrCode className="h-4 w-4 shrink-0 text-indigo-300" />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="輸入課堂牆代碼或貼上課程連結（例如 demo-ai-workshop）"
                className="w-full bg-transparent py-2 text-sm text-white placeholder-slate-400 outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-indigo-50"
            >
              免註冊加入
            </button>
          </form>
        </div>

        {/* 6 Core Feature Cards */}
        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <Presentation className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">PPT 式逐步呈現區段</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              區段支援「隱藏／開放投稿／唯讀鎖定」三態控制。一鍵下一步即時同步全場，學員絕不會傳錯區段。
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
              <Zap className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">截圖即時出題（6 大題型）</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              一鍵截取簡報畫面或 Ctrl+V 貼圖，立即推送投票、選擇題、問答文字雲、評分、圖上點選與電寫疊圖作答。
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <MessageSquare className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">即時彈幕與文字雲大屏</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              學員可隨時發送實名／匿名彩色彈幕提問，講師可釘選問題並搭配專屬大屏投影頁即時呈現繁中文字雲。
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300">
              <Video className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">15 種豐富附件全班共創</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              內建拍照、3 分鐘錄影與螢幕錄製、錄音、多色手繪、相簿、Google Drive 內嵌與免 Key 站內搜尋 YouTube／圖片／GIF／網頁，全班公開互看互評。
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
              <Layers className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">掃碼免註冊秒加入</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              支援百人以下小班即時協作。學員掃 QR Code 或輸入 6 碼短代碼填暱稱即可發文、作答與發彈幕，零教學摩擦。
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-bold">「下課」全融合 AI Takeaway</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              一鍵彙整全班共創作品、即時互動截圖與統計、彈幕提問焦點，區分學員版與講師專屬教學洞察，支援 PDF／Markdown 帶回家。
            </p>
          </div>
        </div>
      </main>
      <CopyrightFooter variant="dark" />
    </div>
  );
}
