"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DanmakuMessage } from "@/types/wallplus";

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

export function useDanmakuNotifications({
  wallTitle,
  messages,
}: {
  wallTitle: string;
  messages: DanmakuMessage[];
}) {
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifyError, setNotifyError] = useState("");

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  // Keep track of existing messages so enabling notifications doesn't spam old ones
  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      for (const m of messages) seenIdsRef.current.add(m.id);
      return;
    }

    const incoming = messages.filter((m) => !seenIdsRef.current.has(m.id));
    if (incoming.length === 0) return;
    for (const m of incoming) seenIdsRef.current.add(m.id);

    if (!notifyEnabled) return;

    // Only fire OS desktop notification when Wallplus is minimized or not focused (e.g. presenting PPT)
    const isWindowFocused =
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      document.hasFocus();

    if (soundEnabled && !isWindowFocused) {
      playGentleChime();
    }

    if (
      !isWindowFocused &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      for (const m of incoming.slice(0, 3)) {
        const author = m.isAnonymous ? "匿名學員" : m.authorName;
        const n = new Notification(`💬 ${author} 發問了`, {
          body: m.text,
          icon: "/wallplus-icon.png",
          tag: `wallplus-danmaku-${m.id}`,
          silent: !soundEnabled,
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      }
    }
  }, [messages, notifyEnabled, soundEnabled]);

  const toggleNotify = useCallback(async () => {
    setNotifyError("");
    if (notifyEnabled) {
      setNotifyEnabled(false);
      return;
    }

    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifyError("目前瀏覽器不支援系統通知，請使用桌面版 Chrome 或 Edge。");
      return;
    }

    let perm = Notification.permission;
    if (perm === "default") {
      try {
        perm = await Notification.requestPermission();
      } catch {
        setNotifyError("無法請求系統通知權限，請檢查瀏覽器設定。");
        return;
      }
    }

    if (perm !== "granted") {
      setNotifyError(
        "瀏覽器已封鎖通知權限，請點擊網址列左側圖示開啟「通知」後再試一次。"
      );
      return;
    }

    // Mark all current messages as seen before turning on
    for (const m of messages) seenIdsRef.current.add(m.id);
    setNotifyEnabled(true);

    if (soundEnabled) {
      playGentleChime();
    }

    // Fire a single quick preview notification so the instructor confirms it works & doesn't block PPT
    try {
      const n = new Notification(`✅ 背景提問通知已開啟 · ${wallTitle}`, {
        body: "播放 PPT 或縮小視窗時，學員發問會出現在螢幕角落，完全不擋簡報！",
        icon: "/wallplus-icon.png",
        tag: "wallplus-notify-ready",
      });
      window.setTimeout(() => n.close(), 4500);
    } catch {
      // ignore
    }
  }, [notifyEnabled, messages, soundEnabled, wallTitle]);

  return {
    notifyEnabled,
    soundEnabled,
    setSoundEnabled,
    notifyError,
    toggleNotify,
  };
}
