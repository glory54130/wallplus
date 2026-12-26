"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Eraser,
  Loader2,
  Palette,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";

interface DrawingCanvasProps {
  busy?: boolean;
  errorMsg?: string;
  /** Optional background screenshot URL (for live handwriting / image annotation!) */
  backgroundImageUrl?: string;
  /** Custom primary save button label */
  saveLabel?: string;
  onSaved: (blob: Blob, fileName: string) => void;
  onCancel: () => void;
}

interface Point {
  x: number;
  y: number;
}

type CanvasOp =
  | {
      kind: "stroke";
      points: Point[];
      color: string;
      adaptiveInk: boolean;
      width: number;
      isEraser: boolean;
    }
  | { kind: "clear" };

// Padlet-inspired 10 vibrant palette swatches (index 0 adapts Black <-> White with canvas background)
const COLOR_SWATCHES: { id: string; hex: string; label: string; adaptiveInk?: boolean }[] = [
  { id: "ink", hex: "#000000", label: "黑 / 白", adaptiveInk: true },
  { id: "red", hex: "#f42c41", label: "紅色" },
  { id: "blue", hex: "#0c7bf4", label: "藍色" },
  { id: "yellow", hex: "#fcd32d", label: "黃色" },
  { id: "green", hex: "#47c719", label: "綠色" },
  { id: "pink", hex: "#f06bf7", label: "粉紫" },
  { id: "purple", hex: "#8457ec", label: "紫色" },
  { id: "cyan", hex: "#57d6f7", label: "天藍" },
  { id: "orange", hex: "#ff9500", label: "橘色" },
  { id: "brown", hex: "#944c0c", label: "棕色" },
];

const BRUSH_SIZES = [
  { value: 3, dot: 5, label: "細" },
  { value: 7, dot: 9, label: "中" },
  { value: 14, dot: 13, label: "粗" },
  { value: 24, dot: 17, label: "麥克筆" },
];

