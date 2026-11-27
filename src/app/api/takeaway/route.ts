import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { Comment, PollVote, Post, Section, TakeawayStats } from "@/types/wallplus";

interface TakeawayRequestPayload {
  wallTitle: string;
  wallDescription?: string;
  sections: Section[];
  posts: Post[];
  commentsByPost: Record<string, Comment[]>;
  pollVotesByPost: Record<string, PollVote[]>;
  participantCount: number;
}

function computeStats(payload: TakeawayRequestPayload): TakeawayStats {
  const { sections, posts, commentsByPost, pollVotesByPost, participantCount } = payload;

  let commentCount = 0;
  let reactionCount = 0;
  let pollVoteCount = 0;

  for (const post of posts) {
    reactionCount += post.likeCount || 0;
    commentCount += (commentsByPost[post.id] || []).length;
    pollVoteCount += (pollVotesByPost[post.id] || []).length;
  }

  const sectionBreakdown = sections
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

  return {
    participantCount: Math.max(
      participantCount,
      new Set(posts.map((p) => p.authorUid)).size
    ),
    postCount: posts.length,
    commentCount,
    reactionCount,
    pollVoteCount,
    sectionBreakdown,
    topPosts,
  };
}

function buildCourseTranscript(payload: TakeawayRequestPayload): string {
  const { wallTitle, wallDescription, sections, posts, commentsByPost, pollVotesByPost } =
    payload;
  const lines: string[] = [
    `課程名稱：${wallTitle}`,
    wallDescription ? `課程簡介：${wallDescription}` : "",
    "",
  ];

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
          for (const optId of v.optionIds) {
            counts.set(optId, (counts.get(optId) || 0) + 1);
          }
        }
        lines.push(`  投票題目：${p.poll.question}（共 ${votes.length} 人投票）`);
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

  return lines.join("\n");
}

