"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  Loader2,
  Lock,
  MessageSquare,
  Printer,
  QrCode,
  Sparkles,
  Trophy,
  User,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { QrShareModal } from "@/components/QrShareModal";
import { rankParticipants } from "@/components/live/LeaderboardModal";
import { useAuth } from "@/lib/auth-context";
import { getWallService } from "@/lib/data/wall-service";
import { exportInstructorExcelReport } from "@/lib/excel-export";
import { LIVE_ACTIVITY_META, parseZoneAssignedIds } from "@/lib/live-analytics";
import { downloadTextFile, formatDateTime } from "@/lib/utils";
import {
  POINTS_PER_DANMAKU,
  POINTS_PER_POST,
  type DanmakuMessage,
  type LiveActivity,
  type LiveActivityResponse,
  type Participant,
  type Post,
  type Section,
  type TakeawayDoc,
  type Wall,
} from "@/types/wallplus";

export default function PublishedTakeawayPage() {
  const params = useParams<{ wallId: string }>();
  const wallId = params.wallId;
  const { user } = useAuth();
  const svc = useMemo(() => getWallService(), []);

  const isInstructor = Boolean(user?.isInstructor);
  const [viewMode, setViewMode] = useState<"personal" | "instructor">("personal");

  const [wall, setWall] = useState<Wall | null | undefined>(undefined);
  const [takeaway, setTakeaway] = useState<TakeawayDoc | null | undefined>(undefined);
  const [draftTakeaway, setDraftTakeaway] = useState<TakeawayDoc | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activities, setActivities] = useState<LiveActivity[]>([]);
  const [danmaku, setDanmaku] = useState<DanmakuMessage[]>([]);
  const [myActivityResponses, setMyActivityResponses] = useState<
    Record<string, LiveActivityResponse | null>
  >({});

  const [showQr, setShowQr] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Default instructor to instructor full report view once auth resolves
  useEffect(() => {
    if (isInstructor) setViewMode("instructor");
  }, [isInstructor]);

  useEffect(() => {
    const u1 = svc.subscribeWall(wallId, setWall);
    const u2 = svc.subscribeTakeaway(wallId, "published", setTakeaway);
    const u3 = svc.subscribeSections(wallId, isInstructor, setSections);
    const u4 = svc.subscribePosts(wallId, setPosts);
    const u5 = svc.subscribeParticipants(wallId, setParticipants);
    const u6 = svc.subscribeActivities(wallId, setActivities);
    const u7 = svc.subscribeDanmaku(wallId, setDanmaku, 300);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
    };
  }, [svc, wallId, isInstructor]);

  useEffect(() => {
    if (!isInstructor) return;
    return svc.subscribeTakeaway(wallId, "draft", setDraftTakeaway);
  }, [svc, wallId, isInstructor]);

  // Fetch ONLY the current user's own live activity responses
  useEffect(() => {
    if (!user?.uid || activities.length === 0) {
      setMyActivityResponses({});
      return;
    }
    let cancelled = false;
    Promise.all(
      activities.map(async (act) => {
        const r = await svc.getMyActivityResponse(wallId, act.id, user.uid);
        return [act.id, r] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, LiveActivityResponse | null> = {};
        for (const [id, r] of entries) map[id] = r;
        setMyActivityResponses(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [svc, wallId, user?.uid, activities]);

  const ranked = useMemo(() => rankParticipants(participants), [participants]);
  const myRank = useMemo(
    () => (user?.uid ? ranked.find((p) => p.uid === user.uid) || null : null),
    [ranked, user?.uid]
  );

  const sectionTitleById = useMemo(
    () => new Map(sections.map((s) => [s.id, s.title])),
    [sections]
  );

  const myPosts = useMemo(
    () =>
      user?.uid
        ? posts
            .filter((p) => p.authorUid === user.uid)
            .sort((a, b) => a.createdAt - b.createdAt)
        : [],
    [posts, user?.uid]
  );

  const myDanmaku = useMemo(
    () =>
      user?.uid
        ? danmaku
            .filter((m) => m.authorUid === user.uid)
            .sort((a, b) => a.createdAt - b.createdAt)
        : [],
    [danmaku, user?.uid]
  );

  const myAnsweredActivities = useMemo(
    () =>
      activities
        .slice()
        .sort((a, b) => a.createdAt - b.createdAt)
        .filter((act) => Boolean(myActivityResponses[act.id])),
    [activities, myActivityResponses]
  );

  const buildPersonalMarkdown = (): string => {
    const wallTitle = wall?.title || takeaway?.wallTitle || "Wallplus 課程";
    const myName = myRank?.nickname || user?.displayName || "學員";
    const lines: string[] = [
      `# ${wallTitle} — 個人課後學習紀錄（${myName}）`,
      "",
      "## 一、我的成績與排名",
      `- **個人總分**：${myRank?.totalScore ?? 0} 分`,
      `- **全班排名**：${myRank ? `第 ${myRank.rank} 名 / 共 ${ranked.length} 人` : `共 ${ranked.length} 人參與`}`,
      `- **得分明細**：貼文 ${myRank?.postCount || myPosts.length} 次（+${(myRank?.postCount || myPosts.length) * POINTS_PER_POST} 分）、留言 ${myRank?.commentCount || 0} 次、按讚 ${myRank?.likeCount || 0} 次、彈幕 ${myRank?.danmakuCount || myDanmaku.length} 次（+${(myRank?.danmakuCount || myDanmaku.length) * POINTS_PER_DANMAKU} 分）、即時互動 ${myRank?.activityCount || myAnsweredActivities.length} 題（+${myRank?.activityPoints || 0} 分）${(myRank?.bonusPoints || 0) > 0 ? `、老師加分 +${myRank!.bonusPoints} 分` : ""}`,
      "",
      `## 二、我發布的貼文與上傳資料（${myPosts.length} 則）`,
    ];

    if (myPosts.length === 0) {
      lines.push("（本堂課尚無個人貼文紀錄）");
    } else {
      for (const p of myPosts) {
        const secName = sectionTitleById.get(p.sectionId) || "";
        lines.push(`### ${p.title || "（無標題貼文）"}${secName ? `（${secName}）` : ""}`);
        if (p.body) lines.push(p.body);
        if (p.attachment?.url) {
          lines.push(
            `- 附件：${p.attachment.title || p.attachment.fileName || p.attachment.url} (${p.attachment.url})`
          );
        }
        lines.push("");
      }
    }

    lines.push(`## 三、我的即時互動題作答（${myAnsweredActivities.length} 題）`);
    if (myAnsweredActivities.length === 0) {
      lines.push("（尚無即時互動題作答紀錄）");
    } else {
      for (const act of myAnsweredActivities) {
        const r = myActivityResponses[act.id];
        if (!r) continue;
        let dragDropSummary = "";
        if (r.zoneAssignments && Object.keys(r.zoneAssignments).length > 0) {
          const itemLabel = new Map(
            (act.dragDropConfig?.items || []).map((it) => [it.id, it.label])
          );
          const zoneLabel = new Map(
            (act.dragDropConfig?.zones || []).map((z) => [z.id, z.label])
          );
          dragDropSummary = Object.entries(r.zoneAssignments)
            .map(([zoneId, rawVal]) => {
              const itemIds = parseZoneAssignedIds(rawVal);
              if (itemIds.length === 0) return "";
              const labels = itemIds.map((id) => itemLabel.get(id) || id).join("、");
              return `${zoneLabel.get(zoneId) || zoneId}：${labels}`;
            })
            .filter(Boolean)
            .join("；");
        }
        const ans =
          (act.type === "ordering" && r.selectedOptions?.length
            ? r.selectedOptions.join(" → ")
            : r.selectedOptions?.join("、")) ||
          dragDropSummary ||
          r.text ||
          (typeof r.rating === "number" ? `${r.rating} / ${act.ratingMax || 5}` : "") ||
          (r.point ? `圖上位置 (${Math.round(r.point.x * 100)}%, ${Math.round(r.point.y * 100)}%)` : "") ||
          (r.drawingUrl ? `電寫作答 (${r.drawingUrl})` : "");
        lines.push(
          `- **[${LIVE_ACTIVITY_META[act.type].label}] ${act.title}**：${ans}${typeof r.isCorrect === "boolean" ? (r.isCorrect ? " ✅ 正確" : " ❌ 錯誤") : ""}`
        );
      }
    }

    lines.push("");
    lines.push(`## 四、我發送的彈幕提問（${myDanmaku.length} 條）`);
    if (myDanmaku.length === 0) {
      lines.push("（尚無彈幕發送紀錄）");
    } else {
      for (const m of myDanmaku) {
        lines.push(`- ${m.text}（${formatDateTime(m.createdAt)}）`);
      }
    }

    lines.push("");
    lines.push("---");
    lines.push(
      `想查看或下載其他同學的作品與檔案，只要講師未刪除本互動牆，隨時可回到互動牆下載：${typeof window !== "undefined" ? `${window.location.origin}/wall/${wallId}` : ""}`
    );
    return lines.join("\n");
  };

  const handleExportInstructorExcel = async () => {
    if (!wall || exportingExcel) return;
    setExportingExcel(true);
    try {
      const [commentsByPost, activityResponsesById, allDanmaku] =
        await Promise.all([
          svc.getAllCommentsForWall(wall.id, posts.map((p) => p.id)),
          svc.getAllActivityResponsesForWall(wall.id, activities.map((a) => a.id)),
          svc.getAllDanmakuForWall(wall.id),
        ]);
      exportInstructorExcelReport({
        wall,
        sections,
        posts,
        commentsByPost,
        participants,
        activities,
        activityResponsesById,
        danmakuMessages: allDanmaku,
        aiStudentMarkdown: draftTakeaway?.markdown || takeaway?.markdown || "",
        aiInstructorMarkdown: draftTakeaway?.instructorMarkdown || "",
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/wall/${wallId}/takeaway`;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <Navbar compact studentFacing />

      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/wall/${wallId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            回到課程互動牆（瀏覽／下載全班資料）
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {isInstructor && (
              <>
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold shadow-sm">
                  <button
                    type="button"
                    onClick={() => setViewMode("instructor")}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                      viewMode === "instructor"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    講師全班總結
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("personal")}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                      viewMode === "personal"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    學員個人版預覽
                  </button>
                </div>

                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={handleExportInstructorExcel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
                >
                  {exportingExcel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                  )}
                  匯出全班 Excel（.xlsx）
                </button>
              </>
            )}

            {(Boolean(takeaway) || isInstructor) && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${wall?.title || takeaway?.wallTitle || "Wallplus"}-${
                        isInstructor && viewMode === "instructor" ? "講師總結" : "個人Takeaway"
                      }.md`,
                      isInstructor && viewMode === "instructor"
                        ? `${draftTakeaway?.markdown || takeaway?.markdown || ""}${
                            draftTakeaway?.instructorMarkdown
                              ? `\n\n---\n\n${draftTakeaway.instructorMarkdown}`
                              : ""
                          }`
                        : buildPersonalMarkdown()
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  下載 Markdown
                </button>

                <button
                  type="button"
                  onClick={() => setShowQr(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  分享 QR
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500"
                >
                  <Printer className="h-3.5 w-3.5" />
                  匯出 PDF / 列印
                </button>
              </>
            )}
          </div>
        </div>

        {wall === undefined || takeaway === undefined ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-16 text-center text-sm text-slate-400">
            載入課後 Takeaway 中...
          </div>
        ) : takeaway === null && !isInstructor ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-16 text-center">
            <GraduationCap className="mx-auto h-12 w-12 text-slate-300" />
            <h1 className="mt-4 text-xl font-bold text-slate-800">
              講師尚未發佈本堂課的 Takeaway
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              課程結束且講師點選發佈後，您就能在此領取個人得分、排名與個人互動紀錄！
            </p>
          </div>
        ) : isInstructor && viewMode === "instructor" ? (
          /* ================= INSTRUCTOR FULL-CLASS SUMMARY ================= */
          <article className="takeaway-sheet overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 px-8 py-8 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Lock className="h-4 w-4" />
                講師專屬全班總結（僅講師本人可見 · 支援匯出完整 Excel 報表）
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {wall?.title || takeaway?.wallTitle}
              </h1>
              <p className="mt-2 text-xs text-slate-300">
                全部參與者 {ranked.length} 人 · 貼文 {posts.length} 則 · 即時互動題 {activities.length} 題 · 彈幕 {danmaku.length} 條
              </p>
            </div>

            <div className="space-y-8 p-8 sm:p-10">
              {draftTakeaway?.markdown || takeaway?.markdown ? (
                <MarkdownRenderer
                  markdown={draftTakeaway?.markdown || takeaway?.markdown || ""}
                />
              ) : (
                <p className="text-sm text-slate-500">
                  尚未生成 AI 文字總結，可回到互動牆點「下課」生成，或直接點右上角「匯出全班 Excel（.xlsx）」取得所有學員細項。
                </p>
              )}

              {draftTakeaway?.instructorMarkdown && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
                  <MarkdownRenderer markdown={draftTakeaway.instructorMarkdown} />
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-8 py-4 text-center text-xs text-slate-400">
              © 2026 莊惠如 · Wallplus · PolyForm Noncommercial 1.0.0
            </div>
          </article>
        ) : (
          /* ================= STUDENT PERSONAL TAKEAWAY ================= */
          <article className="takeaway-sheet overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
            {/* Personal Score & Rank Banner */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-950 px-8 py-8 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Sparkles className="h-4 w-4" />
                Wallplus 個人課後學習紀錄 Takeaway
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {wall?.title || takeaway?.wallTitle}
              </h1>
              <p className="mt-1.5 text-sm font-semibold text-indigo-200">
                學員：{myRank?.nickname || user?.displayName || "未登入裝置（請先回到互動牆輸入原暱稱）"}
              </p>

              {/* Personal Metrics */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl bg-amber-400/20 px-4 py-3 text-center ring-1 ring-amber-300/40">
                  <p className="text-[11px] font-semibold text-amber-200">我的總分</p>
                  <p className="mt-1 flex items-center justify-center gap-1 text-2xl font-black text-amber-300">
                    <Award className="h-5 w-5" />
                    {myRank?.totalScore ?? 0}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-4 py-3 text-center">
                  <p className="text-[11px] text-slate-300">全班排名</p>
                  <p className="mt-1 flex items-center justify-center gap-1 text-2xl font-black text-white">
                    <Trophy className="h-5 w-5 text-amber-300" />
                    {myRank ? `第 ${myRank.rank} 名` : "—"}
                  </p>
                  <p className="text-[10px] text-slate-300">
                    全部參與者 {ranked.length} 人
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-4 py-3 text-center">
                  <p className="text-[11px] text-slate-300">我的貼文 (+10/次)</p>
                  <p className="mt-1 text-2xl font-black text-sky-300">
                    {myPosts.length}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 px-4 py-3 text-center">
                  <p className="text-[11px] text-slate-300">我的彈幕 (+10/次)</p>
                  <p className="mt-1 text-2xl font-black text-emerald-300">
                    {myDanmaku.length}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-8 p-6 sm:p-9">
              {/* Clear Callout: Want classmates' files? Return to the Wall anytime! */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 p-4">
                <div className="flex items-start gap-3">
                  <FolderOpen className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                  <div className="text-xs leading-relaxed text-indigo-950 sm:text-sm">
                    <p className="font-extrabold">
                      想查看或下載其他同學分享的作品與檔案嗎？
                    </p>
                    <p className="text-indigo-800">
                      本頁僅保留您個人的得分、排名與互動紀錄；只要講師未刪除本互動牆，您隨時可以回到互動牆自行瀏覽與下載全班資料！
                    </p>
                  </div>
                </div>
                <Link
                  href={`/wall/${wallId}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-500"
                >
                  回到互動牆下載全班資料
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Section 1: My Posts & Attachments */}
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                  <span className="h-5 w-1.5 rounded-full bg-indigo-500" />
                  我發布的貼文與上傳檔案（{myPosts.length} 則）
                </h2>
                {myPosts.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                    您在本堂課尚無個人貼文紀錄
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myPosts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                            {sectionTitleById.get(p.sectionId) || "區段"}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(p.createdAt)} · ❤️ {p.likeCount}
                          </span>
                        </div>
                        {p.title && (
                          <h3 className="mt-2 text-base font-extrabold text-slate-900">
                            {p.title}
                          </h3>
                        )}
                        {p.body && (
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                            {p.body}
                          </p>
                        )}
                        {p.attachment?.url && (
                          <div className="mt-2.5">
                            <a
                              href={p.attachment.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              {p.attachment.fileName || p.attachment.title || "檢視／下載我的附件"}
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Section 2: My Live Activity Answers */}
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                  <span className="h-5 w-1.5 rounded-full bg-amber-500" />
                  <Zap className="h-4 w-4 text-amber-500" />
                  我的即時互動題作答（{myAnsweredActivities.length} 題）
                </h2>
                {myAnsweredActivities.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                    您在本堂課尚無即時互動題作答紀錄
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myAnsweredActivities.map((act) => {
                      const r = myActivityResponses[act.id]!;
                      return (
                        <div
                          key={act.id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                                  LIVE_ACTIVITY_META[act.type].badgeColor
                                }`}
                              >
                                {LIVE_ACTIVITY_META[act.type].label}
                              </span>
                              <span className="text-sm font-extrabold text-slate-900">
                                {act.title}
                              </span>
                            </div>
                            {typeof r.isCorrect === "boolean" && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                  r.isCorrect
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {r.isCorrect ? "✅ 答對" : "❌ 答錯"}
                              </span>
                            )}
                          </div>

                          <div className="mt-2 text-sm text-slate-700">
                            {r.selectedOptions && r.selectedOptions.length > 0 && (
                              <p>
                                我的{act.type === "ordering" ? "排序" : "選擇"}：
                                <strong>
                                  {act.type === "ordering"
                                    ? r.selectedOptions.join(" → ")
                                    : r.selectedOptions.join("、")}
                                </strong>
                              </p>
                            )}
                            {r.zoneAssignments && Object.keys(r.zoneAssignments).length > 0 && (
                              <div className="space-y-1">
                                <p className="text-xs font-bold text-slate-500">我的圖上拖曳配對：</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {Object.entries(r.zoneAssignments).map(([zoneId, rawVal]) => {
                                    const itemIds = parseZoneAssignedIds(rawVal);
                                    if (itemIds.length === 0) return null;
                                    const zoneLabel =
                                      act.dragDropConfig?.zones.find((z) => z.id === zoneId)?.label ||
                                      zoneId;
                                    const itemLabels = itemIds
                                      .map(
                                        (id) =>
                                          act.dragDropConfig?.items.find((it) => it.id === id)?.label ||
                                          id
                                      )
                                      .join("、");
                                    return (
                                      <span
                                        key={zoneId}
                                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-800"
                                      >
                                        {zoneLabel}：{itemLabels}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {r.text && <p className="whitespace-pre-wrap">我的回答：{r.text}</p>}
                            {typeof r.rating === "number" && (
                              <p>
                                我的評分：<strong>{r.rating} / {act.ratingMax || 5}</strong>
                              </p>
                            )}
                            {r.point && (
                              <p>
                                我的圖上標記位置：({Math.round(r.point.x * 100)}%,{" "}
                                {Math.round(r.point.y * 100)}%)
                              </p>
                            )}
                            {r.drawingUrl && (
                              <img
                                src={r.drawingUrl}
                                alt="我的電寫作答"
                                className="mt-2 max-h-56 rounded-xl border border-slate-200 object-contain"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 3: My Danmaku Messages */}
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                  <span className="h-5 w-1.5 rounded-full bg-sky-500" />
                  <MessageSquare className="h-4 w-4 text-sky-500" />
                  我發送的彈幕與提問（{myDanmaku.length} 條）
                </h2>
                {myDanmaku.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
                    您在本堂課尚無彈幕紀錄
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {myDanmaku.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm"
                      >
                        <span className="text-slate-800">{m.text}</span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatDateTime(m.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-8 py-4 text-center text-xs text-slate-400">
              由 Wallplus 互動教學協作牆產生 · 願你把今天的收穫帶回日常實踐！
              <span className="mt-1 block text-[11px] text-slate-400/80">
                © 2026 莊惠如 · Wallplus · PolyForm Noncommercial 1.0.0
              </span>
            </div>
          </article>
        )}
      </main>

      <QrShareModal
        open={showQr}
        onClose={() => setShowQr(false)}
        title={`${wall?.title || takeaway?.wallTitle || "課後紀錄"} — 個人 Takeaway`}
        subtitle="掃描 QR Code 立即在手機閱讀或收藏個人課後學習紀錄"
        url={shareUrl}
      />
    </div>
  );
}
