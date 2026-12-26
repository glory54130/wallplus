"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  GripVertical,
  ImagePlus,
  Move,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import type { DragDropConfig, DragDropItem, DragDropZone } from "@/types/wallplus";
import { generateId } from "@/lib/utils";

export const DRAG_TILE_COLORS: Array<{
  id: string;
  bg: string;
  border: string;
  text: string;
  swatch: string;
}> = [
  { id: "amber", bg: "bg-amber-50", border: "border-amber-400", text: "text-amber-900", swatch: "#f59e0b" },
  { id: "rose", bg: "bg-rose-50", border: "border-rose-400", text: "text-rose-900", swatch: "#f43f5e" },
  { id: "sky", bg: "bg-sky-50", border: "border-sky-400", text: "text-sky-900", swatch: "#0ea5e9" },
  { id: "emerald", bg: "bg-emerald-50", border: "border-emerald-400", text: "text-emerald-900", swatch: "#10b981" },
  { id: "violet", bg: "bg-violet-50", border: "border-violet-400", text: "text-violet-900", swatch: "#8b5cf6" },
  { id: "indigo", bg: "bg-indigo-50", border: "border-indigo-400", text: "text-indigo-900", swatch: "#6366f1" },
];

export function getTileColorStyle(colorId?: string) {
  return DRAG_TILE_COLORS.find((c) => c.id === colorId) || DRAG_TILE_COLORS[0];
}

export function DragItemMiniThumb({
  item,
  size = "sm",
}: {
  item: DragDropItem;
  size?: "xs" | "sm" | "md";
}) {
  const style = getTileColorStyle(item.color);
  if (item.imageUrl) {
    const imgDim =
      size === "xs"
        ? "h-5 w-5"
        : size === "md"
          ? "h-10 w-12"
          : "h-6 w-6";
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white ${imgDim}`}
      >
        <img
          src={item.imageUrl}
          alt={item.label}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }
  const textDim =
    size === "xs"
      ? "h-5 min-w-[22px] max-w-[54px] px-1 text-[9px]"
      : size === "md"
        ? "h-10 w-12 px-1 text-[11px]"
        : "h-6 min-w-[26px] max-w-[60px] px-1.5 text-[10px]";
  const shortText = (item.label || "?").trim().slice(0, 6);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center truncate rounded-md border-2 font-black leading-none ${textDim} ${style.bg} ${style.border} ${style.text}`}
    >
      {shortText}
    </span>
  );
}

const AUTO_LABEL_RE = /^(物件|項目|圖片|選項)\s*\d*$/;

function renumberAutoLabels(items: DragDropItem[]): DragDropItem[] {
  return items.map((it, idx) => {
    const trimmed = (it.label || "").trim();
    if (!trimmed || AUTO_LABEL_RE.test(trimmed)) {
      return { ...it, label: `物件 ${idx + 1}` };
    }
    return it;
  });
}

export function createDefaultDragDropConfig(): DragDropConfig {
  return {
    items: [
      { id: generateId("ddi"), label: "物件 1", color: "amber" },
      { id: generateId("ddi"), label: "物件 2", color: "rose" },
    ],
    zones: [],
    reusableItems: false,
    mode: "category",
  };
}

interface DragDropQuestionEditorProps {
  backgroundUrl: string;
  value: DragDropConfig;
  onChange: (next: DragDropConfig) => void;
}

type InteractionState =
  | {
      mode: "draw";
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    }
  | {
      mode: "move";
      zoneId: string;
      offsetX: number;
      offsetY: number;
    }
  | {
      mode: "resize";
      zoneId: string;
      startX: number;
      startY: number;
      origW: number;
      origH: number;
    };

