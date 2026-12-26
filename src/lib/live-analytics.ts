import type {
  DragDropZone,
  LiveActivity,
  LiveActivityResponse,
  LiveActivitySummary,
  LiveActivityType,
} from "@/types/wallplus";

export const LIVE_ACTIVITY_META: Record<
  LiveActivityType,
  {
    label: string;
    shortDesc: string;
    badgeColor: string;
    requiresImage?: boolean;
  }
> = {
  poll: {
    label: "投票題",
    shortDesc: "單選／多選即時長條圖",
    badgeColor: "bg-indigo-600",
  },
  choice: {
    label: "選擇題",
    shortDesc: "設定正解與即時答對率",
    badgeColor: "bg-violet-600",
  },
  short_answer: {
    label: "問答題",
    shortDesc: "即時文字牆與文字雲",
    badgeColor: "bg-sky-600",
  },
  rating: {
    label: "評分題",
    shortDesc: "1–5 星或 1–10 分量表",
    badgeColor: "bg-amber-500",
  },
  hotspot: {
    label: "圖上點選",
    shortDesc: "截圖座標點擊與熱點圖",
    badgeColor: "bg-rose-600",
    requiresImage: true,
  },
  handwriting: {
    label: "電寫題",
    shortDesc: "疊在截圖或白板上圈畫，可批改加分",
    badgeColor: "bg-emerald-600",
  },
  ordering: {
    label: "拖曳排序題",
    shortDesc: "拖曳項目排順序，可設正解加分",
    badgeColor: "bg-teal-600",
  },
  drag_drop: {
    label: "圖上拖曳配對",
    shortDesc: "將卡片或圖片拖曳到底圖指定格位",
    badgeColor: "bg-fuchsia-600",
    requiresImage: true,
  },
};

export const DEFAULT_OPTION_LETTERS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
];

const STOP_WORDS = new Set([
  // Common Chinese stopwords & greetings
  "的", "了", "是", "在", "我", "有", "和", "就", "不", "人", "都", "一", "一個",
  "上", "也", "很", "到", "說", "要", "去", "你", "會", "著", "沒有", "看", "好",
  "自己", "這", "那", "他", "她", "它", "們", "嗎", "呢", "啊", "吧", "喔", "哦",
  "呀", "啦", "嘛", "跟", "與", "或", "但", "但是", "因為", "所以", "如果", "可以",
  "覺得", "認為", "比較", "非常", "真的", "就是", "什麼", "怎麼", "這樣", "那樣",
  "這個", "那個", "沒有", "不是", "大家", "老師", "同學", "我們", "你們", "他們",
  "早安", "午安", "晚安", "哈囉", "你好", "謝謝", "感謝", "測試",
  // Common English stopwords & greetings
  "the", "and", "for", "that", "this", "with", "you", "your", "are", "was", "were",
  "from", "have", "has", "not", "but", "what", "how", "why", "can", "will", "just",
  "hi", "hello", "hey", "ok", "okay", "yes", "no", "test", "good", "morning", "thanks",
]);

/**
 * Extracts ranked word frequencies for Traditional Chinese + English texts
 * using native Intl.Segmenter (zero external dictionary bloat!).
 */
