"use client";

import React, { useState } from "react";
import { Check, Images, Plus, Trash2 } from "lucide-react";

interface AlbumUploaderProps {
  onConfirm: (files: File[]) => void;
  onCancel: () => void;
}

export function AlbumUploader({ onConfirm, onCancel }: AlbumUploaderProps) {
  const [items, setItems] = useState<Array<{ file: File; preview: string }>>([]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []).filter((f) =>
      f.type.startsWith("image/")
    );
    const next = selected.slice(0, 10 - items.length).map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));
    setItems((prev) => [...prev, ...next]);
    e.target.value = "";
  };

  const removeAt = (idx: number) => {
    setItems((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-slate-800">建立多圖相簿（最多 10 張）</p>
          <p className="text-xs text-slate-500">
            上傳後卡片會自動以左右滑動輪播呈現
          </p>
        </div>
        {items.length < 10 && (
          <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500">
            <Plus className="h-4 w-4" />
            選擇圖片
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleSelect}
              className="hidden"
            />
          </label>
        )}
      </div>

      {items.length === 0 ? (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-300 bg-white/80 py-10 text-slate-500 hover:bg-white">
          <Images className="h-8 w-8 text-emerald-500" />
          <span className="mt-2 text-xs font-medium">點擊一次選取多張照片</span>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleSelect}
            className="hidden"
          />
        </label>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <img
                src={item.preview}
                alt={`相簿預覽 ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="absolute right-1 top-1 rounded-full bg-slate-900/75 p-1 text-white opacity-90 hover:bg-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] text-white">
                {idx + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          返回工具選單
        </button>
        <button
          type="button"
          disabled={items.length === 0}
          onClick={() => onConfirm(items.map((i) => i.file))}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          建立相簿（{items.length} 張）
        </button>
      </div>
    </div>
  );
}