export function DragDropQuestionEditor({
  backgroundUrl,
  value,
  onChange,
}: DragDropQuestionEditorProps) {
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [draggingItemIdx, setDraggingItemIdx] = useState<number | null>(null);
  const [dragOverItemIdx, setDragOverItemIdx] = useState<number | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const itemFileRef = useRef<HTMLInputElement | null>(null);
  const uploadingItemIdRef = useRef<string | null>(null);

  const itemById = new Map(value.items.map((it) => [it.id, it]));

  const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

  const getRelPoint = (e: React.PointerEvent) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / Math.max(rect.width, 1)),
      y: clamp01((e.clientY - rect.top) / Math.max(rect.height, 1)),
    };
  };

  const updateItems = (items: DragDropItem[]) => {
    const validIds = new Set(items.map((it) => it.id));
    const zones = value.zones.map((z) => ({
      ...z,
      correctItemId:
        z.correctItemId && validIds.has(z.correctItemId)
          ? z.correctItemId
          : undefined,
      correctItemIds: z.correctItemIds
        ? z.correctItemIds.filter((id) => validIds.has(id))
        : undefined,
    }));
    onChange({ ...value, items, zones });
  };

  const isCategoryMode = value.mode === "category";

  const handleModeSwitch = (nextMode: "category" | "single") => {
    if (value.mode === nextMode) return;
    // When switching to category mode, migrate single correctItemId into correctItemIds
    const migratedZones = value.zones.map((z) => {
      if (nextMode === "category") {
        const ids =
          z.correctItemIds && z.correctItemIds.length > 0
            ? z.correctItemIds
            : z.correctItemId
              ? [z.correctItemId]
              : [];
        return { ...z, correctItemIds: ids, correctItemId: undefined };
      } else {
        const firstId =
          z.correctItemId ||
          (z.correctItemIds && z.correctItemIds.length > 0
            ? z.correctItemIds[0]
            : undefined);
        return { ...z, correctItemId: firstId, correctItemIds: undefined };
      }
    });
    onChange({
      ...value,
      mode: nextMode,
      reusableItems: nextMode === "single",
      zones: migratedZones,
    });
  };

  const toggleZoneCategoryCorrect = (zoneId: string, itemId: string) => {
    const nextZones = value.zones.map((z) => {
      const current = new Set(z.correctItemIds || []);
      if (z.id === zoneId) {
        if (current.has(itemId)) {
          current.delete(itemId);
        } else {
          current.add(itemId);
        }
        return { ...z, correctItemIds: [...current], correctItemId: undefined };
      }
      // If items are NOT reusable, adding itemId to zoneId automatically removes it from other zones
      if (!value.reusableItems && current.has(itemId)) {
        const targetZone = value.zones.find((tz) => tz.id === zoneId);
        const targetAlreadyHas = (targetZone?.correctItemIds || []).includes(itemId);
        if (!targetAlreadyHas) {
          current.delete(itemId);
          return { ...z, correctItemIds: [...current] };
        }
      }
      return z;
    });
    updateZones(nextZones);
  };

  const updateZones = (zones: DragDropZone[]) => {
    onChange({ ...value, zones });
  };

  const handleAddItem = () => {
    if (value.items.length >= 20) return;
    const color = DRAG_TILE_COLORS[value.items.length % DRAG_TILE_COLORS.length].id;
    updateItems(
      renumberAutoLabels([
        ...value.items,
        {
          id: generateId("ddi"),
          label: `物件 ${value.items.length + 1}`,
          color,
        },
      ])
    );
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= value.items.length) return;
    const next = [...value.items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateItems(renumberAutoLabels(next));
  };

  const handleItemImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const targetId = uploadingItemIdRef.current;
    uploadingItemIdRef.current = null;
    if (!file || !targetId) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateItems(
          value.items.map((it) =>
            it.id === targetId ? { ...it, imageUrl: reader.result as string } : it
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (!backgroundUrl || value.zones.length >= 30) return;
    const pt = getRelPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedZoneId(null);
    setInteraction({
      mode: "draw",
      startX: pt.x,
      startY: pt.y,
      curX: pt.x,
      curY: pt.y,
    });
  };

  const handleZoneMoveStart = (e: React.PointerEvent, zone: DragDropZone) => {
    e.stopPropagation();
    const pt = getRelPoint(e);
    canvasRef.current?.setPointerCapture(e.pointerId);
    setSelectedZoneId(zone.id);
    setInteraction({
      mode: "move",
      zoneId: zone.id,
      offsetX: pt.x - zone.x,
      offsetY: pt.y - zone.y,
    });
  };

  const handleZoneResizeStart = (e: React.PointerEvent, zone: DragDropZone) => {
    e.stopPropagation();
    const pt = getRelPoint(e);
    canvasRef.current?.setPointerCapture(e.pointerId);
    setSelectedZoneId(zone.id);
    setInteraction({
      mode: "resize",
      zoneId: zone.id,
      startX: pt.x,
      startY: pt.y,
      origW: zone.w,
      origH: zone.h,
    });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!interaction) return;
    const pt = getRelPoint(e);

    if (interaction.mode === "draw") {
      setInteraction({ ...interaction, curX: pt.x, curY: pt.y });
      return;
    }

    if (interaction.mode === "move") {
      const nextZones = value.zones.map((z) => {
        if (z.id !== interaction.zoneId) return z;
        const nx = Math.max(0, Math.min(1 - z.w, pt.x - interaction.offsetX));
        const ny = Math.max(0, Math.min(1 - z.h, pt.y - interaction.offsetY));
        return { ...z, x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 };
      });
      updateZones(nextZones);
      return;
    }

    if (interaction.mode === "resize") {
      const dx = pt.x - interaction.startX;
      const dy = pt.y - interaction.startY;
      const nextZones = value.zones.map((z) => {
        if (z.id !== interaction.zoneId) return z;
        const nw = Math.max(0.06, Math.min(1 - z.x, interaction.origW + dx));
        const nh = Math.max(0.06, Math.min(1 - z.y, interaction.origH + dy));
        return { ...z, w: Math.round(nw * 1000) / 1000, h: Math.round(nh * 1000) / 1000 };
      });
      updateZones(nextZones);
    }
  };

  const handleCanvasPointerUp = () => {
    if (!interaction) return;
    if (interaction.mode === "draw") {
      const rawW = Math.abs(interaction.curX - interaction.startX);
      const rawH = Math.abs(interaction.curY - interaction.startY);
      // If user clicked (tiny drag), place a nice default-sized box centered on click
      const w = rawW < 0.03 ? 0.16 : Math.min(0.95, rawW);
      const h = rawH < 0.03 ? 0.12 : Math.min(0.95, rawH);
      const x =
        rawW < 0.03
          ? Math.max(0, Math.min(1 - w, interaction.startX - w / 2))
          : Math.min(interaction.startX, interaction.curX);
      const y =
        rawH < 0.03
          ? Math.max(0, Math.min(1 - h, interaction.startY - h / 2))
          : Math.min(interaction.startY, interaction.curY);

      const newZone: DragDropZone = {
        id: generateId("ddz"),
        label: isCategoryMode
          ? `${String.fromCharCode(65 + (value.zones.length % 26))} 區`
          : String(value.zones.length + 1),
        x: Math.round(x * 1000) / 1000,
        y: Math.round(y * 1000) / 1000,
        w: Math.round(w * 1000) / 1000,
        h: Math.round(h * 1000) / 1000,
      };
      updateZones([...value.zones, newZone]);
      setSelectedZoneId(newZone.id);
    }
    setInteraction(null);
  };

  const previewDrawBox =
    interaction?.mode === "draw"
      ? {
          x: Math.min(interaction.startX, interaction.curX),
          y: Math.min(interaction.startY, interaction.curY),
          w: Math.abs(interaction.curX - interaction.startX),
          h: Math.abs(interaction.curY - interaction.startY),
        }
      : null;

  return (
    <div className="space-y-4 pt-1">
      <input
        ref={itemFileRef}
        type="file"
        accept="image/*"
        onChange={handleItemImageSelect}
        className="hidden"
      />

      {/* Mode Switcher: Category Classification vs 1-to-1 Blanks */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => handleModeSwitch("category")}
          className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
            isCategoryMode
              ? "border-fuchsia-500 bg-fuchsia-50 shadow-xs"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <p className="text-xs font-extrabold text-slate-900">
            📦 區塊分類模式（不限順序，推薦！）
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            每個區塊可放多個物件（例：A 區 5 個、B 區 7 個），只要該區物件全部正確即算全對！
          </p>
        </button>
        <button
          type="button"
          onClick={() => handleModeSwitch("single")}
          className={`rounded-xl border-2 px-3 py-2.5 text-left transition ${
            !isCategoryMode
              ? "border-fuchsia-500 bg-fuchsia-50 shadow-xs"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <p className="text-xs font-extrabold text-slate-900">
            🎯 單格對應模式（一格放 1 個物件）
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            每個題號格位放 1 個物件（例：1～8 題分別拖入 _i_e 或 _o_e）
          </p>
        </button>
      </div>

      {/* Part A: Draggable Objects */}
      <div className="space-y-2.5 rounded-xl border border-fuchsia-200 bg-fuchsia-50/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-fuchsia-950">
            🧩 A. 可拖曳物件（文字卡片或圖片貼紙，最多 20 個；可拖曳或點 ↑↓ 調整順序）
          </span>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-fuchsia-800">
            <input
              type="checkbox"
              checked={value.reusableItems}
              onChange={(e) =>
                onChange({ ...value, reusableItems: e.target.checked })
              }
              className="h-4 w-4 accent-fuchsia-600"
            />
            <Repeat className="h-3.5 w-3.5" />
            物件可重複拖曳到多個格位（如 _i_e / _o_e）
          </label>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {value.items.map((item, idx) => {
            const style = getTileColorStyle(item.color);
            return (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDraggingItemIdx(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverItemIdx !== idx) setDragOverItemIdx(idx);
                }}
                onDragLeave={() => {
                  if (dragOverItemIdx === idx) setDragOverItemIdx(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggingItemIdx !== null) {
                    moveItem(draggingItemIdx, idx);
                  }
                  setDraggingItemIdx(null);
                  setDragOverItemIdx(null);
                }}
                onDragEnd={() => {
                  setDraggingItemIdx(null);
                  setDragOverItemIdx(null);
                }}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-2 py-2 transition ${style.bg} ${style.border} ${
                  dragOverItemIdx === idx && draggingItemIdx !== idx
                    ? "ring-2 ring-fuchsia-500 ring-offset-1"
                    : draggingItemIdx === idx
                      ? "opacity-55"
                      : ""
                }`}
              >
                <div className="flex shrink-0 flex-col items-center gap-0.5 text-slate-400">
                  <GripVertical className="h-3.5 w-3.5 cursor-grab" />
                  <span className="text-[9px] font-black text-slate-500">
                    {idx + 1}
                  </span>
                </div>

                {item.imageUrl ? (
                  <div className="relative h-10 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <img
                      src={item.imageUrl}
                      alt={item.label}
                      className="h-full w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateItems(
                          value.items.map((it) =>
                            it.id === item.id ? { ...it, imageUrl: undefined } : it
                          )
                        )
                      }
                      className="absolute -top-1 -right-1 rounded-full bg-rose-600 p-0.5 text-white shadow"
                      title="移除圖片"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-white/90 bg-white/85 px-1 text-center shadow-2xs"
                    title="文字卡片預覽（可點右側圖示改為圖片）"
                  >
                    <span className={`line-clamp-2 text-[11px] font-black leading-tight ${style.text}`}>
                      {(item.label || `物件 ${idx + 1}`).trim()}
                    </span>
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => {
                      const label = e.target.value;
                      updateItems(
                        value.items.map((it) =>
                          it.id === item.id ? { ...it, label } : it
                        )
                      );
                    }}
                    placeholder={`物件 ${idx + 1}（如 _i_e）`}
                    maxLength={80}
                    className={`w-full bg-transparent text-xs font-extrabold outline-none ${style.text}`}
                  />
                  <div className="flex items-center gap-1">
                    {DRAG_TILE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          updateItems(
                            value.items.map((it) =>
                              it.id === item.id ? { ...it, color: c.id } : it
                            )
                          )
                        }
                        className={`h-3.5 w-3.5 rounded-full border transition ${
                          item.color === c.id
                            ? "scale-110 border-slate-900 ring-1 ring-slate-900"
                            : "border-white/80 opacity-70 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c.swatch }}
                        title="切換卡片顏色"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                    className="rounded border border-slate-200/80 bg-white/90 p-0.5 text-slate-500 hover:bg-fuchsia-50 hover:text-fuchsia-700 disabled:opacity-25"
                    title="往前移"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === value.items.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                    className="rounded border border-slate-200/80 bg-white/90 p-0.5 text-slate-500 hover:bg-fuchsia-50 hover:text-fuchsia-700 disabled:opacity-25"
                    title="往後移"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    uploadingItemIdRef.current = item.id;
                    itemFileRef.current?.click();
                  }}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-fuchsia-50 hover:text-fuchsia-700"
                  title="上傳物件圖片（選填，不傳則顯示文字卡片）"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                </button>

                {value.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateItems(
                        renumberAutoLabels(
                          value.items.filter((it) => it.id !== item.id)
                        )
                      )
                    }
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="刪除物件"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {value.items.length < 20 && (
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-fuchsia-300 bg-white px-3 py-1.5 text-xs font-bold text-fuchsia-700 hover:bg-fuchsia-50"
            >
              <Plus className="h-3.5 w-3.5" />
              新增可拖曳物件
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              updateItems(
                value.items.map((it, idx) => ({
                  ...it,
                  label: `物件 ${idx + 1}`,
                }))
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
            title="將全部名稱統一重編為「物件 1」～「物件 N」（不影響圖片與已設正解）"
          >
            🔢 統一重新編號（物件 1～{value.items.length}）
          </button>
        </div>
      </div>

      {/* Part B: Visual Drop Zone Canvas on Background Image */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-slate-800">
              🎯 B. 在底圖上框選放置區（已設 {value.zones.length} 格）
            </p>
            <p className="text-[11px] text-slate-500">
              在下方底圖<strong>點一下或拖曳畫框</strong>即可新增格位；拖曳框內可移動位置、拖曳右下角可調整大小。
            </p>
          </div>
          {value.zones.length > 0 && (
            <button
              type="button"
              onClick={() => {
                updateZones([]);
                setSelectedZoneId(null);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
            >
              清除全部格位
            </button>
          )}
        </div>

        {!backgroundUrl ? (
          <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 py-8 text-center text-xs font-bold text-amber-800">
            ⬆️ 請先在上方「1. 題目截圖」上傳、貼上或擷取底圖，即可直接在圖上畫出題號放置區！
          </div>
        ) : (
          <div className="flex justify-center">
            <div
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className="relative inline-block max-w-full cursor-crosshair overflow-hidden rounded-xl border-2 border-slate-300 bg-slate-900 select-none touch-none"
            >
              <img
                src={backgroundUrl}
                alt="拖曳題底圖"
                draggable={false}
                className="block max-h-[340px] w-auto object-contain"
              />

              {value.zones.map((z) => {
                const isSelected = selectedZoneId === z.id;
                const corIds = isCategoryMode
                  ? z.correctItemIds || []
                  : z.correctItemId
                    ? [z.correctItemId]
                    : [];
                const corSummary =
                  corIds.length > 0
                    ? isCategoryMode
                      ? `✓ ${corIds.length} 個正解`
                      : `✓ ${itemById.get(corIds[0])?.label || ""}`
                    : "";
                return (
                  <div
                    key={z.id}
                    onPointerDown={(e) => handleZoneMoveStart(e, z)}
                    className={`absolute flex flex-col items-center justify-center rounded-lg border-2 transition-colors ${
                      isSelected
                        ? "z-20 border-fuchsia-500 bg-fuchsia-500/25 shadow-md"
                        : corIds.length > 0
                          ? "z-10 border-emerald-500 bg-emerald-500/20 hover:bg-emerald-500/30"
                          : "z-10 border-indigo-500 border-dashed bg-indigo-500/15 hover:bg-indigo-500/25"
                    } cursor-move`}
                    style={{
                      left: `${z.x * 100}%`,
                      top: `${z.y * 100}%`,
                      width: `${z.w * 100}%`,
                      height: `${z.h * 100}%`,
                    }}
                  >
                    <span className="pointer-events-none inline-flex items-center gap-0.5 rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-black text-white shadow">
                      <Move className="h-2.5 w-2.5 opacity-70" />
                      {z.label}
                    </span>
                    {corSummary && (
                      <span className="pointer-events-none mt-0.5 max-w-[92%] truncate rounded bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                        {corSummary}
                      </span>
                    )}

                    {/* Bottom-right resize handle */}
                    <div
                      onPointerDown={(e) => handleZoneResizeStart(e, z)}
                      className="absolute -right-1 -bottom-1 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-fuchsia-600 shadow"
                      title="拖曳調整大小"
                    />
                  </div>
                );
              })}

              {previewDrawBox && previewDrawBox.w > 0.01 && previewDrawBox.h > 0.01 && (
                <div
                  className="pointer-events-none absolute z-30 rounded-lg border-2 border-dashed border-fuchsia-400 bg-fuchsia-400/25"
                  style={{
                    left: `${previewDrawBox.x * 100}%`,
                    top: `${previewDrawBox.y * 100}%`,
                    width: `${previewDrawBox.w * 100}%`,
                    height: `${previewDrawBox.h * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        )}

        {/* Zone List & Correct Answer Assignment */}
        {value.zones.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] font-bold text-slate-600">
              {isCategoryMode
                ? "各分類區塊正解設定（點選屬於該區的物件，不限擺放順序；全部分類正確即自動加分至 40 分）："
                : "各格位標籤與正解設定（有設正解就會自動批改＋答對加分至 40 分；題庫投影防雷時會自動隱藏）："}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {value.zones.map((z) => {
                const selectedIds = new Set(z.correctItemIds || []);
                const singleItem = z.correctItemId ? itemById.get(z.correctItemId) : null;
                return (
                  <div
                    key={z.id}
                    onClick={() => setSelectedZoneId(z.id)}
                    className={`rounded-xl border px-3 py-2 text-xs transition ${
                      selectedZoneId === z.id
                        ? "border-fuchsia-400 bg-fuchsia-50"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-[11px] font-bold text-slate-400">
                        {isCategoryMode ? "區塊" : "格位"}
                      </span>
                      <input
                        type="text"
                        value={z.label}
                        onChange={(e) =>
                          updateZones(
                            value.zones.map((item) =>
                              item.id === z.id ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        maxLength={20}
                        className="w-20 shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-center text-xs font-extrabold text-slate-800 outline-none focus:border-fuchsia-500"
                      />

                      {isCategoryMode ? (
                        <span className="flex-1 text-[11px] font-bold text-emerald-700">
                          {selectedIds.size > 0
                            ? `已勾選 ${selectedIds.size} 個正解物件（不限順序）`
                            : "尚未勾選正解（自由分類）"}
                        </span>
                      ) : (
                        <span className="flex flex-1 items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              singleItem ? "text-emerald-600" : "text-slate-300"
                            }`}
                          />
                          {singleItem ? (
                            <>
                              <span>正解：</span>
                              <DragItemMiniThumb item={singleItem} size="sm" />
                            </>
                          ) : (
                            <span className="text-slate-400">尚未指定正解（點下方物件卡片設定）</span>
                          )}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateZones(value.zones.filter((item) => item.id !== z.id));
                          if (selectedZoneId === z.id) setSelectedZoneId(null);
                        }}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="刪除此區塊"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {value.items.map((it) => {
                        const checked = isCategoryMode
                          ? selectedIds.has(it.id)
                          : z.correctItemId === it.id;
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isCategoryMode) {
                                toggleZoneCategoryCorrect(z.id, it.id);
                              } else {
                                updateZones(
                                  value.zones.map((item) =>
                                    item.id === z.id
                                      ? {
                                          ...item,
                                          correctItemId:
                                            item.correctItemId === it.id
                                              ? undefined
                                              : it.id,
                                        }
                                      : item
                                  )
                                );
                              }
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border p-1 text-[11px] font-bold transition ${
                              checked
                                ? "border-emerald-500 bg-emerald-100 text-emerald-950 ring-1 ring-emerald-400"
                                : "border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-300 hover:bg-emerald-50"
                            }`}
                            title={it.label || "(未命名)"}
                          >
                            {checked && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            )}
                            <DragItemMiniThumb item={it} size="sm" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
