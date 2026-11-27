"use client";

import React, { useEffect, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { getWallService } from "@/lib/data/wall-service";
import type { Wall } from "@/types/wallplus";

interface WallplusPickerProps {
  currentWallId: string;
  onSelected: (wall: Wall) => void;
  onCancel: () => void;
}

export function WallplusPicker({
  currentWallId,
  onSelected,
  onCancel,
}: WallplusPickerProps) {
  const [walls, setWalls] = useState<Wall[]>([]);
  const [chosen, setChosen] = useState<Wall | null>(null);

  useEffect(() => {
    const svc = getWallService();
    return svc.subscribeWalls(setWalls);
  }, []);

  return (
    <div className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
      <div className="flex items-center gap-2 text-violet-700">
        <Sparkles className="h-4 w-4" />
        <p className="text-sm font-bold">嵌入另一面 Wallplus 互動牆</p>
      </div>

      <div className="max-h-52 space-y-2 overflow-y-auto">
        {walls.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => setChosen(w)}
            className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
              chosen?.id === w.id
                ? "border-violet-500 bg-violet-100/80"
                : "border-slate-200 bg-white hover:bg-slate-50"
            }`}
          >
            <div>
              <p className="text-sm font-bold text-slate-800">
                {w.title}
                {w.id === currentWallId && (
                  <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                    目前牆面
                  </span>
                )}
              </p>
              <p className="line-clamp-1 text-xs text-slate-500">
                {w.description || w.id}
              </p>
            </div>
            {chosen?.id === w.id && <Check className="h-4 w-4 text-violet-600" />}
          </button>
        ))}
        {walls.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-400">
            目前尚無其他可連結的 Wallplus 牆面
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          返回工具選單
        </button>
        <button
          type="button"
          disabled={!chosen}
          onClick={() => chosen && onSelected(chosen)}
          className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          嵌入此 Wallplus
        </button>
      </div>
    </div>
  );
}
