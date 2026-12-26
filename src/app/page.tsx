"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Monitor,
  Presentation,
  QrCode,
  Sparkles,
  Users,
  Video,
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
    const match = cleaned.match(/\/(?:wall|w)\/([^/?#]+)/);
    let wallId = match ? match[1] : cleaned;
    if (/^wp[a-z0-9]{4}$/i.test(wallId)) {
      wallId = wallId.toUpperCase();
    }
    router.push(`/wall/${encodeURIComponent(wallId)}`);
  };

  return (
    <div className="min-h-screen bg-[#FFFDF7] text-slate-800">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:pt-18">
        {/* Hero */}
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-purple-100 px-4 py-1.5 text-xs font-bold text-purple-950">
            <Sparkles className="h-3.5 w-3.5 text-purple-700" />
            支援 500 人同時在線 · 專為工作坊與互動課堂打造的協作牆
          </div>

          <h1 className="mt-6 text-4xl font-black tracking-tight text-slate-900 sm:text-6xl">
            像放映 PPT 一樣
            <br />
            <span className="mt-2 inline-block rounded-3xl border border-pink-200 bg-pink-100 px-5 py-1 text-pink-950">
              掌控每一步課堂互動
            </span>
          </h1>

          <p className="mt-5 text-base leading-relaxed text-slate-700 sm:text-lg">
            Wallplus 結合 PPT 式逐步解鎖區段、備課題庫與 8 大即時互動題型（含圖上拖曳配對與電寫批改加分）、
            Windows 原生「WallPlus 主控台」極簡懸浮球與 15 種多媒體共創，下課一鍵產出全融合 AI Takeaway 與 Excel 報表。
          </p>

          {/* Quick Actions */}
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/wall/demo-ai-workshop"
              className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-pink-300 bg-pink-100 px-7 py-3.5 text-base font-extrabold text-pink-950 shadow-xs transition hover:bg-pink-200 sm:w-auto"
            >
              立即體驗互動示範牆
              <ArrowRight className="h-5 w-5 text-pink-800" />
            </Link>
            <Link
              href="/admin"
              className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-purple-300 bg-purple-100 px-7 py-3.5 text-base font-extrabold text-purple-950 shadow-xs transition hover:bg-purple-200 sm:w-auto"
            >
              進入講師後台管理
            </Link>
          </div>

          {/* Student Quick Join Box */}
          <form
            onSubmit={handleJoin}
            className="mx-auto mt-9 flex max-w-lg flex-col gap-2 rounded-full border-2 border-purple-200 bg-white p-2 shadow-sm sm:flex-row"
          >
            <div className="flex flex-1 items-center gap-2 px-3">
              <QrCode className="h-4 w-4 shrink-0 text-purple-700" />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="輸入 6 碼課堂代碼或貼上課程連結（例如 demo-ai-workshop）"
                className="w-full bg-transparent py-2 text-sm font-medium text-slate-800 placeholder-slate-400 outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-full border border-emerald-300 bg-emerald-100 px-6 py-2.5 text-sm font-extrabold text-emerald-950 transition hover:bg-emerald-200"
            >
              免註冊加入
            </button>
          </form>
        </div>

        {/* 6 Macaron Pastel Feature Cards */}
        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-3xl border border-purple-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-600">
              <Presentation className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              PPT 式逐步呈現區段
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              區段支援「隱藏／開放投稿／唯讀鎖定」三態控制，一鍵下一步即時同步全場；複製互動牆時還可把備課題庫與區段一次帶走。
            </p>
          </div>

          <div className="rounded-3xl border border-pink-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pink-100 text-pink-600">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              備課題庫 ＋ 8 大互動題型
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              課前先做好截圖題庫（預設投影防雷隱藏正解與備註），涵蓋投票、選擇（ABC／123）、文字雲、評分、圖上點選、電寫批改加分、拖曳排序與圖上拖曳分類配對！
            </p>
          </div>

          <div className="rounded-3xl border border-emerald-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
              <Monitor className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              WallPlus 主控台懸浮球
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              輕量 200 KB 原生 Windows 小工具！平時只顯示一顆極簡 W+ 圓球不擋 PPT，快點兩下展開題庫派題、秒截出題、透明彈幕、抽籤、搶答與 QR Code。
            </p>
          </div>

          <div className="rounded-3xl border border-sky-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
              <Video className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              15 種豐富附件全班共創
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              內建拍照、3 分鐘錄影與螢幕錄製、錄音、多色手繪、相簿、Google Drive 內嵌、地點與免 Key 站內網頁搜尋，全班公開互看互評。
            </p>
          </div>

          <div className="rounded-3xl border border-amber-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              500 人大場順跑 × 秒加入
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              專為數百人線上／實體研習優化：掃 QR Code 或輸入 6 碼短代碼填暱稱立即參與，延遲監聽與智慧圖檔壓縮讓手機操作流暢零卡頓。
            </p>
          </div>

          <div className="rounded-3xl border border-rose-200/80 bg-white/85 p-6 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <GraduationCap className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-slate-900">
              「下課」AI Takeaway ＋ Excel
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              一鍵融合共創貼文、互動題統計與彈幕焦點，以 Gemini AI 產出學員版與講師專屬教學洞察，支援 PDF、Markdown 與 6 工作表完整 Excel 報表。
            </p>
          </div>
        </div>
      </main>

      <CopyrightFooter variant="light" />
    </div>
  );
}
