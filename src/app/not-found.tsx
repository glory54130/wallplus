import Link from "next/link";
import { Home, SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFFDF9] px-4 text-center text-slate-800">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-purple-200 bg-purple-100 text-purple-600 shadow-sm">
        <SearchX className="h-8 w-8" />
      </div>
      <h1 className="mt-5 text-3xl font-black tracking-tight text-slate-900">
        找不到這個頁面
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        你前往的課堂牆可能已結束、代碼輸入有誤，或是這個網址不存在。
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-full border-2 border-pink-300 bg-pink-100 px-6 py-2.5 text-sm font-extrabold text-pink-950 transition hover:bg-pink-200"
      >
        <Home className="h-4 w-4" />
        回到 Wallplus 首頁
      </Link>
    </div>
  );
}
