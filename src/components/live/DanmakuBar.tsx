"use client";

import React, { useState } from "react";
import { Cloud, MessageCircle, Send, User, UserX } from "lucide-react";

interface DanmakuBarProps {
  enabled: boolean;
  allowAnonymous: boolean;
  disabled?: boolean;
  messageCount: number;
  onSend: (text: string, isAnonymous: boolean, color: string) => Promise<void>;
  onOpenDrawer: () => void;
}

const BULLET_COLORS = [
  { hex: "#ffffff", label: "純白" },
  { hex: "#fde047", label: "亮黃" },
  { hex: "#67e8f9", label: "天藍" },
  { hex: "#86efac", label: "嫩綠" },
  { hex: "#f9a8d4", label: "粉紅" },
  { hex: "#fdba74", label: "暖橘" },
];

export function DanmakuBar({
  enabled,
  allowAnonymous,
  disabled = false,
  messageCount,
  onSend,
  onOpenDrawer,
}: DanmakuBarProps) {
  const [text, setText] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [color, setColor] = useState(BULLET_COLORS[0].hex);
  const [sending, setSending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [sendError, setSendError] = useState("");

  if (!enabled) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || disabled) return;
    if (Date.now() < cooldownUntil) return;

    setSending(true);
    setSendError("");
    try {
      await onSend(trimmed, allowAnonymous && isAnonymous, color);
      setText("");
      setCooldownUntil(Date.now() + 2000);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "彈幕發送失敗，請稍後再試");
      window.setTimeout(() => setSendError(""), 3000);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="no-print sticky bottom-0 z-30 border-t border-white/15 bg-slate-950/90 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-white backdrop-blur-md">
      {sendError && (
        <p className="mx-auto mb-1.5 max-w-4xl text-center text-[11px] font-bold text-rose-300">
          {sendError}
        </p>
      )}
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex max-w-4xl items-center gap-1.5 sm:gap-2"
      >
        {/* Open Danmaku List & Word Cloud Drawer */}
        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20"
          title="查看彈幕提問清單與即時文字雲"
        >
          <Cloud className="h-4 w-4 text-sky-300" />
          <span className="hidden sm:inline">彈幕／文字雲</span>
          {messageCount > 0 && (
            <span className="rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              {messageCount}
            </span>
          )}
        </button>

        {/* Anonymous toggle */}
        {allowAnonymous && (
          <button
            type="button"
            onClick={() => setIsAnonymous((v) => !v)}
            className={`flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
              isAnonymous
                ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                : "border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
            title={isAnonymous ? "目前為匿名彈幕，點此改為實名" : "目前為實名彈幕，點此改為匿名"}
          >
            {isAnonymous ? (
              <UserX className="h-3.5 w-3.5" />
            ) : (
              <User className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{isAnonymous ? "匿名" : "實名"}</span>
          </button>
        )}

        {/* Color swatches (desktop / tablet) */}
        <div className="hidden items-center gap-1 md:flex">
          {BULLET_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(c.hex)}
              title={`彈幕字色：${c.label}`}
              className={`h-5 w-5 rounded-full border transition ${
                color === c.hex
                  ? "scale-110 border-white ring-2 ring-indigo-400"
                  : "border-white/25 opacity-75 hover:opacity-100"
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>

        {/* Text input */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 focus-within:border-indigo-400 focus-within:bg-white/15">
          <MessageCircle className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={120}
            disabled={disabled}
            placeholder={
              disabled
                ? "課程已結束，彈幕已關閉"
                : "發送彈幕或向講師提問（按 Enter 送出）..."
            }
            className="w-full min-w-0 bg-transparent text-base text-white placeholder-slate-400 outline-none sm:text-sm"
          />
        </div>

        {/* Send button */}
        <button
          type="submit"
          disabled={disabled || sending || !text.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow transition hover:bg-indigo-500 disabled:opacity-40 sm:px-4"
        >
          <Send className="h-3.5 w-3.5" />
          <span>發送</span>
        </button>
      </form>
    </div>
  );
}
