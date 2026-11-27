"use client";

import React, { useState } from "react";
import {
  BarChart3,
  Brush,
  Camera,
  Film,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Images,
  Link2,
  MapPin,
  Mic,
  Monitor,
  Search,
  Sparkles,
  Upload,
  Video,
  Youtube,
} from "lucide-react";
import type { AttachmentType } from "@/types/wallplus";

interface AttachmentPickerProps {
  onSelectType: (type: AttachmentType) => void;
  onQuickPasteOrSearch: (rawInput: string) => void;
}

interface PickerItem {
  type: AttachmentType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const PURPLE_ITEMS: PickerItem[] = [
  { type: "wallplus", label: "Wallplus", icon: Sparkles },
  { type: "upload", label: "上傳", icon: Upload },
  { type: "link", label: "連結", icon: Link2 },
];

const BLUE_ITEMS: PickerItem[] = [
  { type: "camera", label: "相機", icon: Camera },
  { type: "video", label: "錄影機", icon: Video, badge: "3分" },
  { type: "audio", label: "錄音機", icon: Mic },
  { type: "screen", label: "螢幕錄製器", icon: Monitor, badge: "3分" },
  { type: "draw", label: "畫", icon: Brush },
];

const GREEN_ITEMS: PickerItem[] = [
  { type: "poll", label: "投票", icon: BarChart3 },
  { type: "gdrive", label: "Google Drive", icon: HardDrive },
  { type: "album", label: "相簿", icon: Images },
];

const ORANGE_ITEMS: PickerItem[] = [
  { type: "image_search", label: "影像搜尋", icon: ImageIcon },
  { type: "gif", label: "GIF", icon: Film },
  { type: "youtube", label: "YouTube", icon: Youtube },
  { type: "web_search", label: "網路搜尋", icon: Globe },
  { type: "location", label: "地點", icon: MapPin },
];

export function AttachmentPicker({
  onSelectType,
  onQuickPasteOrSearch,
}: AttachmentPickerProps) {
  const [quickInput, setQuickInput] = useState("");

  const handleQuickSubmit = () => {
    if (!quickInput.trim()) return;
    onQuickPasteOrSearch(quickInput.trim());
  };

  return (
    <div className="space-y-4">
      {/* Top search / paste URL bar */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-4 py-2.5 focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-100">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleQuickSubmit();
              }
            }}
            placeholder="搜尋網頁或貼上網址（支援自動辨識 YouTube / Drive / 圖片 / 連結）"
            className="w-full bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none"
          />
        </div>
        {quickInput.trim() && (
          <button
            type="button"
            onClick={handleQuickSubmit}
            className="shrink-0 rounded-full bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            套用
          </button>
        )}
      </div>

      {/* Group 1: Purple (Core & Links) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {PURPLE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onSelectType(item.type)}
              className="flex items-center gap-2.5 rounded-2xl bg-violet-50 px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition hover:bg-violet-100 hover:shadow-sm"
            >
              <Icon className="h-4 w-4 shrink-0 text-violet-600" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Group 2: Blue (Camera / Video / Audio / Screen / Draw) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {BLUE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onSelectType(item.type)}
              className="flex items-center justify-between gap-1.5 rounded-2xl bg-sky-50 px-3 py-2.5 text-left text-[13px] font-medium text-slate-800 transition hover:bg-sky-100 hover:shadow-sm"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Icon className="h-4 w-4 shrink-0 text-sky-600" />
                <span>{item.label}</span>
              </span>
              {item.badge && (
                <span className="shrink-0 rounded-full bg-sky-200/80 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Group 3: Green (Poll / Google Drive / Album) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {GREEN_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onSelectType(item.type)}
              className="flex items-center gap-2.5 rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition hover:bg-emerald-100 hover:shadow-sm"
            >
              <Icon className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Group 4: Orange (Image Search / GIF / YouTube / Web Search / Location) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {ORANGE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onSelectType(item.type)}
              className="flex items-center gap-2.5 rounded-2xl bg-orange-50 px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 transition hover:bg-orange-100 hover:shadow-sm"
            >
              <Icon className="h-4 w-4 shrink-0 text-orange-500" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
