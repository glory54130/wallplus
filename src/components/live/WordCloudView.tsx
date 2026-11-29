"use client";

import React, { useMemo } from "react";
import { Cloud } from "lucide-react";

interface WordCloudViewProps {
  words: Array<{ text: string; count: number }>;
  dark?: boolean;
  emptyText?: string;
}

const LIGHT_PALETTE = [
  "#4f46e5",
  "#0284c7",
  "#059669",
  "#d97706",
  "#e11d48",
  "#7c3aed",
  "#0891b2",
  "#ea580c",
];

const DARK_PALETTE = [
  "#818cf8",
  "#38bdf8",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#c084fc",
  "#22d3ee",
  "#fb923c",
];

export function WordCloudView({
  words,
  dark = false,
  emptyText = "尚未收到足夠文字內容，文字雲將隨學員輸入即時長出...",
}: WordCloudViewProps) {
  // Interleave high-frequency words toward the visual center for a natural cloud silhouette
  const arranged = useMemo(() => {
    if (words.length === 0) return [];
    const maxCount = Math.max(...words.map((w) => w.count), 1);
    const minCount = Math.min(...words.map((w) => w.count), 1);
    const palette = dark ? DARK_PALETTE : LIGHT_PALETTE;

    const styled = words.map((w, idx) => {
      const ratio =
        maxCount === minCount ? 0.65 : (w.count - minCount) / (maxCount - minCount);
      const fontSize = Math.round(14 + ratio * 30); // 14px .. 44px
      const color = palette[idx % palette.length];
      return {
        ...w,
        fontSize,
        color,
        weight: ratio > 0.55 ? 800 : ratio > 0.25 ? 700 : 600,
      };
    });

    // Place largest words near the middle of the array
    const centered: typeof styled = [];
    styled.forEach((item, i) => {
      if (i % 2 === 0) centered.push(item);
      else centered.unshift(item);
    });
    return centered;
  }, [words, dark]);

  if (arranged.length === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-2xl border border-dashed py-12 text-center ${
          dark
            ? "border-white/15 bg-white/5 text-slate-400"
            : "border-slate-200 bg-slate-50 text-slate-400"
        }`}
      >
        <Cloud className="h-9 w-9 opacity-60" />
        <p className="mt-2 max-w-xs text-xs">{emptyText}</p>
      </div>
    );
  }

  return (
    <div
      className={`flex min-h-[220px] flex-wrap items-center justify-center gap-x-4 gap-y-2.5 rounded-2xl border p-6 ${
        dark
          ? "border-white/10 bg-slate-900/70"
          : "border-slate-200 bg-gradient-to-br from-slate-50 via-white to-indigo-50/40"
      }`}
    >
      {arranged.map((w) => (
        <span
          key={w.text}
          title={`「${w.text}」出現 ${w.count} 次`}
          className="inline-flex cursor-default items-baseline gap-1 transition-transform duration-200 hover:scale-110"
          style={{
            fontSize: `${w.fontSize}px`,
            color: w.color,
            fontWeight: w.weight,
            lineHeight: 1.15,
          }}
        >
          <span>{w.text}</span>
          {w.count > 1 && (
            <sup className="text-[10px] font-bold opacity-65">{w.count}</sup>
          )}
        </span>
      ))}
    </div>
  );
}