export function extractWordCloud(
  texts: string[],
  maxWords = 45
): Array<{ text: string; count: number }> {
  const counts = new Map<string, number>();

  const hasSegmenter =
    typeof Intl !== "undefined" &&
    typeof (Intl as unknown as { Segmenter?: unknown }).Segmenter === "function";

  const segmenter = hasSegmenter
    ? new Intl.Segmenter("zh-Hant", { granularity: "word" })
    : null;

  for (const raw of texts) {
    const cleaned = (raw || "").trim();
    if (!cleaned) continue;

    // Strip URLs
    const noUrls = cleaned.replace(/https?:\/\/\S+/gi, " ");

    if (segmenter) {
      for (const seg of segmenter.segment(noUrls)) {
        if (!seg.isWordLike) continue;
        const token = seg.segment.trim();
        if (!token) continue;
        const lower = token.toLowerCase();
        // Skip pure numbers or single Latin characters
        if (/^\d+$/.test(token)) continue;
        if (/^[a-z]$/i.test(token)) continue;
        if (STOP_WORDS.has(lower) || STOP_WORDS.has(token)) continue;
        // Prefer display casing (keep uppercase acronyms like AI, PPT, PDF)
        const key = /^[a-z0-9-]+$/i.test(token)
          ? token.length <= 4
            ? token.toUpperCase()
            : lower
          : token;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    } else {
      // Fallback: split by whitespace / punctuation
      const tokens = noUrls.split(/[\s,，。！？、；：「」『』（）()\[\]{}<>!?/\\|~`@#$%^&*+=]+/);
      for (const t of tokens) {
        const token = t.trim();
        if (token.length < 2) continue;
        const lower = token.toLowerCase();
        if (STOP_WORDS.has(lower) || STOP_WORDS.has(token)) continue;
        counts.set(token, (counts.get(token) || 0) + 1);
      }
    }
  }

  return [...counts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count || b.text.length - a.text.length)
    .slice(0, maxWords);
}

/**
 * Evaluates whether a choice answer matches the activity's correctOptions.
 */
export function evaluateChoiceCorrect(
  selected: string[] | undefined,
  correct: string[] | undefined
): boolean | undefined {
  if (!correct || correct.length === 0) return undefined;
  const sel = [...new Set(selected || [])].sort();
  const cor = [...new Set(correct)].sort();
  if (sel.length !== cor.length) return false;
  return sel.every((v, i) => v === cor[i]);
}

/**
 * Evaluates whether a submitted ordering sequence matches the canonical correct order.
 */
export function evaluateOrderingCorrect(
  submitted: string[] | undefined,
  correct: string[] | undefined
): boolean | undefined {
  if (!correct || correct.length === 0) return undefined;
  const sel = submitted || [];
  if (sel.length !== correct.length) return false;
  return sel.every((v, i) => v === correct[i]);
}

/**
 * Parses a zone assignment value (single itemId or comma-separated list for category mode).
 */
export function parseZoneAssignedIds(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Formats a list of itemIds into a compact string for zoneAssignments.
 */
export function formatZoneAssignedIds(ids: string[]): string {
  return ids.filter(Boolean).join(",");
}

/**
 * Returns the canonical list of expected correct item IDs for a DragDropZone
 * (supports both single-item `correctItemId` and category `correctItemIds`).
 */
export function getZoneCorrectIds(zone: DragDropZone): string[] {
  if (zone.correctItemIds && zone.correctItemIds.length > 0) {
    return [...new Set(zone.correctItemIds.filter(Boolean))];
  }
  if (zone.correctItemId) return [zone.correctItemId];
  return [];
}

/**
 * Checks whether a single zone's assigned items match its expected items (order-independent set equality).
 */
export function isZoneAssignmentCorrect(
  rawAssigned: string | undefined,
  zone: DragDropZone
): boolean {
  const expected = getZoneCorrectIds(zone);
  if (expected.length === 0) return true;
  const actual = [...new Set(parseZoneAssignedIds(rawAssigned))];
  if (actual.length !== expected.length) return false;
  const expSet = new Set(expected);
  return actual.every((id) => expSet.has(id));
}

/**
 * Evaluates whether a drag-and-drop response matches all graded zones (order-independent per zone!).
 */
export function evaluateDragDropCorrect(
  assignments: Record<string, string> | undefined,
  zones: DragDropZone[] | undefined
): boolean | undefined {
  if (!zones || zones.length === 0) return undefined;
  const gradedZones = zones.filter((z) => getZoneCorrectIds(z).length > 0);
  if (gradedZones.length === 0) return undefined;
  const map = assignments || {};
  return gradedZones.every((z) => isZoneAssignmentCorrect(map[z.id], z));
}

/**
 * Deterministically shuffles an ordering question's items for a student
 * so they don't see the correct order on initial load.
 */
export function shuffleOrderingItems(items: string[], seedStr: string): string[] {
  if (items.length <= 1) return [...items];
  // Simple FNV-1a hash seed
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // Ensure it's not identical to the original order when >= 2 distinct items exist
  if (arr.every((v, i) => v === items[i]) && arr.length >= 2) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

/**
 * Aggregates all student responses into a compact LiveActivitySummary snapshot
 * (written to the activity doc by the instructor so students read 1 doc instead of N!).
 */
export function computeActivitySummary(
  activity: LiveActivity,
  responses: LiveActivityResponse[]
): LiveActivitySummary {
  const summary: LiveActivitySummary = {
    responseCount: responses.length,
    updatedAt: Date.now(),
  };

  if (activity.type === "poll" || activity.type === "choice") {
    const optionCounts: Record<string, number> = {};
    for (const opt of activity.options || []) {
      optionCounts[opt] = 0;
    }
    let correctCount = 0;
    let assessedCount = 0;

    for (const r of responses) {
      for (const sel of r.selectedOptions || []) {
        optionCounts[sel] = (optionCounts[sel] || 0) + 1;
      }
      if (activity.type === "choice" && activity.correctOptions?.length) {
        assessedCount += 1;
        if (evaluateChoiceCorrect(r.selectedOptions, activity.correctOptions)) {
          correctCount += 1;
        }
      }
    }
    summary.optionCounts = optionCounts;
    if (assessedCount > 0) {
      summary.correctRate = Math.round((correctCount / assessedCount) * 100);
    }
  } else if (activity.type === "drag_drop") {
    const cfg = activity.dragDropConfig;
    const zones = cfg?.zones || [];
    const zoneStats: Record<string, Record<string, number>> = {};
    for (const z of zones) {
      zoneStats[z.id] = {};
    }
    const hasGrading = zones.some((z) => getZoneCorrectIds(z).length > 0);
    let correctCount = 0;
    let assessedCount = 0;

    for (const r of responses) {
      const assign = r.zoneAssignments || {};
      for (const z of zones) {
        const ids = parseZoneAssignedIds(assign[z.id]);
        for (const itemId of ids) {
          zoneStats[z.id][itemId] = (zoneStats[z.id][itemId] || 0) + 1;
        }
      }
      if (hasGrading) {
        assessedCount += 1;
        if (evaluateDragDropCorrect(assign, zones)) {
          correctCount += 1;
        }
      }
    }

    summary.zoneStats = zoneStats;
    if (assessedCount > 0) {
      summary.correctRate = Math.round((correctCount / assessedCount) * 100);
    }
  } else if (activity.type === "rating") {
    const max = activity.ratingMax || 5;
    const dist: Record<string, number> = {};
    for (let i = 1; i <= max; i++) dist[String(i)] = 0;
    let sum = 0;
    let count = 0;
    for (const r of responses) {
      if (typeof r.rating === "number" && r.rating >= 1 && r.rating <= max) {
        sum += r.rating;
        count += 1;
        const key = String(Math.round(r.rating));
        dist[key] = (dist[key] || 0) + 1;
      }
    }
    summary.ratingDistribution = dist;
    summary.averageRating = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
  } else if (activity.type === "short_answer") {
    const texts = responses
      .filter((r) => r.text && r.text.trim().length > 0)
      .map((r) => ({ authorName: r.authorName, text: r.text!.trim() }));
    summary.topWords = extractWordCloud(
      texts.map((t) => t.text),
      40
    );
    summary.sampleTexts = texts.slice(0, 25);
  } else if (activity.type === "hotspot") {
    summary.hotspots = responses
      .filter((r) => r.point && typeof r.point.x === "number" && typeof r.point.y === "number")
      .slice(0, 500)
      .map((r) => ({
        x: Math.max(0, Math.min(1, r.point!.x)),
        y: Math.max(0, Math.min(1, r.point!.y)),
        authorName: r.authorName,
      }));
  } else if (activity.type === "handwriting") {
    const drawings = responses.filter((r) => r.drawingUrl);
    summary.sampleDrawings = drawings.slice(0, 12).map((r) => ({
      uid: r.uid,
      authorName: r.authorName,
      imageUrl: r.drawingUrl!,
      ...(typeof r.isCorrect === "boolean" ? { isCorrect: r.isCorrect } : {}),
    }));
    const graded = responses.filter((r) => typeof r.isCorrect === "boolean");
    if (graded.length > 0) {
      summary.gradedCount = graded.length;
      const correctCount = graded.filter((r) => r.isCorrect === true).length;
      summary.correctRate = Math.round((correctCount / graded.length) * 100);
    }
  } else if (activity.type === "ordering") {
    const items = activity.options || [];
    const rankSum = new Map<string, number>();
    const rankCount = new Map<string, number>();
    const firstPlace = new Map<string, number>();
    for (const item of items) {
      rankSum.set(item, 0);
      rankCount.set(item, 0);
      firstPlace.set(item, 0);
    }
    let correctCount = 0;
    let assessedCount = 0;

    for (const r of responses) {
      const seq = r.selectedOptions || [];
      seq.forEach((item, idx) => {
        if (rankSum.has(item)) {
          rankSum.set(item, (rankSum.get(item) || 0) + (idx + 1));
          rankCount.set(item, (rankCount.get(item) || 0) + 1);
          if (idx === 0) {
            firstPlace.set(item, (firstPlace.get(item) || 0) + 1);
          }
        }
      });
      if (activity.hasCorrectOrder && activity.correctOptions?.length) {
        assessedCount += 1;
        if (evaluateOrderingCorrect(seq, activity.correctOptions)) {
          correctCount += 1;
        }
      }
    }

    summary.orderingRanks = items
      .map((item) => {
        const cnt = rankCount.get(item) || 0;
        const avg = cnt > 0 ? Math.round(((rankSum.get(item) || 0) / cnt) * 10) / 10 : items.length;
        return {
          item,
          avgRank: avg,
          firstPlaceCount: firstPlace.get(item) || 0,
        };
      })
      .sort((a, b) => a.avgRank - b.avgRank || b.firstPlaceCount - a.firstPlaceCount);

    if (assessedCount > 0) {
      summary.correctRate = Math.round((correctCount / assessedCount) * 100);
    }
  }

  return summary;
}

/**
 * Formats a concise Markdown/text summary when archiving a LiveActivity onto a Wallplus section card.
 */
export function formatActivityArchiveBody(
  activity: LiveActivity,
  summary: LiveActivitySummary
): string {
  const lines: string[] = [];
  if (activity.prompt) {
    lines.push(activity.prompt);
    lines.push("");
  }
  lines.push(`📊 題型：${LIVE_ACTIVITY_META[activity.type].label}｜共 ${summary.responseCount} 位學員作答`);

  if (summary.optionCounts) {
    const total = Math.max(summary.responseCount, 1);
    for (const [opt, cnt] of Object.entries(summary.optionCounts)) {
      const pct = Math.round((cnt / total) * 100);
      const isCorrect =
        activity.type === "choice" && activity.correctOptions?.includes(opt);
      lines.push(`• ${opt}${isCorrect ? " ✅（正解）" : ""}：${cnt} 票（${pct}%）`);
    }
    if (typeof summary.correctRate === "number") {
      lines.push(`🎯 全班答對率：${summary.correctRate}%`);
    }
  } else if (typeof summary.averageRating === "number") {
    lines.push(`⭐ 平均評分：${summary.averageRating} / ${activity.ratingMax || 5}`);
  } else if (summary.topWords && summary.topWords.length > 0) {
    lines.push(
      `☁️ 熱門關鍵字：${summary.topWords
        .slice(0, 8)
        .map((w) => `${w.text}(${w.count})`)
        .join("、")}`
    );
    if (summary.sampleTexts && summary.sampleTexts.length > 0) {
      lines.push("");
      lines.push("💬 精選回覆：");
      for (const s of summary.sampleTexts.slice(0, 5)) {
        lines.push(`- ${s.authorName}：${s.text.slice(0, 80)}`);
      }
    }
  } else if (summary.hotspots) {
    lines.push(`📍 共標記 ${summary.hotspots.length} 個圖上熱點位置`);
  } else if (summary.sampleDrawings) {
    lines.push(`✏️ 共收到 ${summary.sampleDrawings.length} 份電寫作答`);
    if (typeof summary.gradedCount === "number" && summary.gradedCount > 0) {
      lines.push(
        `🎯 已批改 ${summary.gradedCount} 份｜答對率：${summary.correctRate ?? 0}%`
      );
    }
  } else if (summary.orderingRanks && summary.orderingRanks.length > 0) {
    lines.push("🔢 全班平均排序結果：");
    summary.orderingRanks.forEach((r, i) => {
      lines.push(
        `  ${i + 1}. ${r.item}（平均第 ${r.avgRank} 名，${r.firstPlaceCount} 人排第 1）`
      );
    });
    if (activity.hasCorrectOrder && activity.correctOptions?.length) {
      lines.push(`✅ 標準順序：${activity.correctOptions.join(" → ")}`);
      if (typeof summary.correctRate === "number") {
        lines.push(`🎯 全班答對率：${summary.correctRate}%`);
      }
    }
  } else if (summary.zoneStats && activity.dragDropConfig) {
    const itemById = new Map(activity.dragDropConfig.items.map((it) => [it.id, it.label]));
    lines.push("🧩 各題號配對統計：");
    for (const z of activity.dragDropConfig.zones) {
      const counts = summary.zoneStats[z.id] || {};
      const top = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([itemId, cnt]) => `${itemById.get(itemId) || itemId}(${cnt})`)
        .join("、");
      const corIds = getZoneCorrectIds(z);
      const cor =
        corIds.length > 0
          ? `｜正解：${corIds.map((id) => itemById.get(id) || id).join("、")}`
          : "";
      lines.push(`  • ${z.label}：${top || "無作答"}${cor}`);
    }
    if (typeof summary.correctRate === "number") {
      lines.push(`🎯 全班全對率：${summary.correctRate}%`);
    }
  }

  return lines.join("\n");
}
