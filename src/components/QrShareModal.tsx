"use client";

import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, ExternalLink, QrCode, Wifi, X } from "lucide-react";

interface QrShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wallCode?: string;
  url: string;
}

export function QrShareModal({
  open,
  onClose,
  title,
  subtitle = "學員免註冊，掃描 QR Code 或輸入課堂代碼即可直接加入互動",
  wallCode,
  url,
}: QrShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // When instructor opens QR on localhost, detect PC's LAN IP so phones on the same Wi-Fi can scan it!
  useEffect(() => {
    if (!open || !url) return;
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(url);
    if (!isLocalhost) {
      setLanIp(null);
      return;
    }
    fetch("/api/network-info")
      .then((r) => r.json())
      .then((data: { lanIp?: string | null }) => setLanIp(data.lanIp || null))
      .catch(() => setLanIp(null));
  }, [open, url]);

  const effectiveUrl = useMemo(() => {
    if (!url) return "";
    if (!lanIp) return url;
    return url.replace(
      /^(https?:\/\/)(localhost|127\.0\.0\.1)(:\d+)?/i,
      `$1${lanIp}$3`
    );
  }, [url, lanIp]);

  const isLanConverted = Boolean(lanIp && effectiveUrl !== url);

  useEffect(() => {
    if (!open || !effectiveUrl) return;
    QRCode.toDataURL(effectiveUrl, {
      width: 340,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [open, effectiveUrl]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(effectiveUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyCode = async () => {
    if (!wallCode) return;
    try {
      await navigator.clipboard.writeText(wallCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `wallplus-${wallCode || "qr"}.png`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="pb-safe relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:max-h-[90vh] sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-indigo-600">
          <QrCode className="h-5 w-5" />
          <span className="text-sm font-semibold">課堂加入 QR Code 與代碼</span>
        </div>
        <h3 className="mt-1.5 text-xl font-bold text-slate-900">{title}</h3>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">{subtitle}</p>

        {/* Prominent Join Code Card */}
        {wallCode && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-indigo-600">
                課堂牆代碼（學員於首頁輸入即可加入）
              </p>
              <p className="mt-0.5 truncate font-mono text-lg font-extrabold tracking-wider text-slate-900">
                {wallCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCode ? "已複製" : "複製代碼"}
            </button>
          </div>
        )}

        <div className="my-4 flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Wallplus QR Code"
              className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
            />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center text-sm text-slate-400">
              產生 QR Code 中...
            </div>
          )}

          {isLanConverted && (
            <div className="mt-3 flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-200">
              <Wifi className="h-3.5 w-3.5 shrink-0" />
              已自動轉為區網網址，同 Wi-Fi 手機可直接掃碼
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <input
            type="text"
            readOnly
            value={effectiveUrl}
            className="w-full bg-transparent text-xs text-slate-600 outline-none"
          />
          <button
            type="button"
            onClick={handleCopyUrl}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-700"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedUrl ? "已複製" : "複製連結"}
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleDownloadQr}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            下載 QR 圖檔
          </button>
          <a
            href={effectiveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
          >
            <ExternalLink className="h-4 w-4" />
            新分頁開啟
          </a>
        </div>
      </div>
    </div>
  );
}
