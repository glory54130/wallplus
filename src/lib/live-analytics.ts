import type {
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
    shortDesc: "疊在截圖或白板上圈畫",
    badgeColor: "bg-emerald-600",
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
      .slice(0, 120)
      .map((r) => ({
        x: Math.max(0, Math.min(1, r.point!.x)),
        y: Math.max(0, Math.min(1, r.point!.y)),
        authorName: r.authorName,
      }));
  } else if (activity.type === "handwriting") {
    summary.sampleDrawings = responses
      .filter((r) => r.drawingUrl)
      .slice(0, 24)
      .map((r) => ({
        authorName: r.authorName,
        imageUrl: r.drawingUrl!,
      }));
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
    lines.push(`✏️ 共收到 ${summary.sampleDrawings.length} 份手寫／圈畫作答`);
  }

  return lines.join("\n");
}
