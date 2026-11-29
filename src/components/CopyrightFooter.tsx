import React from "react";

interface CopyrightFooterProps {
  /** Visual variant to blend smoothly on dark, light, or full-bleed wall canvases */
  variant?: "dark" | "light" | "wall";
  compact?: boolean;
}

export function CopyrightFooter({
  variant = "dark",
  compact = false,
}: CopyrightFooterProps) {
  const toneClass =
    variant === "light"
      ? "border-slate-200/80 text-slate-500"
      : variant === "wall"
        ? "border-white/10 bg-black/20 text-white/75 backdrop-blur-sm"
        : "border-white/10 text-slate-400";

  return (
    <footer
      className={`w-full border-t text-center ${
        compact ? "px-3 py-1.5 text-[11px]" : "mt-auto px-4 py-5 text-xs"
      } ${toneClass}`}
    >
      <p>
        © 2026 莊惠如 · <span className="font-semibold">Wallplus</span> 互動教學協作牆 ·
        PolyForm Noncommercial 1.0.0（非商業免費授權）
      </p>
    </footer>
  );
}
