import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { checkRateLimit, verifyFirebaseIdToken } from "@/lib/server-auth";
import type {
  Comment,
  DanmakuMessage,
  LiveActivity,
  LiveActivityResponse,
  PollVote,
  Post,
  Section,
  TakeawayStats,
} from "@/types/wallplus";
import { computeActivitySummary, LIVE_ACTIVITY_META } from "@/lib/live-analytics";

interface TakeawayRequestPayload {
  wallTitle: string;
  wallDescription?: string;
  sections: Section[];
  posts: Post[];
  commentsByPost: Record<string, Comment[]>;
  pollVotesByPost: Record<string, PollVote[]>;
  activities?: LiveActivity[];
  activityResponsesById?: Record<string, LiveActivityResponse[]>;
  danmakuMessages?: DanmakuMessage[];
  participantCount: number;
}

const INSIGHTS_SPLIT_MARKER = "<!-- INSTRUCTOR_INSIGHTS -->";

function computeStats(payload: TakeawayRequestPayload): TakeawayStats {
  const {
    sections,
    posts,
    commentsByPost,
    pollVotesByPost,
    activities = [],
    activityResponsesById = {},
    danmakuMessages = [],
    participantCount,
  } = payload;

  let commentCount = 0;
  let reactionCount = 0;
  let pollVoteCount = 0;

  for (const post of posts) {
    reactionCount += post.likeCount || 0;
    commentCount += (commentsByPost[post.id] || []).length;
    pollVoteCount += (pollVotesByPost[post.id] || []).length;
  }

  for (const act of activities) {
    const resps = activityResponsesById[act.id] || [];
    pollVoteCount += resps.length || act.summary?.responseCount || 0;
  }

  const sectionBreakdown = [...sections]
    .sort((a, b) => a.order - b.order)
    .map((sec) => ({
      sectionTitle: sec.title,
      postCount: posts.filter((p) => p.sectionId === sec.id).length,
    }));

  const topPosts = [...posts]
    .sort(
      (a, b) =>
        (b.likeCount || 0) * 2 +
        (commentsByPost[b.id]?.length || 0) -
        ((a.likeCount || 0) * 2 + (commentsByPost[a.id]?.length || 0))
    )
    .slice(0, 5)
    .map((p) => ({
      title: p.title || p.body.slice(0, 40) || "（無標題貼文）",
      authorName: p.authorName,
      likeCount: p.likeCount || 0,
      commentCount: commentsByPost[p.id]?.length || 0,
    }));

  const uidSet = new Set<string>(posts.map((p) => p.authorUid));
  for (const resps of Object.values(activityResponsesById)) {
    for (const r of resps) uidSet.add(r.uid);
  }
  for (const m of danmakuMessages) uidSet.add(m.authorUid);

  return {
    participantCount: Math.max(participantCount, uidSet.size),
    postCount: posts.length,
    commentCount,
    reactionCount,
    pollVoteCount,
    activityCount: activities.length,
    danmakuCount: danmakuMessages.length,
    sectionBreakdown,
    topPosts,
  };
}

