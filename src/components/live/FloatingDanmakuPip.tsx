"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DanmakuMessage } from "@/types/wallplus";

interface DocumentPiP {
  requestWindow: (options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
  }) => Promise<Window>;
  window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPiP;
  }
}

interface FloatingBullet {
  key: string;
  text: string;
  authorLabel: string;
  color: string;
  lane: number;
  durationSec: number;
}

interface CanvasBullet {
  text: string;
  color: string;
  x: number;
  y: number;
  speed: number;
}

const PIP_STYLES = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #0b1120;
    color: #f8fafc;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft JhengHei", "PingFang TC", sans-serif;
    user-select: none;
  }
  @keyframes wallplusPipFly {
    0% { transform: translate3d(100vw, 0, 0); }
    100% { transform: translate3d(-115%, 0, 0); }
  }
  .pip-root {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, #0b1120 0%, #172038 100%);
  }
  .pip-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 5px 10px;
    background: rgba(15, 23, 42, 0.92);
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    font-size: 11px;
    flex-shrink: 0;
  }
  .pip-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 800;
    color: #e2e8f0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pip-dot {
    width: 8px;
    height: 8px;
    border-radius: 9999px;
    background: #34d399;
    box-shadow: 0 0 8px #34d399;
    flex-shrink: 0;
  }
  .pip-controls {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .pip-btn {
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    border-radius: 6px;
    padding: 2px 7px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }
  .pip-btn:hover { background: rgba(255, 255, 255, 0.18); }
  .pip-btn.active {
    background: #4f46e5;
    border-color: #6366f1;
    color: #ffffff;
  }
  .pip-pinned {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 12px;
    background: rgba(245, 158, 11, 0.18);
    border-bottom: 1px solid rgba(251, 191, 36, 0.35);
    color: #fef3c7;
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 0;
  }
  .pip-stage {
    position: relative;
    flex: 1;
    overflow: hidden;
    width: 100%;
  }
  .pip-bullet {
    position: absolute;
    left: 0;
    white-space: nowrap;
    border-radius: 9999px;
    background: rgba(2, 6, 23, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.12);
    padding: 4px 14px;
    font-weight: 800;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
    animation-name: wallplusPipFly;
    animation-timing-function: linear;
    animation-fill-mode: forwards;
    will-change: transform;
  }
  .pip-author {
    margin-right: 6px;
    font-size: 0.72em;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.72);
  }
  .pip-empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: rgba(148, 163, 184, 0.75);
    font-size: 13px;
    font-weight: 600;
    padding: 0 12px;
    text-align: center;
  }
  .pip-feed {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    height: 100%;
    overflow-y: auto;
  }
  .pip-feed-item {
    display: flex;
    align-items: baseline;
    gap: 8px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.06);
    padding: 6px 10px;
    font-weight: 700;
  }
