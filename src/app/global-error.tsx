"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-Hant">
      <body className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFFDF9] px-4 text-center font-sans text-slate-800">
        <h1 className="text-2xl font-black text-slate-900">系統發生嚴重錯誤</h1>
        <p className="mt-2 text-sm text-slate-600">
          請點擊下方按鈕重新載入頁面，若問題持續發生請聯繫管理員。
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 rounded-full bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
        >
          重新載入
        </button>
      </body>
    </html>
  );
}
