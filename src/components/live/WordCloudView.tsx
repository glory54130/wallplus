"use client";

import React, { useMemo, useState } from "react";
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

interface PlacedWord {
  text: string;
  count: number;
  fontSize: number;
  weight: number;
  color: string;
  x: number; // center x
  y: number; // center y
  w: number;
  h: number;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Deterministic glyph width estimate supporting both CJK full-width and Latin/digits */
function estimateTextWidth(text: string, fontSize: number, count: number): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef) ||
      (code >= 0x3000 && code <= 0x303f)
    ) {
      width += fontSize * 1.04;
    } else if (ch === "W" || ch === "M" || ch === "m" || ch === "w") {
      width += fontSize * 0.84;
    } else if (ch >= "A" && ch <= "Z") {
      width += fontSize * 0.72;
    } else if ("ilI1tfjr.,:;!|' ".includes(ch)) {
      width += fontSize * 0.36;
    } else {
      width += fontSize * 0.58;
    }
  }
  const badgeWidth = count > 1 ? String(count).length * 7 + 10 : 0;
  return Math.ceil(width * 1.05 + badgeWidth);
}

function boxesOverlap(a: Box, b: Box): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function WordCloudView({
  words,
  dark = false,
  emptyText = "尚未收到足夠文字內容，文字雲將隨學員輸入即時長出...",
}: WordCloudViewProps) {
  const [hoveredText, setHoveredText] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (words.length === 0) {
      return { placed: [] as PlacedWord[], viewBox: "-260 -130 520 260" };
    }

    // Sort strictly by frequency descending so the largest words always anchor the center
    const sorted = [...words].sort(
      (a, b) => b.count - a.count || a.text.length - b.text.length || a.text.localeCompare(b.text)
    );

    const maxCount = Math.max(...sorted.map((w) => w.count), 1);
    const minCount = Math.min(...sorted.map((w) => w.count), 1);
    const palette = dark ? DARK_PALETTE : LIGHT_PALETTE;
    const minFont = sorted.length <= 6 ? 20 : 15;
    const maxFont = 56;

    // Elliptical spiral aspect ratio (wider horizontally like a natural cloud)
    const rx = 1.7;
    const ry = 1.0;
    const padX = 11;
    const padY = 6;

    const placed: PlacedWord[] = [];
    const boxes: Box[] = [];

    sorted.forEach((word, idx) => {
      const linear =
        maxCount === minCount ? (idx === 0 ? 1 : 0.55) : (word.count - minCount) / (maxCount - minCount);
      const curved = Math.pow(linear, 0.85);
      const fontSize = Math.round(minFont + curved * (maxFont - minFont));
      const weight = linear > 0.55 ? 800 : linear > 0.25 ? 700 : 600;
      const color = palette[idx % palette.length];

      const w = estimateTextWidth(word.text, fontSize, word.count);
      const h = Math.ceil(fontSize * 1.18);

      let cx = 0;
      let cy = 0;
      let chosenBox: Box = {
        left: -w / 2 - padX,
        right: w / 2 + padX,
        top: -h / 2 - padY,
        bottom: h / 2 + padY,
      };

      if (idx > 0) {
        // Golden-angle start offset spreads words evenly around the center in an ellipse
        const startAngle = (idx * 2.399963229728653) % (Math.PI * 2);
        let found = false;

        for (let step = 1; step <= 1800; step++) {
          const theta = step * 0.17;
          const radius = 2.4 * theta;
          const candX = Math.cos(startAngle + theta) * radius * rx;
          const candY = Math.sin(startAngle + theta) * radius * ry;

          const candBox: Box = {
            left: candX - w / 2 - padX,
            right: candX + w / 2 + padX,
            top: candY - h / 2 - padY,
            bottom: candY + h / 2 + padY,
          };

          let collides = false;
          for (let j = 0; j < boxes.length; j++) {
            if (boxesOverlap(candBox, boxes[j])) {
              collides = true;
              break;
            }
          }

          if (!collides) {
            cx = candX;
            cy = candY;
            chosenBox = candBox;
            found = true;
            break;
          }
        }

        if (!found) {
          cx = 0;
          cy = boxes.reduce((m, b) => Math.max(m, b.bottom), 0) + h / 2 + padY;
          chosenBox = {
            left: cx - w / 2 - padX,
            right: cx + w / 2 + padX,
            top: cy - h / 2 - padY,
            bottom: cy + h / 2 + padY,
          };
        }
      }

      boxes.push(chosenBox);
      placed.push({
        text: word.text,
        count: word.count,
        fontSize,
        weight,
        color,
        x: cx,
        y: cy,
        w,
        h,
      });
    });

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const b of boxes) {
      if (b.left < minX) minX = b.left;
      if (b.right > maxX) maxX = b.right;
      if (b.top < minY) minY = b.top;
      if (b.bottom > maxY) maxY = b.bottom;
    }

    const marginX = 24;
    const marginY = 20;
    const rawW = maxX - minX + marginX * 2;
    const rawH = maxY - minY + marginY * 2;
    const finalW = Math.max(520, rawW);
    const finalH = Math.max(260, rawH);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const vbX = Math.round(centerX - finalW / 2);
    const vbY = Math.round(centerY - finalH / 2);

    return {
      placed,
      viewBox: `${vbX} ${vbY} ${Math.round(finalW)} ${Math.round(finalH)}`,
    };
  }, [words, dark]);

  if (layout.placed.length === 0) {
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
      className={`relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-2xl border p-3 sm:p-5 ${
        dark
          ? "border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.16),rgba(15,23,42,0.78)_72%)]"
          : "border-slate-200 bg-[radial-gradient(ellipse_at_center,rgba(238,242,255,0.75),rgba(255,255,255,0.96)_68%)]"
      }`}
    >
      <svg
        viewBox={layout.viewBox}
        role="img"
        aria-label="課堂即時文字雲"
        className="h-auto max-h-[380px] w-full select-none"
        preserveAspectRatio="xMidYMid meet"
      >
        {layout.placed.map((w) => {
          const isHovered = hoveredText === w.text;
          const isDimmed = hoveredText !== null && !isHovered;
          return (
            <g
              key={w.text}
              transform={`translate(${w.x.toFixed(1)}, ${w.y.toFixed(1)})`}
              onMouseEnter={() => setHoveredText(w.text)}
              onMouseLeave={() => setHoveredText(null)}
              className="cursor-default"
              style={{
                opacity: isDimmed ? 0.35 : 1,
                transition: "opacity 180ms ease",
              }}
            >
              <title>{`「${w.text}」出現 ${w.count} 次`}</title>
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fill={w.color}
                fontSize={w.fontSize}
                fontWeight={w.weight}
                style={{
                  fontFamily: "inherit",
                  transform: isHovered ? "scale(1.1)" : "scale(1)",
                  transition: "transform 180ms ease",
                }}
              >
                {w.text}
                {w.count > 1 && (
                  <tspan
                    dx={4}
                    dy={-w.fontSize * 0.28}
                    fontSize={Math.max(10, Math.round(w.fontSize * 0.28))}
                    fontWeight={700}
                    fillOpacity={0.68}
                  >
                    {w.count}
                  </tspan>
                )}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
