"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pin } from "lucide-react";
import type { DanmakuMessage } from "@/types/wallplus";

interface DanmakuOverlayProps {
  messages: DanmakuMessage[];
  enabled: boolean;
  /** Number of horizontal lanes (default 6 on wall, 9 on big projection screen) */
  lanes?: number;
  /** Larger text on /live big projection screen */
  large?: boolean;
}

interface FlyingBullet {
  key: string;
  text: string;
  authorLabel: string;
  color: string;
  lane: number;
  durationSec: number;
}

export function DanmakuOverlay({
  messages,
  enabled,
  lanes = 6,
  large = false,
}: DanmakuOverlayProps) {
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const mountTimeRef = useRef<number>(Date.now());
  const laneCursorRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());
  const [bullets, setBullets] = useState<FlyingBullet[]>([]);

  const clearAllTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current.clear();
  };

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearAllTimers();
      setBullets([]);
      return;
    }

    function enqueue(list: DanmakuMessage[]) {
      const added: FlyingBullet[] = list.map((m) => {
        const lane = laneCursorRef.current % lanes;
        laneCursorRef.current += 1;
        const durationSec = Math.min(13, Math.max(8, 8.5 + m.text.length * 0.08));
        return {
          key: `${m.id}_${Date.now()}_${lane}`,
          text: m.text,
          authorLabel: m.isAnonymous ? "匿名" : m.authorName,
          color: m.color || "#ffffff",
          lane,
          durationSec,
        };
      });

      setBullets((prev) => [...prev.slice(-30), ...added]);

      for (const b of added) {
        const tid = window.setTimeout(() => {
          timersRef.current.delete(tid);
          setBullets((prev) => prev.filter((item) => item.key !== b.key));
        }, (b.durationSec + 0.5) * 1000);
        timersRef.current.add(tid);
      }
    }

    // Wait for first non-empty snapshot before marking initialized so refresh never floods history
    if (!initializedRef.current) {
      if (messages.length === 0) return;
      initializedRef.current = true;
      const threshold = mountTimeRef.current - 12_000;
      const fresh: DanmakuMessage[] = [];
      for (const m of messages) {
        seenIdsRef.current.add(m.id);
        if (m.createdAt >= threshold) {
          fresh.push(m);
        }
      }
      if (fresh.length > 0) {
        enqueue(fresh.reverse());
      }
      return;
    }

    const incoming = messages.filter((m) => !seenIdsRef.current.has(m.id));
    if (incoming.length === 0) return;
    for (const m of incoming) seenIdsRef.current.add(m.id);
    enqueue(incoming.reverse());
  }, [messages, enabled, lanes]);

  const pinnedMessages = messages.filter((m) => m.pinned && !m.answered).slice(0, 2);

  if (!enabled && pinnedMessages.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-14 z-30 overflow-hidden">
      {pinnedMessages.length > 0 && (
        <div className="mx-auto mb-2 flex max-w-2xl flex-col items-center gap-1.5 px-3">
          {pinnedMessages.map((pm) => (
            <div
              key={pm.id}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-amber-300/60 bg-slate-950/90 px-4 py-1.5 text-xs font-bold text-amber-100 shadow-xl backdrop-blur-md sm:text-sm"
            >
              <Pin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span className="shrink-0 text-amber-300">
                {pm.isAnonymous ? "匿名提問" : pm.authorName}：
              </span>
              <span className="truncate text-white">{pm.text}</span>
            </div>
          ))}
        </div>
      )}

      {enabled && (
        <div
          className="relative w-full overflow-hidden"
          style={{ height: `${lanes * (large ? 52 : 38)}px` }}
        >
          {bullets.map((b) => (
            <div
              key={b.key}
              className={`danmaku-bullet absolute left-0 whitespace-nowrap rounded-full bg-slate-950/70 px-3.5 py-1 font-extrabold shadow-lg backdrop-blur-[2px] ${
                large ? "text-xl sm:text-2xl" : "text-sm sm:text-base"
              }`}
              style={{
                top: `${b.lane * (large ? 50 : 36)}px`,
                color: b.color,
                animationDuration: `${b.durationSec}s`,
                textShadow: "0 1px 4px rgba(0,0,0,0.85)",
              }}
            >
              <span className="mr-1.5 text-[0.72em] font-semibold text-white/70">
                {b.authorLabel}
              </span>
              <span>{b.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