function drawStrokePath(
  ctx: CanvasRenderingContext2D,
  stroke: Extract<CanvasOp, { kind: "stroke" }>,
  canvasBg: "white" | "black"
) {
  const { points, width, isEraser, adaptiveInk } = stroke;
  if (points.length === 0) return;

  const resolvedColor = adaptiveInk
    ? canvasBg === "black"
      ? "#ffffff"
      : "#000000"
    : stroke.color;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
  ctx.strokeStyle = isEraser ? "rgba(0,0,0,1)" : resolvedColor;
  ctx.fillStyle = isEraser ? "rgba(0,0,0,1)" : resolvedColor;
  const effectiveWidth = isEraser ? Math.max(width * 2.4, 18) : width;
  ctx.lineWidth = effectiveWidth;

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, effectiveWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function DrawingCanvas({
  busy = false,
  errorMsg = "",
  backgroundImageUrl,
  saveLabel = "儲存",
  onSaved,
  onCancel,
}: DrawingCanvasProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const customColorInputRef = useRef<HTMLInputElement | null>(null);

  const opsRef = useRef<CanvasOp[]>([]);
  const redoRef = useRef<CanvasOp[]>([]);
  const activeStrokeRef = useRef<Extract<CanvasOp, { kind: "stroke" }> | null>(null);
  const sizeRef = useRef<{ width: number; height: number; dpr: number }>({
    width: 360,
    height: 480,
    dpr: 1,
  });

  const [mounted, setMounted] = useState(false);
  const [vpRect, setVpRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [canvasBg, setCanvasBg] = useState<"white" | "black">("white");
  const [bgLoadedSeq, setBgLoadedSeq] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string>(
    backgroundImageUrl ? COLOR_SWATCHES[1].hex : COLOR_SWATCHES[0].hex
  );
  const [isAdaptiveInk, setIsAdaptiveInk] = useState<boolean>(!backgroundImageUrl);
  const [brushSize, setBrushSize] = useState<number>(7);
  const [isEraser, setIsEraser] = useState<boolean>(false);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const syncViewport = () => {
      const vv = window.visualViewport;
      if (vv) {
        setVpRect({
          top: Math.max(0, Math.round(vv.offsetTop)),
          left: Math.max(0, Math.round(vv.offsetLeft)),
          width: Math.round(vv.width),
          height: Math.round(vv.height),
        });
      } else {
        setVpRect({
          top: 0,
          left: 0,
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", syncViewport);
    vv?.addEventListener("scroll", syncViewport);
    window.addEventListener("resize", syncViewport);

    return () => {
      document.body.style.overflow = prevOverflow;
      vv?.removeEventListener("resize", syncViewport);
      vv?.removeEventListener("scroll", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, []);

  const activeDisplayColor = isAdaptiveInk
    ? canvasBg === "black"
      ? "#ffffff"
      : "#000000"
    : selectedColor;

  const isCustomColor =
    !isAdaptiveInk &&
    !COLOR_SWATCHES.some(
      (s) => !s.adaptiveInk && s.hex.toLowerCase() === selectedColor.toLowerCase()
    );

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(opsRef.current.length > 0);
    setCanRedo(redoRef.current.length > 0);
  }, []);

  const renderAll = useCallback((bg: "white" | "black") => {
    const mainCanvas = canvasRef.current;
    if (!mainCanvas) return;
    const mainCtx = mainCanvas.getContext("2d");
    if (!mainCtx) return;

    const { width, height, dpr } = sizeRef.current;
    if (!layerCanvasRef.current) {
      layerCanvasRef.current = document.createElement("canvas");
    }
    const layerCanvas = layerCanvasRef.current;
    const targetW = Math.max(1, Math.round(width * dpr));
    const targetH = Math.max(1, Math.round(height * dpr));

    if (mainCanvas.width !== targetW || mainCanvas.height !== targetH) {
      mainCanvas.width = targetW;
      mainCanvas.height = targetH;
    }
    if (layerCanvas.width !== targetW || layerCanvas.height !== targetH) {
      layerCanvas.width = targetW;
      layerCanvas.height = targetH;
    }

    const layerCtx = layerCanvas.getContext("2d");
    if (!layerCtx) return;

    layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layerCtx.clearRect(0, 0, width, height);

    const ops = opsRef.current;
    let startIdx = 0;
    for (let i = ops.length - 1; i >= 0; i--) {
      if (ops[i].kind === "clear") {
        startIdx = i + 1;
        break;
      }
    }
    for (let i = startIdx; i < ops.length; i++) {
      const op = ops[i];
      if (op.kind === "stroke") {
        drawStrokePath(layerCtx, op, bg);
      }
    }
    if (activeStrokeRef.current) {
      drawStrokePath(layerCtx, activeStrokeRef.current, bg);
    }

    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.fillStyle = bg === "black" ? "#000000" : "#ffffff";
    mainCtx.fillRect(0, 0, targetW, targetH);

    // Optional teacher screenshot base layer (object-contain centered, never erased by eraser!)
    const bgImg = bgImgRef.current;
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
      const scale = Math.min(targetW / bgImg.naturalWidth, targetH / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      const dx = (targetW - dw) / 2;
      const dy = (targetH - dh) / 2;
      mainCtx.drawImage(bgImg, dx, dy, dw, dh);
    }

    mainCtx.drawImage(layerCanvas, 0, 0);
  }, []);

  // Load optional background screenshot image (with CORS enabled for clean PNG export)
  useEffect(() => {
    if (!backgroundImageUrl) {
      bgImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      bgImgRef.current = img;
      setBgLoadedSeq((n) => n + 1);
    };
    img.onerror = () => {
      bgImgRef.current = null;
    };
    img.src = backgroundImageUrl;
  }, [backgroundImageUrl]);

  useEffect(() => {
    if (!mounted) return;
    const stage = stageRef.current;
    if (!stage) return;

    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      sizeRef.current = {
        width: rect.width,
        height: rect.height,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      };
      renderAll(canvasBg);
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [mounted, canvasBg, renderAll]);

  useEffect(() => {
    if (mounted) renderAll(canvasBg);
  }, [mounted, canvasBg, bgLoadedSeq, renderAll]);

  const handleUndo = useCallback(() => {
    if (opsRef.current.length === 0) return;
    const popped = opsRef.current.pop()!;
    redoRef.current.push(popped);
    syncHistoryFlags();
    renderAll(canvasBg);
  }, [canvasBg, renderAll, syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    if (redoRef.current.length === 0) return;
    const restored = redoRef.current.pop()!;
    opsRef.current.push(restored);
    syncHistoryFlags();
    renderAll(canvasBg);
  }, [canvasBg, renderAll, syncHistoryFlags]);

  const handleClear = useCallback(() => {
    const ops = opsRef.current;
    if (ops.length === 0 || ops[ops.length - 1].kind === "clear") return;
    opsRef.current.push({ kind: "clear" });
    redoRef.current = [];
    syncHistoryFlags();
    renderAll(canvasBg);
  }, [canvasBg, renderAll, syncHistoryFlags]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRedo, handleUndo, onCancel]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { width, height } = sizeRef.current;
    return {
      x: rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * width : 0,
      y: rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * height : 0,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalPoint(e);
    activeStrokeRef.current = {
      kind: "stroke",
      points: [pt],
      color: activeDisplayColor,
      adaptiveInk: isAdaptiveInk,
      width: brushSize,
      isEraser,
    };
    renderAll(canvasBg);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current;
    if (!current) return;
    e.preventDefault();
    const pt = getLocalPoint(e);
    const last = current.points[current.points.length - 1];
    const dist = Math.hypot(pt.x - last.x, pt.y - last.y);
    if (dist < 1.2) return;
    current.points.push(pt);
    renderAll(canvasBg);
  };

  const finishStroke = () => {
    const current = activeStrokeRef.current;
    if (!current) return;
    activeStrokeRef.current = null;
    opsRef.current.push(current);
    if (opsRef.current.length > 200) opsRef.current.shift();
    redoRef.current = [];
    syncHistoryFlags();
    renderAll(canvasBg);
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas || exporting || busy) return;
    setExporting(true);

    try {
      const maxDim = 1080;
      const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height, 1));
      let sourceCanvas = canvas;

      if (scale < 1) {
        const out = document.createElement("canvas");
        out.width = Math.round(canvas.width * scale);
        out.height = Math.round(canvas.height * scale);
        const ctx = out.getContext("2d");
        if (ctx) {
          ctx.drawImage(canvas, 0, 0, out.width, out.height);
          sourceCanvas = out;
        }
      }

      // Export as compact JPEG (~40-75 KB vs 500-1500 KB PNG) so 400+ students stay fast & within storage/egress budgets
      sourceCanvas.toBlob(
        (blob) => {
          setExporting(false);
          if (blob) {
            onSaved(blob, `drawing_${Date.now()}.jpg`);
          }
        },
        "image/jpeg",
        0.74
      );
    } catch {
      setExporting(false);
      alert("畫布匯出失敗（若底圖為外部網址可能受跨域安全限制），請改用截圖或本機上傳圖片。");
    }
  };

  const isDarkUi = canvasBg === "black";

  if (!mounted) return null;

  const studio = (
    <div
      style={
        vpRect
          ? {
              position: "fixed",
              top: `${vpRect.top}px`,
              left: `${vpRect.left}px`,
              width: `${vpRect.width}px`,
              height: `${vpRect.height}px`,
            }
          : undefined
      }
      className={`fixed inset-0 z-[100] flex flex-col overflow-hidden touch-none select-none transition-colors ${
        isDarkUi ? "bg-black text-white" : "bg-white text-slate-900"
      }`}
    >
      {/* Top Bar — Fits comfortably down to 320px phone width */}
      <div
        className={`flex w-full shrink-0 items-center justify-between gap-1.5 border-b px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:gap-3 sm:px-5 sm:py-3 ${
          isDarkUi
            ? "border-white/15 bg-neutral-950"
            : "border-slate-200 bg-white"
        }`}
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={busy || exporting}
          className="shrink-0 whitespace-nowrap rounded-lg bg-[#ffe4ef] px-2.5 py-1.5 text-xs font-bold text-[#e11d74] transition hover:bg-[#ffd0e3] disabled:opacity-50 sm:px-3.5 sm:text-sm"
        >
          關閉
        </button>

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-5">
          {/* Undo / Redo */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="復原 (Ctrl+Z)"
              className={`rounded-lg p-1.5 transition sm:p-2 ${
                canUndo
                  ? isDarkUi
                    ? "text-white hover:bg-white/10"
                    : "text-slate-700 hover:bg-slate-100"
                  : isDarkUi
                    ? "text-white/25"
                    : "text-slate-300"
              }`}
            >
              <Undo2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="重做 (Ctrl+Y)"
              className={`rounded-lg p-1.5 transition sm:p-2 ${
                canRedo
                  ? isDarkUi
                    ? "text-white hover:bg-white/10"
                    : "text-slate-700 hover:bg-slate-100"
                  : isDarkUi
                    ? "text-white/25"
                    : "text-slate-300"
              }`}
            >
              <Redo2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </div>

          {/* 白色 / 黑色 Canvas Background Switch */}
          <div
            className={`inline-flex shrink-0 overflow-hidden rounded-lg p-0.5 text-xs font-bold sm:text-sm ${
              isDarkUi ? "bg-white/15" : "bg-slate-200/80"
            }`}
          >
            <button
              type="button"
              onClick={() => setCanvasBg("white")}
              className={`whitespace-nowrap rounded-md px-2 py-1 transition sm:px-3 ${
                canvasBg === "white"
                  ? "bg-white text-slate-900 shadow-sm"
                  : isDarkUi
                    ? "text-white/75 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
              }`}
            >
              白色
            </button>
            <button
              type="button"
              onClick={() => setCanvasBg("black")}
              className={`whitespace-nowrap rounded-md px-2 py-1 transition sm:px-3 ${
                canvasBg === "black"
                  ? "bg-slate-900 text-white shadow-sm"
                  : isDarkUi
                    ? "text-white/75 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
              }`}
            >
              黑色
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={busy || exporting}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#ff3b7f] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#e62d6f] disabled:opacity-60 sm:px-4 sm:text-sm"
        >
          {(busy || exporting) && <Loader2 className="h-3.5 w-3.5 animate-spin sm:h-4 sm:w-4" />}
          {busy || exporting ? "儲存中" : saveLabel}
        </button>
      </div>

      {/* Main Responsive Canvas Stage */}
      <div ref={stageRef} className="relative min-h-0 w-full flex-1 overflow-hidden">
        {errorMsg && (
          <div className="absolute top-3 left-1/2 z-10 max-w-[90vw] -translate-x-1/2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700 shadow-md">
            {errorMsg}
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`block h-full w-full touch-none ${
            isEraser ? "cursor-cell" : "cursor-crosshair"
          }`}
        />
      </div>

      {/* Bottom Palette & Tools Bar — 2 compact rows on phones so ALL 10 colors + tools fit 100% */}
      <div
        className={`flex w-full shrink-0 flex-col gap-2 border-t px-2.5 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-3 ${
          isDarkUi
            ? "border-white/15 bg-neutral-950"
            : "border-slate-200 bg-white"
        }`}
      >
        {/* All 10 Padlet Color Swatches + Custom Picker — Grid on mobile so all 11 fit with zero overflow */}
        <div className="grid w-full grid-cols-11 items-center gap-1.5 py-0.5 sm:flex sm:w-auto sm:gap-2">
          {COLOR_SWATCHES.map((swatch) => {
            const swatchHex = swatch.adaptiveInk
              ? canvasBg === "black"
                ? "#ffffff"
                : "#000000"
              : swatch.hex;
            const isSelected =
              !isEraser &&
              (swatch.adaptiveInk
                ? isAdaptiveInk
                : !isAdaptiveInk &&
                  selectedColor.toLowerCase() === swatch.hex.toLowerCase());

            return (
              <button
                key={swatch.id}
                type="button"
                title={swatch.label}
                aria-label={swatch.label}
                onClick={() => {
                  setIsEraser(false);
                  if (swatch.adaptiveInk) {
                    setIsAdaptiveInk(true);
                    setSelectedColor(swatchHex);
                  } else {
                    setIsAdaptiveInk(false);
                    setSelectedColor(swatch.hex);
                  }
                }}
                className={`aspect-square w-full max-w-[34px] justify-self-center rounded-md transition sm:h-9 sm:w-9 sm:max-w-none ${
                  isSelected
                    ? `scale-105 ring-[2.5px] ring-amber-400 ring-offset-1 sm:ring-[3px] sm:ring-offset-2 ${
                        isDarkUi ? "ring-offset-neutral-950" : "ring-offset-white"
                      }`
                    : swatchHex === "#ffffff"
                      ? "border border-white/40 hover:scale-105"
                      : "border border-black/10 hover:scale-105"
                }`}
                style={{ backgroundColor: swatchHex }}
              />
            );
          })}

          {/* Custom Color Wheel */}
          <button
            type="button"
            title="自訂更多顏色"
            aria-label="自訂更多顏色"
            onClick={() => customColorInputRef.current?.click()}
            className={`relative flex aspect-square w-full max-w-[34px] items-center justify-center justify-self-center rounded-md border transition sm:h-9 sm:w-9 sm:max-w-none ${
              !isEraser && isCustomColor
                ? `scale-105 ring-[2.5px] ring-amber-400 ring-offset-1 sm:ring-[3px] sm:ring-offset-2 ${
                    isDarkUi ? "ring-offset-neutral-950" : "ring-offset-white"
                  }`
                : isDarkUi
                  ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
                  : "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
            style={!isEraser && isCustomColor ? { backgroundColor: selectedColor } : undefined}
          >
            <Palette className="h-3.5 w-3.5 drop-shadow-sm sm:h-4 sm:w-4" />
            <input
              ref={customColorInputRef}
              type="color"
              value={activeDisplayColor}
              onChange={(e) => {
                setIsEraser(false);
                setIsAdaptiveInk(false);
                setSelectedColor(e.target.value);
              }}
              className="sr-only"
            />
          </button>
        </div>

        {/* Tools Row: Brush Widths + Pen + Eraser + Clear */}
        <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
          {/* Brush Sizes */}
          <div
            className={`flex items-center gap-1 rounded-lg px-1.5 py-1 ${
              isDarkUi ? "bg-white/10" : "bg-slate-100"
            }`}
          >
            {BRUSH_SIZES.map((sz) => {
              const active = brushSize === sz.value;
              return (
                <button
                  key={sz.value}
                  type="button"
                  title={`筆刷粗細：${sz.label}`}
                  onClick={() => setBrushSize(sz.value)}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
                    active
                      ? isDarkUi
                        ? "bg-white/25 ring-1 ring-amber-400"
                        : "bg-white shadow-sm ring-1 ring-amber-400"
                      : isDarkUi
                        ? "hover:bg-white/10"
                        : "hover:bg-white/70"
                  }`}
                >
                  <span
                    className="rounded-full"
                    style={{
                      width: sz.dot,
                      height: sz.dot,
                      backgroundColor: isEraser
                        ? isDarkUi
                          ? "#e2e8f0"
                          : "#475569"
                        : activeDisplayColor,
                      border:
                        !isEraser && activeDisplayColor === "#ffffff"
                          ? "1px solid rgba(148,163,184,0.6)"
                          : undefined,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Pen Tool */}
            <button
              type="button"
              title="畫筆"
              onClick={() => setIsEraser(false)}
              className={`rounded-lg p-2 transition ${
                !isEraser
                  ? isDarkUi
                    ? "bg-white text-black shadow-sm"
                    : "bg-slate-900 text-white shadow-sm"
                  : isDarkUi
                    ? "text-white/60 hover:bg-white/10 hover:text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Pencil className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            {/* Eraser Tool */}
            <button
              type="button"
              title="橡皮擦"
              onClick={() => setIsEraser(true)}
              className={`rounded-lg p-2 transition ${
                isEraser
                  ? isDarkUi
                    ? "bg-white text-black shadow-sm"
                    : "bg-slate-900 text-white shadow-sm"
                  : isDarkUi
                    ? "text-white/60 hover:bg-white/10 hover:text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Eraser className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>

            {/* Clear Canvas */}
            <button
              type="button"
              title="清空畫布（可按復原救回）"
              onClick={handleClear}
              disabled={!canUndo}
              className={`rounded-lg p-2 transition ${
                canUndo
                  ? isDarkUi
                    ? "text-white/70 hover:bg-rose-500/20 hover:text-rose-300"
                    : "text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  : isDarkUi
                    ? "text-white/25"
                    : "text-slate-300"
              }`}
            >
              <Trash2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(studio, document.body);
}
