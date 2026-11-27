"use client";

import React, { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import type { PollData } from "@/types/wallplus";
import { generateId } from "@/lib/utils";

interface PollBuilderProps {
  initial?: PollData;
  onConfirm: (poll: PollData) => void;
  onCancel: () => void;
}

export function PollBuilder({ initial, onConfirm, onCancel }: PollBuilderProps) {
  const [question, setQuestion] = useState(initial?.question || "");
  const [allowMultiple, setAllowMultiple] = useState(initial?.allowMultiple || false);
  const [options, setOptions] = useState(
    initial?.options?.length
      ? initial.options
      : [
          { id: generateId("opt"), label: "" },
          { id: generateId("opt"), label: "" },
        ]
  );

  const validOptions = options.filter((o) => o.label.trim());
  const canConfirm = question.trim().length > 0 && validOptions.length >= 2;

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
      <div>
        <label className="block text-xs font-bold text-slate-700">投票題目 *</label>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="例如：大家最想先實作哪一個功能？"
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700">
            選項（至少 2 項，最多 8 項）
          </label>
          {options.length < 8 && (
            <button
              type="button"
              onClick={() =>
                setOptions((prev) => [...prev, { id: generateId("opt"), label: "" }])
              }
              className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              新增選項
            </button>
          )}
        </div>

        {options.map((opt, idx) => (
          <div key={opt.id} className="flex items-center gap-2">
            <span className="w-5 text-center text-xs font-bold text-slate-400">
              {idx + 1}.
            </span>
            <input
              type="text"
              value={opt.label}
              onChange={(e) =>
                setOptions((prev) =>
                  prev.map((row) =>
                    row.id === opt.id ? { ...row, label: e.target.value } : row
                  )
                )
              }
              placeholder={`選項 ${idx + 1}`}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-emerald-500"
            />
            {options.length > 2 && (
              <button
                type="button"
                onClick={() =>
                  setOptions((prev) => prev.filter((row) => row.id !== opt.id))
                }
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={allowMultiple}
          onChange={(e) => setAllowMultiple(e.target.checked)}
          className="h-3.5 w-3.5 accent-emerald-600"
        />
        允許學員複選多個項目
      </label>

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
          disabled={!canConfirm}
          onClick={() =>
            onConfirm({
              question: question.trim(),
              allowMultiple,
              options: validOptions.map((o) => ({
                id: o.id,
                label: o.label.trim(),
              })),
            })
          }
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          完成投票設定
        </button>
      </div>
    </div>
  );
}