function buildCourseTranscript(payload: TakeawayRequestPayload): string {
  const {
    wallTitle,
    wallDescription,
    sections,
    posts,
    commentsByPost,
    pollVotesByPost,
    activities = [],
    activityResponsesById = {},
    danmakuMessages = [],
  } = payload;

  const lines: string[] = [
    `課程名稱：${wallTitle}`,
    wallDescription ? `課程簡介：${wallDescription}` : "",
    "",
  ];

  // 1. Wallplus Sections & Full-Class Shared Works
  const sortedSections = [...sections].sort((a, b) => a.order - b.order);
  for (const sec of sortedSections) {
    const secPosts = posts.filter((p) => p.sectionId === sec.id);
    if (secPosts.length === 0 && sec.visibility === "hidden") continue;

    lines.push(`## 區段：${sec.title}`);
    if (sec.description) lines.push(`區段說明：${sec.description}`);
    if (secPosts.length === 0) {
      lines.push("（此區段無貼文）\n");
      continue;
    }

    for (const p of secPosts) {
      const roleLabel = p.authorRole === "instructor" ? "講師" : "學員";
      lines.push(
        `- [${roleLabel} ${p.authorName}] 標題：${p.title || "（無標題）"} | 讚數：${p.likeCount}`
      );
      if (p.body) lines.push(`  內容：${p.body}`);
      if (p.attachment?.url) {
        lines.push(
          `  附件資源（${p.attachment.type}）：${p.attachment.title || p.attachment.url} (${p.attachment.url})`
        );
      }
      if (p.poll) {
        const votes = pollVotesByPost[p.id] || [];
        const counts = new Map<string, number>();
        for (const v of votes) {
          for (const optId of v.optionIds) counts.set(optId, (counts.get(optId) || 0) + 1);
        }
        lines.push(`  舊投票題目：${p.poll.question}（共 ${votes.length} 人投票）`);
        for (const opt of p.poll.options) {
          lines.push(`    * ${opt.label}：${counts.get(opt.id) || 0} 票`);
        }
      }
      const cmts = commentsByPost[p.id] || [];
      if (cmts.length > 0) {
        lines.push("  留言討論：");
        for (const c of cmts) {
          lines.push(`    - ${c.authorName}：${c.text}`);
        }
      }
    }
    lines.push("");
  }

  // 2. Live Screenshot Interactive Activities
  if (activities.length > 0) {
    lines.push("## 課堂即時截圖互動紀錄（Live Activities）");
    const orderedActs = [...activities].sort((a, b) => a.createdAt - b.createdAt);
    orderedActs.forEach((act, idx) => {
      const resps = activityResponsesById[act.id];
      const summary =
        resps && resps.length > 0
          ? computeActivitySummary(act, resps)
          : act.summary || { responseCount: 0, updatedAt: act.updatedAt };

      lines.push(
        `### 第 ${idx + 1} 題 [${LIVE_ACTIVITY_META[act.type].label}] ${act.title}（${summary.responseCount} 人作答）`
      );
      if (act.prompt) lines.push(`題目說明：${act.prompt}`);
      if (act.screenshotUrl) lines.push(`題目截圖網址：${act.screenshotUrl}`);

      if (summary.optionCounts) {
        for (const [opt, cnt] of Object.entries(summary.optionCounts)) {
          const isCorrect =
            act.type === "choice" && act.correctOptions?.includes(opt);
          lines.push(`  - 選項「${opt}」${isCorrect ? "（正解）" : ""}：${cnt} 票`);
        }
        if (typeof summary.correctRate === "number") {
          lines.push(`  - 全班答對率：${summary.correctRate}%`);
        }
      }
      if (typeof summary.averageRating === "number") {
        lines.push(`  - 平均評分：${summary.averageRating} / ${act.ratingMax || 5}`);
      }
      if (summary.topWords && summary.topWords.length > 0) {
        lines.push(
          `  - 問答熱詞：${summary.topWords
            .slice(0, 10)
            .map((w) => `${w.text}(${w.count})`)
            .join("、")}`
        );
      }
      if (summary.sampleTexts && summary.sampleTexts.length > 0) {
        lines.push("  - 學員問答回覆：");
        for (const s of summary.sampleTexts.slice(0, 15)) {
          lines.push(`    * ${s.authorName}：${s.text}`);
        }
      }
      if (summary.hotspots && summary.hotspots.length > 0) {
        lines.push(`  - 圖上點選共標記 ${summary.hotspots.length} 個熱點位置`);
      }
      if (summary.sampleDrawings && summary.sampleDrawings.length > 0) {
        lines.push(`  - 電寫題共收到 ${summary.sampleDrawings.length} 份手寫／圈畫作品`);
      }
      if (summary.orderingRanks && summary.orderingRanks.length > 0) {
        lines.push("  - 排序平均名次：");
        for (const row of summary.orderingRanks) {
          lines.push(
            `    * ${row.item}：平均第 ${row.avgRank} 名（首選 ${row.firstPlaceCount} 票）`
          );
        }
      }
      if (summary.zoneStats && act.dragDropConfig) {
        const itemById = new Map(
          act.dragDropConfig.items.map((it) => [it.id, it.label])
        );
        lines.push("  - 圖上拖曳配對統計：");
        for (const z of act.dragDropConfig.zones) {
          const counts = summary.zoneStats[z.id] || {};
          const top = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([itemId, cnt]) => `${itemById.get(itemId) || itemId}(${cnt})`)
            .join("、");
          lines.push(`    * 【${z.label}】${top || "尚無人放入"}`);
        }
      }
      lines.push("");
    });
  }

  // 3. Classroom Danmaku & Q&As
  if (danmakuMessages.length > 0) {
    lines.push(`## 課堂即時彈幕與學員提問（共 ${danmakuMessages.length} 條）`);
    for (const m of danmakuMessages.slice(-120)) {
      const tag = m.pinned ? "[講師置頂] " : "";
      const name = m.isAnonymous ? "匿名" : m.authorName;
      lines.push(`- ${tag}${name}：${m.text}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function buildFallbackOutput(
  payload: TakeawayRequestPayload,
  stats: TakeawayStats
): { studentMarkdown: string; instructorMarkdown: string } {
  const sortedSections = [...payload.sections]
    .sort((a, b) => a.order - b.order)
    .filter((sec) => payload.posts.some((p) => p.sectionId === sec.id));

  const sectionSummaries = sortedSections
    .map((sec) => {
      const secPosts = payload.posts.filter((p) => p.sectionId === sec.id);
      const bullets = secPosts
        .slice(0, 8)
        .map((p) => {
          const title = p.title || p.body.slice(0, 35) || "（無標題貼文）";
          const snippet = p.body
            ? ` — ${p.body.slice(0, 90)}${p.body.length > 90 ? "…" : ""}`
            : "";
          return `- **${title}**（${p.authorName}，❤️ ${p.likeCount}）${snippet}`;
        })
        .join("\n");
      return `### ${sec.title}\n${bullets}`;
    })
    .join("\n\n");

  const activitiesBlock = (payload.activities || [])
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((act, idx) => {
      const resps = payload.activityResponsesById?.[act.id];
      const summary =
        resps && resps.length > 0
          ? computeActivitySummary(act, resps)
          : act.summary || { responseCount: 0, updatedAt: act.updatedAt };
      const parts: string[] = [
        `### ${idx + 1}. ${act.title}（${LIVE_ACTIVITY_META[act.type].label} · ${summary.responseCount} 人作答）`,
      ];
      if (act.screenshotUrl) {
        parts.push(`![${act.title}](${act.screenshotUrl})`);
      }
      if (summary.optionCounts) {
        const total = Math.max(summary.responseCount, 1);
        for (const [opt, cnt] of Object.entries(summary.optionCounts)) {
          const pct = Math.round((cnt / total) * 100);
          const ok = act.type === "choice" && act.correctOptions?.includes(opt);
          parts.push(`- ${opt}${ok ? " ✅（正解）" : ""}：**${cnt} 票（${pct}%）**`);
        }
        if (typeof summary.correctRate === "number") {
          parts.push(`- 全班答對率：**${summary.correctRate}%**`);
        }
      } else if (typeof summary.averageRating === "number") {
        parts.push(`- 平均評分：**${summary.averageRating} / ${act.ratingMax || 5}**`);
      } else if (summary.topWords?.length) {
        parts.push(
          `- 熱門關鍵詞：${summary.topWords
            .slice(0, 8)
            .map((w) => `${w.text}(${w.count})`)
            .join("、")}`
        );
      } else if (summary.orderingRanks?.length) {
        for (const row of summary.orderingRanks) {
          parts.push(
            `- ${row.item}：平均第 ${row.avgRank} 名（首選 ${row.firstPlaceCount} 票）`
          );
        }
      } else if (summary.zoneStats && act.dragDropConfig) {
        const itemById = new Map(
          act.dragDropConfig.items.map((it) => [it.id, it.label])
        );
        for (const z of act.dragDropConfig.zones) {
          const counts = summary.zoneStats[z.id] || {};
          const top = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([itemId, cnt]) => `${itemById.get(itemId) || itemId}(${cnt})`)
            .join("、");
          parts.push(`- 【${z.label}】：${top || "尚無人放入"}`);
        }
      }
      return parts.join("\n");
    })
    .join("\n\n");

  const pinnedDanmaku = (payload.danmakuMessages || []).filter(
    (m) => m.pinned || m.text.includes("?") || m.text.includes("？")
  );
  const danmakuBlock = pinnedDanmaku
    .slice(0, 8)
    .map((m) => `- **${m.isAnonymous ? "匿名學員" : m.authorName}**：${m.text}`)
    .join("\n");

  const resources = payload.posts
    .filter(
      (p) =>
        p.attachment?.url &&
        ["link", "youtube", "gdrive", "web_search"].includes(p.attachment.type)
    )
    .map(
      (p) =>
        `- [${p.attachment?.title || p.title || p.attachment!.url}](${p.attachment!.url})（${p.authorName} 分享）`
    )
    .join("\n");

  const studentMarkdown = `# ${payload.wallTitle} — 課後精華 Takeaway

## 一、本堂課互動概況
本次課程共有 **${stats.participantCount} 位學員**參與，累計產出 **${stats.postCount} 則共創貼文**、**${stats.activityCount || 0} 題即時互動（${stats.pollVoteCount} 人次作答）**、**${stats.danmakuCount || 0} 條彈幕提問**與 **${stats.commentCount} 則留言交流**。

${activitiesBlock ? `## 二、課堂即時截圖互動與結果\n${activitiesBlock}\n` : ""}
## ${activitiesBlock ? "三" : "二"}、全班分區共創與作品精華
${sectionSummaries || "（尚無公開區段貼文）"}