function buildFallbackMarkdown(
  payload: TakeawayRequestPayload,
  stats: TakeawayStats
): string {
  const sortedSections = [...payload.sections]
    .sort((a, b) => a.order - b.order)
    .filter((sec) => payload.posts.some((p) => p.sectionId === sec.id));

  const sectionSummaries = sortedSections
    .map((sec) => {
      const secPosts = payload.posts.filter((p) => p.sectionId === sec.id);
      const bullets = secPosts
        .slice(0, 6)
        .map((p) => {
          const title = p.title || p.body.slice(0, 35);
          const snippet = p.body ? ` — ${p.body.slice(0, 90)}${p.body.length > 90 ? "…" : ""}` : "";
          return `- **${title}**（${p.authorName}，❤️ ${p.likeCount}）${snippet}`;
        })
        .join("\n");
      return `### ${sec.title}\n${bullets}`;
    })
    .join("\n\n");

  const pollSections = payload.posts
    .filter((p) => p.poll)
    .map((p) => {
      const votes = payload.pollVotesByPost[p.id] || [];
      const counts = new Map<string, number>();
      for (const v of votes) {
        for (const id of v.optionIds) counts.set(id, (counts.get(id) || 0) + 1);
      }
      const rows = p.poll!.options
        .map((opt) => `- ${opt.label}：**${counts.get(opt.id) || 0} 票**`)
        .join("\n");
      return `**${p.poll!.question}**（共 ${votes.length} 位參與投票）\n${rows}`;
    })
    .join("\n\n");

  const resources = payload.posts
    .filter((p) => p.attachment?.url && ["link", "youtube", "gdrive", "web_search"].includes(p.attachment.type))
    .map((p) => `- [${p.attachment?.title || p.title || p.attachment!.url}](${p.attachment!.url})（${p.authorName} 分享）`)
    .join("\n");

  return `# ${payload.wallTitle} — 課後精華 Takeaway

> 本摘要由 Wallplus 自動彙整（尚未設定 \`GEMINI_API_KEY\`，目前使用結構化模板生成；設定金鑰後將由 Gemini AI 產出更深度的歸納分析）。

## 1. 本堂課互動概況
本次課程共有 **${stats.participantCount} 位學員**參與互動，累計產出 **${stats.postCount} 則貼文**、**${stats.commentCount} 則留言討論**、**${stats.reactionCount} 次按讚共鳴**與 **${stats.pollVoteCount} 筆投票回應**。

## 2. 各區段重點脈絡
${sectionSummaries || "（尚無公開區段貼文）"}

${pollSections ? `## 3. 課堂投票結果\n${pollSections}\n` : ""}
## ${pollSections ? "4" : "3"}. 人氣亮點觀點
${stats.topPosts
  .map((tp, idx) => `${idx + 1}. **${tp.title}**（${tp.authorName}｜❤️ ${tp.likeCount}｜💬 ${tp.commentCount}）`)
  .join("\n") || "（尚無亮點貼文）"}

${resources ? `## ${pollSections ? "5" : "4"}. 課堂延伸資源清單\n${resources}\n` : ""}
## 課後行動建議（Action Items）
- 回顧今日各步驟中獲得最多共鳴的 2～3 個觀點，挑選 1 項於本週實際應用到工作中。
- 保存本頁 Takeaway（可點擊右上角「匯出 PDF」或「下載 Markdown」），方便後續複習與團隊分享。
`;
}

export async function POST(req: NextRequest) {
  try {
    const payload = (await req.json()) as TakeawayRequestPayload;
    if (!payload.wallTitle) {
      return NextResponse.json({ error: "缺少課程牆資料" }, { status: 400 });
    }

    const stats = computeStats(payload);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      const markdown = buildFallbackMarkdown(payload, stats);
      return NextResponse.json({
        markdown,
        stats,
        generatedByModel: "template-fallback (未設定 GEMINI_API_KEY)",
      });
    }

    const transcript = buildCourseTranscript(payload);
    const client = new GoogleGenAI({ apiKey });

    const systemInstruction = `你是 Wallplus 專業教學助理，負責在課程「下課」後，為講師與學員撰寫一份高質感、結構清晰、溫暖且具啟發性的【課後互動總結與 Takeaway】（使用繁體中文 Markdown）。

請嚴格遵守以下格式與原則：
1. 忠實根據提供的課堂區段、貼文標題、內文、留言與投票統計進行歸納，切勿憑空杜撰不存在的發言。
2. 結構包含：
   - # {課程名稱} — 課後精華 Takeaway
   - ## 一、本堂課核心洞察（3～5 句精煉總結整堂課的共識與氛圍）
   - ## 二、各區段學習脈絡與重點整理（依區段條列學員的精彩觀點與討論共識，適時引用學員暱稱與亮點）
   - ## 三、課堂投票與數據亮點（若有投票則整理趨勢，並點出最受歡迎的討論話題）
   - ## 四、課堂延伸資源清單（若有連結或 YouTube 等網址則整理成 Markdown 連結清單；若無則省略此節）
   - ## 五、帶回家的行動建議（Takeaway & Action Items，給學員 3 個具體可執行的課後小步驟）
3. 語氣親切專業、重點條列清楚，適合學員直接匯出 PDF 收藏複習。`;

    const promptInput = `以下是本堂課的互動紀錄與統計數據（參與人數：${stats.participantCount}，貼文數：${stats.postCount}，留言數：${stats.commentCount}，按讚數：${stats.reactionCount}）：\n\n${transcript}`;

    // Try current Gemini models in priority order for classroom resilience against transient 503 spikes
    const candidateModels = [
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
      "gemini-4-argon",
    ] as const;

    let markdown = "";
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
          markdown = interaction.output_text.trim();
          usedModel = model;
          break;
        }
      } catch (err) {
        lastErr = err;
        console.warn(`Takeaway model ${model} failed, trying fallback:`, err);
      }
    }

    if (!markdown) {
      console.error("All Gemini models failed, using structured fallback:", lastErr);
      markdown = buildFallbackMarkdown(payload, stats);
      usedModel = "template-fallback (AI 暫時忙碌)";
    }

    return NextResponse.json({
      markdown,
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