`;

function FloatingDanmakuView({
  wallTitle,
  messages,
}: {
  wallTitle: string;
  messages: DanmakuMessage[];
}) {
  const [viewMode, setViewMode] = useState<"fly" | "feed">("fly");
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [bullets, setBullets] = useState<FloatingBullet[]>([]);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const laneRef = useRef(0);

  const lanes = fontSize === "lg" ? 2 : 3;
  const laneHeight = fontSize === "lg" ? 48 : fontSize === "md" ? 38 : 30;
  const fontPx = fontSize === "lg" ? 24 : fontSize === "md" ? 18 : 14;

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      const now = Date.now();
      const recent: DanmakuMessage[] = [];
      for (const m of messages) {
        seenIdsRef.current.add(m.id);
        if (now - m.createdAt <= 15_000) {
          recent.push(m);
        }
      }
      if (recent.length > 0) enqueue(recent.reverse());
      return;
    }

    const incoming = messages.filter((m) => !seenIdsRef.current.has(m.id));
    if (incoming.length === 0) return;
    for (const m of incoming) seenIdsRef.current.add(m.id);
    enqueue(incoming.reverse());

    function enqueue(list: DanmakuMessage[]) {
      const added: FloatingBullet[] = list.map((m) => {
        const lane = laneRef.current % lanes;
        laneRef.current += 1;
        const durationSec = Math.min(12, Math.max(7.5, 8 + m.text.length * 0.07));
        return {
          key: `${m.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          text: m.text,
          authorLabel: m.isAnonymous ? "匿名" : m.authorName,
          color: m.color || "#ffffff",
          lane,
          durationSec,
        };
      });

      setBullets((prev) => [...prev.slice(-24), ...added]);
      for (const b of added) {
        window.setTimeout(() => {
          setBullets((prev) => prev.filter((item) => item.key !== b.key));
        }, (b.durationSec + 0.5) * 1000);
      }
    }
  }, [messages, lanes]);

  const pinned = messages.find((m) => m.pinned && !m.answered);
  const latestFeed = messages.slice(0, 6);

  return (
    <div className="pip-root">
      <div className="pip-bar">
        <div className="pip-title">
          <span className="pip-dot" />
          <span>置頂彈幕 · {wallTitle}</span>
          <span style={{ color: "#94a3b8", fontWeight: 600 }}>
            （{messages.length} 則）
          </span>
        </div>
        <div className="pip-controls">
          <button
            type="button"
            className={`pip-btn ${viewMode === "fly" ? "active" : ""}`}
            onClick={() => setViewMode("fly")}
          >
            飛彈幕
          </button>
          <button
            type="button"
            className={`pip-btn ${viewMode === "feed" ? "active" : ""}`}
            onClick={() => setViewMode("feed")}
          >
            最新列
          </button>
          <button
            type="button"
            className="pip-btn"
            onClick={() =>
              setFontSize((s) => (s === "sm" ? "md" : s === "md" ? "lg" : "sm"))
            }
            title="切換字體大小"
          >
            字體：{fontSize === "sm" ? "小" : fontSize === "md" ? "中" : "大"}
          </button>
        </div>
      </div>

      {pinned && (
        <div className="pip-pinned">
          <span>📌</span>
          <span style={{ color: "#fcd34d" }}>
            {pinned.isAnonymous ? "匿名提問" : pinned.authorName}：
          </span>
          <span>{pinned.text}</span>
        </div>
      )}

      {viewMode === "fly" ? (
        <div className="pip-stage">
          {bullets.length === 0 && (
            <div className="pip-empty">
              等待學員發送彈幕中…（此視窗已置頂，播放 PowerPoint 簡報時也會保持在最上層）
            </div>
          )}
          {bullets.map((b) => (
            <div
              key={b.key}
              className="pip-bullet"
              style={{
                top: `${8 + b.lane * laneHeight}px`,
                fontSize: `${fontPx}px`,
                color: b.color,
                animationDuration: `${b.durationSec}s`,
              }}
            >
              <span className="pip-author">{b.authorLabel}</span>
              <span>{b.text}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="pip-feed">
          {latestFeed.length === 0 ? (
            <div className="pip-empty">目前還沒有學員彈幕</div>
          ) : (
            latestFeed.map((m) => (
              <div
                key={m.id}
                className="pip-feed-item"
                style={{ fontSize: `${Math.max(13, fontPx - 2)}px` }}
              >
                <span style={{ color: "#38bdf8", fontSize: "0.8em", flexShrink: 0 }}>
                  {m.isAnonymous ? "匿名" : m.authorName}
                </span>
                <span style={{ color: m.color || "#ffffff" }}>{m.text}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Hook that manages an Always-on-Top Floating Danmaku Window.
 * - Uses Document Picture-in-Picture API on Chrome/Edge 116+ (stays on top of PowerPoint F5 slideshow!)
 * - Automatically falls back to Canvas-to-Video Picture-in-Picture on other browsers.
 */
export function useFloatingDanmakuPip({
  wallTitle,
  messages,
}: {
  wallTitle: string;
  messages: DanmakuMessage[];
}) {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [videoPipActive, setVideoPipActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Refs for Canvas Video PiP fallback
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const canvasBulletsRef = useRef<CanvasBullet[]>([]);
  const canvasSeenRef = useRef<Set<string>>(new Set());
  const messagesRef = useRef<DanmakuMessage[]>(messages);
  messagesRef.current = messages;

  // Feed new messages into Canvas PiP fallback when active
  useEffect(() => {
    if (!videoPipActive) return;
    for (const m of messages) {
      if (!canvasSeenRef.current.has(m.id)) {
        canvasSeenRef.current.add(m.id);
        const author = m.isAnonymous ? "匿名" : m.authorName;
        const lane = canvasBulletsRef.current.length % 3;
        canvasBulletsRef.current.push({
          text: `${author}: ${m.text}`,
          color: m.color || "#ffffff",
          x: 960,
          y: 62 + lane * 44,
          speed: 2.6 + Math.min(2, m.text.length * 0.04),
        });
      }
    }
  }, [messages, videoPipActive]);

  const stopVideoPip = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (typeof document !== "undefined" && document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    }
    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
      videoRef.current.remove();
      videoRef.current = null;
    }
    canvasRef.current = null;
    setVideoPipActive(false);
  }, []);

  const closePip = useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
    stopVideoPip();
  }, [pipWindow, stopVideoPip]);

  const openPip = useCallback(async () => {
    setErrorMsg("");

    // 1. Primary: Document Picture-in-Picture (Chrome / Edge 116+)
    if (typeof window !== "undefined" && window.documentPictureInPicture) {
      try {
        if (pipWindow && !pipWindow.closed) {
          pipWindow.focus();
          return;
        }
        const win = await window.documentPictureInPicture.requestWindow({
          width: 920,
          height: 165,
        });
        win.document.title = `Wallplus 置頂彈幕 - ${wallTitle}`;
        const styleEl = win.document.createElement("style");
        styleEl.textContent = PIP_STYLES;
        win.document.head.appendChild(styleEl);

        const handleClose = () => {
          setPipWindow(null);
        };
        win.addEventListener("pagehide", handleClose);
        setPipWindow(win);
        return;
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "無法開啟置頂彈幕視窗"
        );
        return;
      }
    }

    // 2. Fallback: Canvas-to-Video Picture-in-Picture (Safari / older Chromium)
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("無法初始化彈幕畫布");

      canvasSeenRef.current = new Set(messagesRef.current.map((m) => m.id));
      canvasBulletsRef.current = [];
      canvasRef.current = canvas;

      const drawFrame = () => {
        ctx.fillStyle = "#0b1120";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
        ctx.fillRect(0, 0, canvas.width, 30);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 14px sans-serif";
        ctx.fillText(
          `Wallplus 置頂彈幕 · ${wallTitle}（${messagesRef.current.length} 則）`,
          14,
          20
        );

        ctx.font = "bold 26px sans-serif";
        const active: CanvasBullet[] = [];
        for (const b of canvasBulletsRef.current) {
          b.x -= b.speed;
          const w = ctx.measureText(b.text).width;
          if (b.x + w > -20) {
            ctx.fillStyle = b.color;
            ctx.fillText(b.text, b.x, b.y);
            active.push(b);
          }
        }
        canvasBulletsRef.current = active;

        if (active.length === 0) {
          ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
          ctx.font = "600 18px sans-serif";
          ctx.fillText(
            "等待學員發送彈幕中…（簡報播放時保持置頂顯示）",
            220,
            115
          );
        }

        rafRef.current = requestAnimationFrame(drawFrame);
      };
      drawFrame();

      const stream = canvas.captureStream(30);
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      video.style.position = "fixed";
      video.style.opacity = "0";
      video.style.pointerEvents = "none";
      video.style.width = "1px";
      video.style.height = "1px";
      document.body.appendChild(video);
      videoRef.current = video;

      await video.play();
      if (!("requestPictureInPicture" in video)) {
        throw new Error(
          "目前瀏覽器不支援浮動置頂視窗，建議使用桌面版 Chrome 或 Edge 開啟"
        );
      }
      video.addEventListener("leavepictureinpicture", () => {
        stopVideoPip();
      });
      await video.requestPictureInPicture();
      setVideoPipActive(true);
    } catch (err) {
      stopVideoPip();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "目前瀏覽器不支援浮動置頂視窗，建議使用桌面版 Chrome 或 Edge"
      );
    }
  }, [pipWindow, wallTitle, stopVideoPip]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
      stopVideoPip();
    };
  }, [pipWindow, stopVideoPip]);

  const isOpen = Boolean((pipWindow && !pipWindow.closed) || videoPipActive);

  const togglePip = useCallback(() => {
    if (isOpen) {
      closePip();
    } else {
      void openPip();
    }
  }, [isOpen, closePip, openPip]);

  const pipPortal =
    pipWindow && !pipWindow.closed
      ? createPortal(
          <FloatingDanmakuView wallTitle={wallTitle} messages={messages} />,
          pipWindow.document.body
        )
      : null;

  return {
    isPipOpen: isOpen,
    pipError: errorMsg,
    togglePip,
    closePip,
    pipPortal,
  };
}