${danmakuBlock ? `## 課堂熱門彈幕與提問精選\n${danmakuBlock}\n` : ""}
${resources ? `## 課堂延伸資源清單\n${resources}\n` : ""}
## 帶回家的行動建議（Action Items）
- 回顧今日各步驟中獲得最多共鳴的 2～3 件全班作品或觀點，挑選 1 項於本週實際應用。
- 點擊右上角「匯出 PDF」或「下載 Markdown」保存本頁 Takeaway，方便後續複習與團隊分享。
`;

  const instructorMarkdown = `## 講師專屬教學洞察與建議

### 參與度觀察
- 參與學員共 **${stats.participantCount} 人**，即時互動題累計 **${stats.activityCount || 0} 題**（合計 **${stats.pollVoteCount} 人次作答**），彈幕共 **${stats.danmakuCount || 0} 條**，貼文共 **${stats.postCount} 則**。
- 可進一步檢視作答率較低或選擇題答對率偏低的題目，作為下堂課前 5 分鐘複習切入點。

### 後續教學建議
- 挑選本次牆面上按讚數最高的作品作為下次課堂示範案例。
- 針對課堂彈幕中尚未完全展開的提問，可透過群組或下一次開課補充延伸資源。
`;

  return { studentMarkdown, instructorMarkdown };
}

export const runtime = "nodejs";

const MAX_TAKEAWAY_BODY_BYTES = 2 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      return NextResponse.json({ error: "請先登入講師帳號" }, { status: 401 });
    }
    if (!user.isInstructor) {
      return NextResponse.json({ error: "僅授權講師可生成 AI Takeaway" }, { status: 403 });
    }
    if (!checkRateLimit(`takeaway:${user.uid}`, 6, 60_000)) {
      return NextResponse.json(
        { error: "AI 摘要請求過於頻繁，請稍候 1 分鐘再試" },
        { status: 429 }
      );
    }

    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_TAKEAWAY_BODY_BYTES) {
      return NextResponse.json(
        { error: "課程資料過大（上限 2MB），請精簡後再試" },
        { status: 413 }
      );
    }

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_TAKEAWAY_BODY_BYTES) {
      return NextResponse.json(
        { error: "課程資料過大（上限 2MB），請精簡後再試" },
        { status: 413 }
      );
    }

    const payload = JSON.parse(rawBody) as TakeawayRequestPayload;
    if (!payload.wallTitle) {
      return NextResponse.json({ error: "缺少課程牆資料" }, { status: 400 });
    }
    if (
      (payload.posts?.length || 0) > 2000 ||
      (payload.activities?.length || 0) > 500 ||
      (payload.danmakuMessages?.length || 0) > 1000
    ) {
      return NextResponse.json(
        { error: "課程資料筆數超過上限" },
        { status: 413 }
      );
    }

    const stats = computeStats(payload);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      const fb = buildFallbackOutput(payload, stats);
      return NextResponse.json({
        markdown: fb.studentMarkdown,
        instructorMarkdown: fb.instructorMarkdown,
        stats,
        generatedByModel: "template-fallback (未設定 GEMINI_API_KEY)",
      });
    }

    const transcript = buildCourseTranscript(payload);
    const client = new GoogleGenAI({ apiKey });

    const systemInstruction = `你是 Wallplus 專業教學助理，負責在課程「下課」後，同時產出兩份繁體中文 Markdown 內容，並使用精確分隔標記 \`${INSIGHTS_SPLIT_MARKER}\` 隔開：

【第一部分：學員版課後精華 Takeaway】（寫給全班學員帶回家複習）
1. 忠實依據提供的「Wallplus 分區貼文與全班作品」、「課堂即時截圖互動統計」與「課堂彈幕提問」歸納，切勿憑空杜撰。
2. 結構包含：
   - # {課程名稱} — 課後精華 Takeaway
   - ## 一、本堂課核心洞察（3～5 句精煉總結全班共識與學習亮點）
   - ## 二、課堂即時互動重點與統計（若有即時截圖互動題，請整理每題趨勢、正解重點與精彩問答；若資料含題目截圖網址，請用標準 Markdown 圖片語法 \`![題目標題](截圖網址)\` 嵌入呈現！）
   - ## 三、全班共創區段脈絡與作品精華（依區段條列學員的精彩實作、觀點與留言共鳴）
   - ## 四、課堂彈幕熱點與 Q&A 整理（若有彈幕提問，過濾「早安／Hi／test」等寒暄，整理實質提問與關注焦點；若無則省略）
   - ## 五、課堂延伸資源清單（整理所有連結、Google Drive、YouTube 為 Markdown 連結清單；若無則省略）
   - ## 六、帶回家的行動建議（3 個具體可執行的課後小步驟）

接著必須單獨輸出一行分隔標記：
${INSIGHTS_SPLIT_MARKER}

【第二部分：講師專屬教學洞察與建議】（預設僅講師本人可見，語氣專業客觀）
包含：
- ## 講師專屬教學洞察與建議
- ### 1. 參與度與互動數據分析（點出高參與環節、平均回應趨勢與彈幕氛圍）
- ### 2. 學習亮點與潛在迷思（從選擇題答對率、問答回覆與彈幕提問歸納學員已掌握與仍困惑之處）
- ### 3. 下次課堂優化與延伸建議（具體可行的 2～3 項教學調整建議）`;

    const promptInput = `以下是本堂課完整的雙向互動與共創紀錄（參與學員：${stats.participantCount} 人，共創貼文：${stats.postCount} 則，留言：${stats.commentCount} 則，即時互動題：${stats.activityCount || 0} 題，作答人次：${stats.pollVoteCount}，彈幕：${stats.danmakuCount || 0} 條）：\n\n${transcript}`;

    const candidateModels = [
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
      "gemini-4-argon",
    ] as const;

    let rawOutput = "";
    let usedModel = "";
    let lastErr: unknown = null;

    for (const model of candidateModels) {
      try {
        const interaction = await client.interactions.create({
          model,
          system_instruction: systemInstruction,
          input: promptInput,
          store: false,
        });
        if (interaction.output_text?.trim()) {
          rawOutput = interaction.output_text.trim();
          usedModel = model;
          break;
        }
      } catch (err) {
        lastErr = err;
        console.warn(`Takeaway model ${model} failed, trying fallback:`, err);
      }
    }

    if (!rawOutput) {
      console.error("All Gemini models failed, using structured fallback:", lastErr);
      const fb = buildFallbackOutput(payload, stats);
      return NextResponse.json({
        markdown: fb.studentMarkdown,
        instructorMarkdown: fb.instructorMarkdown,
        stats,
        generatedByModel: "template-fallback (AI 暫時忙碌)",
      });
    }

    let studentMarkdown = rawOutput;
    let instructorMarkdown = "";
    if (rawOutput.includes(INSIGHTS_SPLIT_MARKER)) {
      const [part1, ...rest] = rawOutput.split(INSIGHTS_SPLIT_MARKER);
      studentMarkdown = part1.trim();
      instructorMarkdown = rest.join("\n").trim();
    }

    return NextResponse.json({
      markdown: studentMarkdown,
      instructorMarkdown,
      stats,
      generatedByModel: usedModel,
    });
  } catch (err) {
    console.error("Takeaway generation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `生成摘要時發生錯誤：${err.message}`
            : "生成摘要失敗，請稍後再試",
      },
      { status: 500 }
    );
  }
}
