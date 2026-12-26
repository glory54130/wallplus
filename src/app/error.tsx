"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFFDF9] px-4 text-center text-slate-800">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-rose-200 bg-rose-100 text-rose-600 shadow-sm">
        <AlertTriangle className="h-8 w-8" />
      </div>
      <h1 className="mt-5 text-2xl font-black tracking-tight text-slate-900">
        頁面發生暫時性錯誤
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        {error?.message || "系統處理時遇到未預期的問題，請重試一次或回到首頁。"}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-500"
        >
          <RotateCcw className="h-4 w-4" />
          重新載入
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <Home className="h-4 w-4" />
          回到首頁
        </Link>
      </div>
    </div>
  );
}
