"use client";

import React, { useState } from "react";
import { Check, MapPin, Search } from "lucide-react";
import { getAuthHeaders } from "@/lib/client-auth-header";

interface PlaceResult {
  placeName: string;
  address: string;
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  onSelected: (place: PlaceResult) => void;
  onCancel: () => void;
}

export function LocationPicker({ onSelected, onCancel }: LocationPickerProps) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [selected, setSelected] = useState<PlaceResult | null>(null);
  const [searchError, setSearchError] = useState("");

  const handleSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError("");
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/places?q=${encodeURIComponent(query.trim())}`, {
        headers: authHeaders,
      });
      if (!res.ok) {
        setSearchError("地點搜尋失敗，請稍後再試");
        return;
      }
      const data = (await res.json()) as { results?: PlaceResult[] };
      setResults(data.results || []);
      if (data.results?.[0]) {
        setSelected(data.results[0]);
      } else {
        setSearchError("找不到相符地點，請試試其他關鍵字");
      }
    } catch {
      setSearchError("無法連線地點搜尋服務，請稍後再試");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/40 p-4">
      <div className="flex gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            placeholder="輸入地點名稱或地址（例如：台北 101、彰化彰濱）"
            className="w-full py-2 text-sm outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white hover:bg-orange-400 disabled:opacity-50"
        >
          {searching ? "搜尋中..." : "搜尋地點"}
        </button>
      </div>
      {searchError && (
        <p className="text-xs font-semibold text-rose-600">{searchError}</p>
      )}

      {results.length > 0 && (
        <div className="max-h-36 space-y-1.5 overflow-y-auto">
          {results.map((r, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(r)}
              className={`flex w-full items-start gap-2 rounded-xl border p-2 text-left text-xs transition ${
                selected?.lat === r.lat && selected?.lng === r.lng
                  ? "border-orange-500 bg-orange-100/70"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
              <div>
                <p className="font-bold text-slate-800">{r.placeName}</p>
                <p className="line-clamp-1 text-slate-500">{r.address}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <iframe
            title={selected.placeName}
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${selected.lng - 0.01},${selected.lat - 0.008},${selected.lng + 0.01},${selected.lat + 0.008}&layer=mapnik&marker=${selected.lat},${selected.lng}`}
            className="h-40 w-full border-0"
          />
        </div>
      )}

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
          disabled={!selected}
          onClick={() => selected && onSelected(selected)}
          className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          釘選此地點
        </button>
      </div>
    </div>
  );
}
