"use client";

import * as XLSX from "xlsx";
import {
  POINTS_PER_COMMENT,
  POINTS_PER_DANMAKU,
  POINTS_PER_LIKE,
  POINTS_PER_POST,
  type Comment,
  type DanmakuMessage,
  type LiveActivity,
  type LiveActivityResponse,
  type Participant,
  type Post,
  type Section,
  type Wall,
} from "@/types/wallplus";
import {
  computeActivitySummary,
  getZoneCorrectIds,
  LIVE_ACTIVITY_META,
  parseZoneAssignedIds,
} from "@/lib/live-analytics";

export interface InstructorExcelReportInput {
  wall: Wall;
  sections: Section[];
  posts: Post[];
  commentsByPost: Record<string, Comment[]>;
  participants: Participant[];
  activities: LiveActivity[];
  activityResponsesById: Record<string, LiveActivityResponse[]>;
  danmakuMessages: DanmakuMessage[];
  aiStudentMarkdown?: string;
  aiInstructorMarkdown?: string;
}

function sanitizeFormulaCell<T>(val: T): T {
  if (typeof val === "string" && /^[=+\-@\t\r]/.test(val)) {
    return `'${val}` as T;
  }
  return val;
}

function safeAoaToSheet(rows: Array<Array<string | number | null | undefined>>) {
  const sanitized = rows.map((row) => row.map((cell) => sanitizeFormulaCell(cell)));
  return XLSX.utils.aoa_to_sheet(sanitized);
}

function fmtTime(ts?: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function autoFitCols(rows: Array<Array<string | number | null | undefined>>, minW = 10, maxW = 55) {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, idx) => {
      const text = cell == null ? "" : String(cell);
      // Count CJK characters as ~2 width units
      let len = 0;
      for (const ch of text.split("\n")[0] || "") {
        len += ch.charCodeAt(0) > 255 ? 2 : 1;
      }
      widths[idx] = Math.max(widths[idx] || minW, Math.min(maxW, len + 3));
    });
  }
  return widths.map((wch) => ({ wch }));
}

