"use client";

import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Printer,
  QrCode,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/client-auth-header";

interface QrShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wallCode?: string;
  url: string;
  /** Saved short URL persisted on the wall (e.g., https://is.gd/xxxxxx) */
  shortUrl?: string;
  /** Whether the current viewer can generate & save a short URL (instructor) */
  canCreateShortUrl?: boolean;
  onSaveShortUrl?: (shortUrl: string) => Promise<void> | void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a high-resolution (640x640) branded QR Code with errorCorrectionLevel "H"
 * and the custom Wallplus W+ icon neatly framed in the center.
 */
async function generateBrandedQrDataUrl(targetUrl: string): Promise<string> {
  const size = 640;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  await QRCode.toCanvas(canvas, targetUrl, {
    width: size,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.toDataURL("image/png");

  // Composite center Wallplus W+ logo
  try {
    const logo = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = "/wallplus-icon.png";
    });

    const badgeSize = Math.round(size * 0.23); // ~147px out of 640px (well within H 30% fault tolerance!)
    const badgeX = Math.round((size - badgeSize) / 2);
    const badgeY = Math.round((size - badgeSize) / 2);
    const pad = 12;

    // Crisp white rounded container with subtle border so QR modules never bleed into the logo
    ctx.save();
    drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 26);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();

    // Clip inner logo with rounded corners
    const logoSize = badgeSize - pad * 2;
    const logoX = badgeX + pad;
    const logoY = badgeY + pad;
    drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 18);
    ctx.clip();
    ctx.drawImage(logo, logoX, logoY, logoSize, logoSize);
    ctx.restore();
  } catch {
    // Fallback cleanly to plain high-res QR if icon fails to load
  }

  return canvas.toDataURL("image/png");
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function QrShareModal({
  open,
  onClose,
  title,
  subtitle = "手機掃描客製化 W+ QR Code，或於電腦輸入超短網址／課堂代碼即可免註冊加入",
  wallCode,
  url,
  shortUrl,
  canCreateShortUrl = false,
  onSaveShortUrl,
}: QrShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedShort, setCopiedShort] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [localShortUrl, setLocalShortUrl] = useState<string>(shortUrl || "");
  const [customAlias, setCustomAlias] = useState<string>("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [shortening, setShortening] = useState(false);
  const [shortenError, setShortenError] = useState("");

  useEffect(() => {
    setLocalShortUrl(shortUrl || "");
    setShortenError("");
    setCustomAlias("");
    setShowCustomInput(false);
  }, [shortUrl, open, url]);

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

  // Prefer built-in /w/{code} as target for external shortener (shorter canonical URL)
  const canonicalShortTarget = useMemo(() => {
    if (!effectiveUrl) return "";
    if (wallCode && /\/wall\/[^/?#]+$/i.test(effectiveUrl)) {
      return effectiveUrl.replace(/\/wall\/[^/?#]+$/i, `/w/${encodeURIComponent(wallCode)}`);
    }
    return effectiveUrl;
  }, [effectiveUrl, wallCode]);

  const isLanConverted = Boolean(lanIp && effectiveUrl !== url);
  const activeQrTarget = localShortUrl || effectiveUrl;

  useEffect(() => {
    if (!open || !activeQrTarget) return;
    let cancelled = false;
    generateBrandedQrDataUrl(activeQrTarget)
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeQrTarget]);

  if (!open) return null;

  const handleCopy = async (text: string, setter: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleGenerateShortUrl = async () => {
    setShortenError("");
    setShortening(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/shorten", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          url: canonicalShortTarget || effectiveUrl,
          customAlias: customAlias.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { shortUrl?: string; error?: string };
      if (!res.ok || !data.shortUrl) {
        throw new Error(data.error || "無法產生短網址，請稍後再試");
      }
      setLocalShortUrl(data.shortUrl);
      setCustomAlias("");
      setShowCustomInput(false);
      if (onSaveShortUrl) {
        await onSaveShortUrl(data.shortUrl);
      }
    } catch (err) {
      setShortenError(
        err instanceof Error ? err.message : "無法產生短網址，請稍後再試"
      );
    } finally {
      setShortening(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `wallplus-${wallCode || "qr"}-branded.png`;
    a.click();
  };

  const handlePrintPoster = () => {
    if (!qrDataUrl) return;
    const printWin = window.open("", "_blank", "width=820,height=980");
    if (!printWin) return;
    const displayUrl = localShortUrl || canonicalShortTarget || effectiveUrl;
    const prettyUrl = displayUrl.replace(/^https?:\/\//i, "");
    const safeTitle = escapeHtml(title);
    const safeCode = wallCode ? escapeHtml(wallCode) : "";
    const safeUrl = escapeHtml(prettyUrl);
    const logoUrl = `${window.location.origin}/wallplus-icon.png`;

    printWin.document.write(`<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle} — 課堂加入海報</title>
  <style>
    @page { size: A4 portrait; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
      background: #ffffff;
      color: #0f172a;
      display: flex;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 640px;
      border: 2px solid #e2e8f0;
      border-radius: 28px;
      padding: 36px 32px;
      text-align: center;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 20px;
      font-weight: 800;
      color: #4f46e5;
      margin-bottom: 12px;
    }
    .brand img { width: 34px; height: 34px; border-radius: 8px; }
    h1 {
      margin: 6px 0 8px;
      font-size: 32px;
      line-height: 1.25;
      font-weight: 900;
      color: #0f172a;
    }
    .sub {
      margin: 0 0 24px;
      font-size: 15px;
      color: #475569;
    }
    .qr-wrap {
      display: inline-block;
      padding: 16px;
      border: 2px solid #e2e8f0;
      border-radius: 24px;
      background: #ffffff;
      margin-bottom: 24px;
    }
    .qr-wrap img {
      display: block;
      width: 320px;
      height: 320px;
    }
    .box {
      background: #f8fafc;
      border: 2px solid #cbd5e1;
      border-radius: 18px;
      padding: 16px 20px;
      margin: 12px auto;
    }
    .box-label {
      font-size: 13px;
      font-weight: 700;
      color: #6366f1;
      margin-bottom: 6px;
    }
    .url-text {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 26px;
      font-weight: 900;
      color: #0f172a;
      word-break: break-all;
      letter-spacing: 0.02em;
    }
    .code-text {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 30px;
      font-weight: 900;
      letter-spacing: 0.14em;
      color: #4338ca;
    }
    .foot {
      margin-top: 24px;
      font-size: 12px;
      color: #64748b;
    }
    .no-print {
      margin-top: 20px;
    }
    .btn {
      background: #4f46e5;
      color: #fff;
      border: none;
      border-radius: 12px;
      padding: 12px 24px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
      .card { border: 2px solid #cbd5e1; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <img src="${logoUrl}" alt="Wallplus" />
      <span>Wallplus 互動教學協作牆</span>
    </div>
    <h1>${safeTitle}</h1>
    <p class="sub">免註冊！手機掃描 QR Code，或於電腦瀏覽器輸入短網址即可加入課堂與領取課後 Takeaway</p>

    <div class="qr-wrap">
      <img src="${qrDataUrl}" alt="Wallplus QR Code" />
    </div>

    <div class="box">
      <div class="box-label">💻 電腦使用者請輸入短網址</div>
      <div class="url-text">${safeUrl}</div>
    </div>

    ${
      safeCode
        ? `<div class="box">
      <div class="box-label">🔑 課堂牆代碼（於首頁輸入亦可加入）</div>
      <div class="code-text">${safeCode}</div>
    </div>`
        : ""
    }

    <div class="foot">© 2026 莊惠如 · Wallplus 互動教學協作牆</div>
    <div class="no-print">
      <button class="btn" onclick="window.print()">🖨️ 立即列印 / 另存 PDF</button>
    </div>
  </div>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 250); };
  </script>
</body>
</html>`);
    printWin.document.close();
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
          <span className="text-sm font-semibold">客製化 W+ QR Code 與超短網址</span>
        </div>
        <h3 className="mt-1.5 text-xl font-bold text-slate-900">{title}</h3>
        <p className="mt-1 text-xs text-slate-500">{subtitle}</p>

        {/* Branded W+ QR Code Display */}
        <div className="my-4 flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 p-4">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Wallplus Branded QR Code"
              className="h-56 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
            />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center text-sm text-slate-400">
              產生客製化 W+ QR Code 中...
            </div>
          )}

          {isLanConverted && (
            <div className="mt-3 flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-700">
              <Wifi className="h-3.5 w-3.5 shrink-0" />
              已自動轉為區網網址，同 Wi-Fi 手機可直接掃碼
            </div>
          )}
        </div>

        {/* Short URL Block (for PC/Laptop users) */}
        <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
              <Link2 className="h-3.5 w-3.5" />
              電腦版超短網址（方便手打輸入）
            </span>
            {canCreateShortUrl && localShortUrl && (
              <button
                type="button"
                onClick={() => setShowCustomInput((v) => !v)}
                className="text-[11px] font-bold text-emerald-700 underline hover:text-emerald-900"
              >
                {showCustomInput ? "收合" : "自訂／更換"}
              </button>
            )}
          </div>

          {localShortUrl ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2">
              <span className="truncate font-mono text-base font-extrabold text-slate-900">
                {localShortUrl.replace(/^https?:\/\//i, "")}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(localShortUrl, setCopiedShort)}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-500"
              >
                {copiedShort ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedShort ? "已複製" : "複製短網址"}
              </button>
            </div>
          ) : canCreateShortUrl ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={shortening}
                onClick={handleGenerateShortUrl}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {shortening ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {shortening ? "產生超短網址中..." : "⚡ 一鍵產生超短網址（約 12 字元）"}
              </button>
              <button
                type="button"
                onClick={() => setShowCustomInput((v) => !v)}
                className="w-full text-center text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                {showCustomInput ? "隱藏自訂短代碼" : "想自訂好記短代碼（如 is.gd/ai1201）？點此輸入"}
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              可直接使用下方代碼或連結加入。
            </p>
          )}

          {canCreateShortUrl && showCustomInput && (
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={customAlias}
                onChange={(e) => setCustomAlias(e.target.value)}
                placeholder="自訂短代碼（5～30 碼英數，如 ai1201）"
                className="min-w-0 flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={shortening}
                onClick={handleGenerateShortUrl}
                className="shrink-0 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {shortening ? "處理中..." : "套用"}
              </button>
            </div>
          )}

          {shortenError && (
            <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600">
              {shortenError}
            </p>
          )}
        </div>

        {/* Prominent Join Code Card */}
        {wallCode && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-indigo-600">
                課堂牆代碼（於首頁輸入即可加入）
              </p>
              <p className="mt-0.5 truncate font-mono text-lg font-extrabold tracking-wider text-slate-900">
                {wallCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(wallCode, setCopiedCode)}
              className="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCode ? "已複製" : "複製代碼"}
            </button>
          </div>
        )}

        {/* Original Full URL */}
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <input
            type="text"
            readOnly
            value={effectiveUrl}
            className="w-full bg-transparent text-xs text-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={() => handleCopy(effectiveUrl, setCopiedUrl)}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-slate-700"
          >
            {copiedUrl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copiedUrl ? "已複製" : "原連結"}
          </button>
        </div>

        {/* Action Buttons: Print Poster / Download Branded QR / Open */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handlePrintPoster}
            disabled={!qrDataUrl}
            className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            🖨️ 列印課堂海報／小卡（含 QR ＋ 短網址）
          </button>
          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            下載 W+ QR 圖檔
          </button>
          <a
            href={effectiveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4" />
            新分頁開啟
          </a>
        </div>
      </div>
    </div>
  );
}
