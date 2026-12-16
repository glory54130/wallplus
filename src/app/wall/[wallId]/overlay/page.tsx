"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import {
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pin,
  RefreshCw,
  X,
} from "lucide-react";
import { getWallService } from "@/lib/data/wall-service";
import type { DanmakuMessage, Wall } from "@/types/wallplus";

interface WallplusOverlayBridge {
  setInteractive: (interactive: boolean) => void;
  openLauncher: () => void;
  quit: () => void;
}

declare global {
  interface Window {
    wallplusOverlay?: WallplusOverlayBridge;
  }
}

interface FlyingBullet {
  key: string;
  text: string;
  authorLabel: string;
  color: string;
  lane: number;
  durationSec: number;
}

export default function TransparentOverlayPage() {
  const params = useParams<{ wallId: string }>();
  const wallId = params.wallId;
  const svc = useMemo(() => getWallService(), []);

  const [wall, setWall] = useState<Wall | null | undefined>(undefined);
  const [danmaku, setDanmaku] = useState<DanmakuMessage[]>([]);
  const [bullets, setBullets] = useState<FlyingBullet[]>([]);
  const [danmakuVisible, setDanmakuVisible] = useState(true);
  const [qrExpanded, setQrExpanded] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [hovered, setHovered] = useState(false);

  // Draggable QR widget position (defaults to bottom-right, above PowerPoint controls)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const draggingRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const laneCursorRef = useRef(0);

  // Force 100% transparent page background for Electron transparent overlay window
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.background;
    const prevBodyBg = body.style.background;
    const prevOverflow = body.style.overflow;

    html.style.background = "transparent";
    body.style.background = "transparent";
    body.style.overflow = "hidden";

    // Start click-through by default inside Electron
    window.wallplusOverlay?.setInteractive(false);

    // Position QR widget near bottom-right corner on mount
    setPos({
      x: Math.max(16, window.innerWidth - 138),
      y: Math.max(16, window.innerHeight - 196),
    });

    const handleResize = () => {
      setPos((prev) => {
        if (!prev) return prev;
        return {
          x: Math.min(Math.max(8, prev.x), Math.max(8, window.innerWidth - 120)),
          y: Math.min(Math.max(8, prev.y), Math.max(8, window.innerHeight - 140)),
        };
      });
    };
    window.addEventListener("resize", handleResize);

    return () => {
      html.style.background = prevHtmlBg;
      body.style.background = prevBodyBg;
      body.style.overflow = prevOverflow;
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Subscribe to wall metadata & real-time danmaku stream
  useEffect(() => {
    const u1 = svc.subscribeWall(wallId, setWall);
    const u2 = svc.subscribeDanmaku(wallId, setDanmaku, 60);
    return () => {
      u1();
      u2();
    };
  }, [svc, wallId]);

  // Generate branded QR Code with W+ center icon
  useEffect(() => {
    if (typeof window === "undefined") return;
    const joinUrl =
      wall?.shortUrl?.trim() || `${window.location.origin}/wall/${wallId}`;

    let cancelled = false;
    (async () => {
      try {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        await QRCode.toCanvas(canvas, joinUrl, {
          width: size,
          margin: 1,
          errorCorrectionLevel: "H",
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        const ctx = canvas.getContext("2d");
        if (ctx) {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              const badge = Math.round(size * 0.24);
              const bx = Math.round((size - badge) / 2);
              const by = Math.round((size - badge) / 2);
              ctx.fillStyle = "#ffffff";
              ctx.beginPath();
              ctx.roundRect(bx - 5, by - 5, badge + 10, badge + 10, 12);
              ctx.fill();
              ctx.drawImage(img, bx, by, badge, badge);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = "/wallplus-icon.png";
          });
        }
        if (!cancelled) {
          setQrDataUrl(canvas.toDataURL("image/png"));
        }
      } catch {
        // ignore QR errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [wallId, wall?.shortUrl]);

  // Animate newly arriving danmaku bullets across the transparent screen
  useEffect(() => {
    if (!danmakuVisible) {
      setBullets([]);
      return;
    }

    const lanes = 7;
    if (!initializedRef.current) {
      initializedRef.current = true;
      const now = Date.now();
      const fresh: DanmakuMessage[] = [];
      for (const m of danmaku) {
        seenIdsRef.current.add(m.id);
        if (now - m.createdAt <= 10_000) {
          fresh.push(m);
        }
      }
      if (fresh.length > 0) enqueue(fresh.reverse());
      return;
    }

    const incoming = danmaku.filter((m) => !seenIdsRef.current.has(m.id));
    if (incoming.length === 0) return;
    for (const m of incoming) seenIdsRef.current.add(m.id);
    enqueue(incoming.reverse());

    function enqueue(list: DanmakuMessage[]) {
      const added: FlyingBullet[] = list.map((m) => {
        const lane = laneCursorRef.current % lanes;
        laneCursorRef.current += 1;
        const durationSec = Math.min(13, Math.max(8, 8.5 + m.text.length * 0.08));
        return {
          key: `${m.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          text: m.text,
          authorLabel: m.isAnonymous ? "匿名" : m.authorName,
          color: m.color || "#ffffff",
          lane,
          durationSec,
        };
      });

      setBullets((prev) => [...prev.slice(-30), ...added]);

      for (const b of added) {
        window.setTimeout(() => {
          setBullets((prev) => prev.filter((item) => item.key !== b.key));
        }, (b.durationSec + 0.6) * 1000);
      }
    }
  }, [danmaku, danmakuVisible]);

  const pinnedMessages = danmaku.filter((m) => m.pinned && !m.answered).slice(0, 2);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - pos.x,
      offsetY: e.clientY - pos.y,
    };
    window.wallplusOverlay?.setInteractive(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || draggingRef.current.pointerId !== e.pointerId) return;
    const width = qrExpanded ? 236 : 114;
    const height = qrExpanded ? 290 : 148;
    const nextX = Math.min(
      Math.max(8, e.clientX - draggingRef.current.offsetX),
      Math.max(8, window.innerWidth - width - 8)
    );
    const nextY = Math.min(
      Math.max(8, e.clientY - draggingRef.current.offsetY),
      Math.max(8, window.innerHeight - height - 8)
    );
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current?.pointerId === e.pointerId) {
      draggingRef.current = null;
      if (!hovered) {
        window.wallplusOverlay?.setInteractive(false);
      }
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-transparent select-none">
      {/* Pinned Q&A Spotlight (Top Center, Transparent Backdrop) */}
      {pinnedMessages.length > 0 && (
        <div className="mx-auto mt-3 flex max-w-3xl flex-col items-center gap-1.5 px-4">
          {pinnedMessages.map((pm) => (
            <div
              key={pm.id}
              className="inline-flex max-w-full items-center gap-2 rounded-full border-2 border-amber-300 bg-slate-950/88 px-5 py-2 text-base font-extrabold text-amber-100 shadow-2xl"
            >
              <Pin className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="shrink-0 text-amber-300">
                {pm.isAnonymous ? "匿名提問" : pm.authorName}：
              </span>
              <span className="truncate text-white">{pm.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Full-Width Transparent Flying Danmaku Stage */}
      {danmakuVisible && (
        <div className="relative mt-2 w-full overflow-hidden" style={{ height: "420px" }}>
          {bullets.map((b) => (
            <div
              key={b.key}
              className="danmaku-bullet absolute left-0 whitespace-nowrap rounded-full bg-slate-950/75 px-4 py-1.5 text-xl font-black shadow-xl sm:text-2xl"
              style={{
                top: `${b.lane * 56}px`,
                color: b.color,
                animationDuration: `${b.durationSec}s`,
                textShadow:
                  "0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)",
              }}
            >
              <span className="mr-2 text-[0.7em] font-bold text-white/80">
                {b.authorLabel}
              </span>
              <span>{b.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Draggable Compact QR Code Floating Widget (Only this box captures mouse!) */}
      {pos && (
        <div
          onMouseEnter={() => {
            setHovered(true);
            window.wallplusOverlay?.setInteractive(true);
          }}
          onMouseLeave={() => {
            setHovered(false);
            if (!draggingRef.current) {
              window.wallplusOverlay?.setInteractive(false);
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            width: qrExpanded ? "232px" : "112px",
          }}
          className="pointer-events-auto fixed z-50 cursor-grab rounded-2xl border border-slate-200/90 bg-white/95 p-2 text-center shadow-2xl transition-[width] duration-150 active:cursor-grabbing"
        >
          {/* Micro Hover Action Bar */}
          <div className="mb-1 flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-black text-indigo-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {wallId}
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setQrExpanded((v) => !v)}
                title={qrExpanded ? "縮小 QR Code" : "放大 QR Code 讓學員掃描"}
                className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
              >
                {qrExpanded ? (
                  <Minimize2 className="h-3 w-3" />
                ) : (
                  <Maximize2 className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setDanmakuVisible((v) => !v)}
                title={danmakuVisible ? "暫停顯示彈幕" : "恢復顯示彈幕"}
                className={`rounded p-0.5 ${
                  danmakuVisible
                    ? "text-emerald-600 hover:bg-emerald-50"
                    : "text-slate-400 hover:bg-slate-100"
                }`}
              >
                {danmakuVisible ? (
                  <Eye className="h-3 w-3" />
                ) : (
                  <EyeOff className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>

          {/* Branded QR Code */}
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Wallplus QR Code"
              draggable={false}
              className="mx-auto w-full rounded-lg"
            />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400">
              載入中
            </div>
          )}

          <p className="mt-1 truncate text-[10px] font-bold text-slate-700">
            {wall?.title || "掃碼互動發彈幕"}
          </p>

          {/* Extra quick buttons shown on hover or when expanded */}
          {(hovered || qrExpanded) && (
            <div className="mt-1.5 flex items-center justify-center gap-1 border-t border-slate-100 pt-1">
              <button
                type="button"
                onClick={() => window.wallplusOverlay?.openLauncher()}
                title="切換課堂代碼"
                className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                換課堂
              </button>
              <button
                type="button"
                onClick={() => window.wallplusOverlay?.quit()}
                title="關閉透明彈幕小幫手"
                className="inline-flex items-center gap-0.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 hover:bg-rose-100"
              >
                <X className="h-2.5 w-2.5" />
                關閉
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