export function exportInstructorExcelReport(input: InstructorExcelReportInput) {
  const {
    wall,
    sections,
    posts,
    commentsByPost,
    participants,
    activities,
    activityResponsesById,
    danmakuMessages,
    aiStudentMarkdown = "",
    aiInstructorMarkdown = "",
  } = input;

  const wb = XLSX.utils.book_new();

  // Compute participant stats combining stored score + live counts
  const sectionNameById = new Map(sections.map((s) => [s.id, s.title]));
  const postCountByUid = new Map<string, number>();
  for (const p of posts) {
    if (p.authorRole === "student") {
      postCountByUid.set(p.authorUid, (postCountByUid.get(p.authorUid) || 0) + 1);
    }
  }
  const dmCountByUid = new Map<string, number>();
  for (const m of danmakuMessages) {
    dmCountByUid.set(m.authorUid, (dmCountByUid.get(m.authorUid) || 0) + 1);
  }
  const respCountByUid = new Map<string, number>();
  let totalResponses = 0;
  let totalAssessed = 0;
  let totalCorrect = 0;
  for (const act of activities) {
    const resps = activityResponsesById[act.id] || [];
    totalResponses += resps.length;
    for (const r of resps) {
      respCountByUid.set(r.uid, (respCountByUid.get(r.uid) || 0) + 1);
      if (typeof r.isCorrect === "boolean") {
        totalAssessed += 1;
        if (r.isCorrect) totalCorrect += 1;
      }
    }
  }

  const totalComments = Object.values(commentsByPost).reduce(
    (sum, list) => sum + list.length,
    0
  );
  const totalLikes = posts.reduce((sum, p) => sum + (p.likeCount || 0), 0);
  const uniqueDmUsers = new Set(danmakuMessages.map((m) => m.authorUid)).size;
  const durationMinutes = Math.max(
    1,
    Math.round(((wall.updatedAt || Date.now()) - wall.createdAt) / 60000)
  );
  const avgResponseRate =
    participants.length > 0 && activities.length > 0
      ? Math.round((totalResponses / (participants.length * activities.length)) * 1000) / 10
      : 0;

  // =========================================================================
  // Sheet 1: 總覽與 AI 分析
  // =========================================================================
  const overviewRows: Array<Array<string | number>> = [
    [`Wallplus 講師課堂總結報表｜${wall.title}`, ""],
    ["", ""],
    ["場次資訊", ""],
    ["課程名稱", wall.title],
    ["課程簡介", wall.description || ""],
    ["課堂代碼", wall.id],
    ["短網址", wall.shortUrl || ""],
    ["建立時間", fmtTime(wall.createdAt)],
    ["最後更新", fmtTime(wall.updatedAt)],
    ["課堂歷時（分鐘）", durationMinutes],
    ["", ""],
    ["互動統計", ""],
    ["全部參與者人數", participants.length],
    ["公開區段數", sections.filter((s) => s.visibility !== "hidden").length],
    ["總貼文數", posts.length],
    ["總留言數", totalComments],
    ["總按讚數", totalLikes],
    ["彈幕總次數", danmakuMessages.length],
    ["曾發送彈幕人數", uniqueDmUsers],
    ["即時互動題數", activities.length],
    ["互動題總作答人次", totalResponses],
    ["平均作答率（%）", `${avgResponseRate}%`],
    ["已判定對錯作答數", totalAssessed],
    ["答對題次", totalCorrect],
    [
      "整體正確率",
      totalAssessed > 0
        ? `${Math.round((totalCorrect / totalAssessed) * 1000) / 10}%`
        : "尚未設定正確答案",
    ],
    ["", ""],
    ["AI 整節課總結（講師存檔）", ""],
    ["課堂互動總結", aiStudentMarkdown || "（尚未生成 AI 總結）"],
    ["講師專屬教學洞察與建議", aiInstructorMarkdown || "（尚未生成講師洞察）"],
  ];
  const wsOverview = safeAoaToSheet(overviewRows);
  wsOverview["!cols"] = [{ wch: 24 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsOverview, "總覽與AI分析");

  // =========================================================================
  // Sheet 2: 學員得分與排名
  // =========================================================================
  const ranked = [...participants]
    .map((p) => {
      const pCount = Math.max(p.postCount || 0, postCountByUid.get(p.uid) || 0);
      const cCount = p.commentCount || 0;
      const lCount = p.likeCount || 0;
      const dCount = Math.max(p.danmakuCount || 0, dmCountByUid.get(p.uid) || 0);
      const actPoints = p.activityPoints || 0;
      const bonus = p.bonusPoints || 0;
      const computedScore =
        pCount * POINTS_PER_POST +
        cCount * POINTS_PER_COMMENT +
        lCount * POINTS_PER_LIKE +
        dCount * POINTS_PER_DANMAKU +
        actPoints +
        bonus;
      const totalScore = Math.max(p.score || 0, computedScore);
      return {
        ...p,
        pCount,
        cCount,
        lCount,
        dCount,
        actPoints,
        bonus,
        totalScore,
        respCount: Math.max(p.activityCount || 0, respCountByUid.get(p.uid) || 0),
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore || a.joinedAt - b.joinedAt);

  const participantHeader = [
    "排名",
    "姓名／暱稱",
    "總分",
    "貼文數 (+10)",
    "留言數 (+10)",
    "按讚數 (+5)",
    "彈幕數 (+10)",
    "即時題作答數",
    "即時互動得分 (+10/+40)",
    "抽籤／搶答／老師加分",
    "加入時間",
    "最後互動時間",
  ];
  const participantRows: Array<Array<string | number>> = [participantHeader];
  let currentRank = 1;
  ranked.forEach((p, idx) => {
    if (idx > 0 && p.totalScore < ranked[idx - 1].totalScore) {
      currentRank = idx + 1;
    }
    participantRows.push([
      currentRank,
      p.nickname,
      p.totalScore,
      p.pCount,
      p.cCount,
      p.lCount,
      p.dCount,
      p.respCount,
      p.actPoints,
      p.bonus,
      fmtTime(p.joinedAt),
      fmtTime(p.lastActiveAt),
    ]);
  });
  const wsParticipants = safeAoaToSheet(participantRows);
  wsParticipants["!cols"] = autoFitCols(participantRows);
  XLSX.utils.book_append_sheet(wb, wsParticipants, "學員得分與排名");

  // =========================================================================
  // Sheet 3: 區段貼文與附件明細
  // =========================================================================
  const postHeader = [
    "區段",
    "作者",
    "身分",
    "標題",
    "內文",
    "附件類型",
    "附件檔名／標題",
    "附件網址",
    "按讚數",
    "留言數",
    "發佈時間",
  ];
  const postRows: Array<Array<string | number>> = [postHeader];
  const orderedPosts = [...posts].sort((a, b) => a.createdAt - b.createdAt);
  for (const p of orderedPosts) {
    postRows.push([
      sectionNameById.get(p.sectionId) || p.sectionId,
      p.authorName,
      p.authorRole === "instructor" ? "講師" : "學員",
      p.title || "",
      p.body || "",
      p.attachment?.type || "",
      p.attachment?.fileName || p.attachment?.title || p.attachment?.placeName || "",
      p.attachment?.url || (p.attachment?.urls ? p.attachment.urls.join("\n") : ""),
      p.likeCount || 0,
      (commentsByPost[p.id] || []).length || p.commentCount || 0,
      fmtTime(p.createdAt),
    ]);
  }
  const wsPosts = safeAoaToSheet(postRows);
  wsPosts["!cols"] = autoFitCols(postRows);
  XLSX.utils.book_append_sheet(wb, wsPosts, "區段貼文與附件");

  // =========================================================================
  // Sheet 4: 即時互動題統計
  // =========================================================================
  const actHeader = [
    "題次",
    "題型",
    "題目標題",
    "補充說明",
    "狀態",
    "選項",
    "正確答案",
    "作答數",
    "作答率",
    "正確率／平均分",
    "截圖網址",
    "建立時間",
  ];
  const actRows: Array<Array<string | number>> = [actHeader];
  const orderedActs = [...activities].sort((a, b) => a.createdAt - b.createdAt);
  orderedActs.forEach((act, idx) => {
    const resps = activityResponsesById[act.id] || [];
    const summary =
      resps.length > 0
        ? computeActivitySummary(act, resps)
        : act.summary || { responseCount: 0, updatedAt: act.updatedAt };
    const rate =
      participants.length > 0
        ? `${Math.round((summary.responseCount / participants.length) * 1000) / 10}%`
        : "";
    const metric =
      typeof summary.correctRate === "number"
        ? `答對率 ${summary.correctRate}%`
        : typeof summary.averageRating === "number"
          ? `平均 ${summary.averageRating} / ${act.ratingMax || 5}`
          : "";
    actRows.push([
      idx + 1,
      LIVE_ACTIVITY_META[act.type].label,
      act.title,
      act.prompt || "",
      act.status,
      act.type === "drag_drop" && act.dragDropConfig
        ? act.dragDropConfig.items.map((it) => it.label).join("、")
        : (act.options || []).join(act.type === "ordering" ? " → " : "、"),
      act.type === "drag_drop" && act.dragDropConfig
        ? act.dragDropConfig.zones
            .filter((z) => getZoneCorrectIds(z).length > 0)
            .map((z) => {
              const names = getZoneCorrectIds(z)
                .map((id) => act.dragDropConfig?.items.find((i) => i.id === id)?.label || id)
                .join("、");
              return `${z.label}=${names}`;
            })
            .join("｜")
        : (act.correctOptions || []).join(act.type === "ordering" ? " → " : "、"),
      summary.responseCount,
      rate,
      metric,
      act.screenshotUrl || "",
      fmtTime(act.createdAt),
    ]);
  });
  const wsActs = safeAoaToSheet(actRows);
  wsActs["!cols"] = autoFitCols(actRows);
  XLSX.utils.book_append_sheet(wb, wsActs, "即時互動題統計");

  // =========================================================================
  // Sheet 5: 互動題逐筆作答明細
  // =========================================================================
  const respHeader = [
    "題次",
    "題型",
    "題目標題",
    "姓名",
    "選項答案",
    "文字答案",
    "評分",
    "圖上點選座標",
    "電寫圖檔網址",
    "正確性",
    "送出時間",
  ];
  const respRows: Array<Array<string | number>> = [respHeader];
  orderedActs.forEach((act, idx) => {
    const resps = [...(activityResponsesById[act.id] || [])].sort(
      (a, b) => a.updatedAt - b.updatedAt
    );
    for (const r of resps) {
      respRows.push([
        idx + 1,
        LIVE_ACTIVITY_META[act.type].label,
        act.title,
        r.authorName,
        act.type === "drag_drop" && act.dragDropConfig && r.zoneAssignments
          ? act.dragDropConfig.zones
              .map((z) => {
                const ids = parseZoneAssignedIds(r.zoneAssignments?.[z.id]);
                const names =
                  ids.length > 0
                    ? ids
                        .map(
                          (id) =>
                            act.dragDropConfig?.items.find((i) => i.id === id)?.label || id
                        )
                        .join("、")
                    : "-";
                return `${z.label}=${names}`;
              })
              .join("｜")
          : (r.selectedOptions || []).join(act.type === "ordering" ? " → " : "、"),
        r.text || "",
        typeof r.rating === "number" ? r.rating : "",
        r.point ? `(${Math.round(r.point.x * 100)}%, ${Math.round(r.point.y * 100)}%)` : "",
        r.drawingUrl || "",
        typeof r.isCorrect === "boolean" ? (r.isCorrect ? "正確" : "錯誤") : "未判定",
        fmtTime(r.updatedAt),
      ]);
    }
  });
  const wsResps = safeAoaToSheet(respRows);
  wsResps["!cols"] = autoFitCols(respRows);
  XLSX.utils.book_append_sheet(wb, wsResps, "作答明細");

  // =========================================================================
  // Sheet 6: 彈幕與提問紀錄
  // =========================================================================
  const dmHeader = ["時間", "姓名", "顯示模式", "內容", "已置頂", "已回答"];
  const dmRows: Array<Array<string | number>> = [dmHeader];
  const orderedDm = [...danmakuMessages].sort((a, b) => a.createdAt - b.createdAt);
  for (const m of orderedDm) {
    dmRows.push([
      fmtTime(m.createdAt),
      m.authorName,
      m.isAnonymous ? "匿名" : "實名",
      m.text,
      m.pinned ? "是" : "",
      m.answered ? "是" : "",
    ]);
  }
  const wsDm = safeAoaToSheet(dmRows);
  wsDm["!cols"] = autoFitCols(dmRows);
  XLSX.utils.book_append_sheet(wb, wsDm, "彈幕紀錄");

  const safeTitle = wall.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
  XLSX.writeFile(wb, `Wallplus課堂報告_${safeTitle}_${wall.id}.xlsx`);
}
