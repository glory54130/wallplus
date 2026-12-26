"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type {
  LiveActivity,
  Participant,
  Post,
  Section,
  TakeawayDoc,
  TakeawayStats,
  Wall,
} from "@/types/wallplus";
import { getWallService } from "@/lib/data/wall-service";
import { getAuthHeaders } from "@/lib/client-auth-header";
import { downloadTextFile } from "@/lib/utils";
import { exportInstructorExcelReport } from "@/lib/excel-export";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface TakeawayDrawerModalProps {
  open: boolean;
  onClose: () => void;
  wall: Wall;
  sections: Section[];
  posts: Post[];
  activities?: LiveActivity[];
  participants?: Participant[];
  participantCount: number;
}

export function TakeawayDrawerModal({
  open,
  onClose,
  wall,
  sections,
  posts,
  activities = [],
  participants = [],
  participantCount,
}: TakeawayDrawerModalProps) {
  const svc = getWallService();
  const [draftDoc, setDraftDoc] = useState<TakeawayDoc | null>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const hasDraftRef = useRef(false);
  const [markdown, setMarkdown] = useState("");
  const [instructorMarkdown, setInstructorMarkdown] = useState("");
  const [includeInstructorInsights, setIncludeInstructorInsights] = useState(false);
  const [stats, setStats] = useState<TakeawayStats | null>(null);
  const [modelName, setModelName] = useState("");
  const [tab, setTab] = useState<"preview" | "edit" | "instructor">("preview");
  const [generating, setGenerating] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [draftSavedTip, setDraftSavedTip] = useState(false);
  const [error, setError] = useState("");
  const [justPublished, setJustPublished] = useState(false);

  useEffect(() => {
    if (!open) {
      hasDraftRef.current = false;
      return;
    }
    setJustPublished(false);
    setDraftSavedTip(false);
    return svc.subscribeTakeaway(wall.id, "draft", (doc) => {
      setDraftDoc(doc);
      if (doc) {
        const isFirst = !hasDraftRef.current;
        hasDraftRef.current = true;
        setHasDraft(true);
        setMarkdown((prev) => (isFirst ? doc.markdown : prev || doc.markdown));
        setInstructorMarkdown((prev) =>
          isFirst
            ? doc.instructorMarkdown || ""
            : prev || doc.instructorMarkdown || ""
        );
        setIncludeInstructorInsights(Boolean(doc.includeInstructorInsights));
        setStats(doc.stats);
        setModelName(doc.generatedByModel);
      }
    });
  }, [open, svc, wall.id]);

  if (!open) return null;

  const handleExportExcel = async () => {
    if (exportingExcel) return;
    setExportingExcel(true);
    setError("");
    try {
      const postIds = posts.map((p) => p.id);
      const activityIds = activities.map((a) => a.id);
      const [commentsByPost, activityResponsesById, danmakuMessages] =
        await Promise.all([
          svc.getAllCommentsForWall(wall.id, postIds),
          svc.getAllActivityResponsesForWall(wall.id, activityIds),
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
        danmakuMessages,
        aiStudentMarkdown: markdown,
        aiInstructorMarkdown: instructorMarkdown,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "匯出 Excel 失敗");
    } finally {
      setExportingExcel(false);
    }
  };

  const handleGenerate = async (lockWallFirst = true) => {
    setError("");
    setGenerating(true);
    try {
      if (lockWallFirst && wall.status !== "dismissed") {
        await svc.setWallStatus(wall.id, "dismissed");
      }

      const postIds = posts.map((p) => p.id);
      const activityIds = activities.map((a) => a.id);
      const [
        commentsByPost,
        pollVotesByPost,
        activityResponsesById,
        danmakuMessages,
      ] = await Promise.all([
        svc.getAllCommentsForWall(wall.id, postIds),
        svc.getAllPollVotesForWall(wall.id, postIds),
        svc.getAllActivityResponsesForWall(wall.id, activityIds),
        svc.getAllDanmakuForWall(wall.id),
      ]);

      const authHeaders = await getAuthHeaders();
      const res = await fetch("/api/takeaway", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          wallTitle: wall.title,
          wallDescription: wall.description,
          sections,
          posts,
          commentsByPost,
          pollVotesByPost,
          activities,
          activityResponsesById,
          danmakuMessages,
          participantCount,
        }),
      });

      const data = (await res.json()) as {
        markdown?: string;
        instructorMarkdown?: string;
        stats?: TakeawayStats;
        generatedByModel?: string;
        error?: string;
      };

      if (!res.ok || !data.markdown || !data.stats) {
        throw new Error(data.error || "無法生成課後 Takeaway");
      }

      const now = Date.now();
      const nextDraft: TakeawayDoc = {
        wallId: wall.id,
        wallTitle: wall.title,
        status: "draft",
        markdown: data.markdown,
        instructorMarkdown: data.instructorMarkdown || "",
        includeInstructorInsights: false,
        stats: data.stats,
        generatedByModel: data.generatedByModel || "gemini-4-hydrogen",
        generatedAt: now,
        updatedAt: now,
      };

      await svc.saveTakeawayDraft(wall.id, nextDraft);
      setHasDraft(true);
      setMarkdown(data.markdown);
      setInstructorMarkdown(data.instructorMarkdown || "");
      setIncludeInstructorInsights(false);
      setStats(data.stats);
      setModelName(nextDraft.generatedByModel);
      setTab("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失敗，請稍後再試");
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraftOnly = async () => {
    if (!stats || !markdown.trim()) return;
    setError("");
    setDraftSavedTip(false);
    try {
      await svc.saveTakeawayDraft(wall.id, {
        wallId: wall.id,
        wallTitle: wall.title,
        status: "draft",
        markdown,
        instructorMarkdown: instructorMarkdown || undefined,
        includeInstructorInsights,
        stats,
        generatedByModel: modelName || "gemini-4-hydrogen",
        generatedAt: draftDoc?.generatedAt || Date.now(),
        updatedAt: Date.now(),
      });
      setDraftSavedTip(true);
      window.setTimeout(() => setDraftSavedTip(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存草稿失敗，請稍後再試");
    }
  };

  const handlePublish = async () => {
    if (!stats || !markdown.trim()) return;
    setPublishing(true);
    setError("");
    try {
      const now = Date.now();
      // Keep private instructorMarkdown strictly on draft unless instructor explicitly opts in!
      const publishedMarkdown =
        includeInstructorInsights && instructorMarkdown.trim()
          ? `${markdown.trim()}\n\n---\n\n${instructorMarkdown.trim()}`
          : markdown.trim();

      await svc.saveTakeawayDraft(wall.id, {
        wallId: wall.id,
        wallTitle: wall.title,
        status: "draft",
        markdown,
        instructorMarkdown: instructorMarkdown || undefined,
        includeInstructorInsights,
        stats,
        generatedByModel: modelName || "gemini-4-hydrogen",
        generatedAt: draftDoc?.generatedAt || now,
        updatedAt: now,
      });

      await svc.publishTakeaway(wall.id, {
        wallId: wall.id,
        wallTitle: wall.title,
        status: "published",
        markdown: publishedMarkdown,
        includeInstructorInsights,
        stats,
        generatedByModel: modelName || "gemini-4-hydrogen",
        generatedAt: draftDoc?.generatedAt || now,
        updatedAt: now,
      });
      setJustPublished(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "發佈失敗");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[92vh] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">「下課」全融合 AI Takeaway</h2>
              <p className="text-xs text-slate-300">
                自動融合全班共創作品、即時截圖互動統計與彈幕提問；講師可預覽微調並自選是否公開教學建議
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!hasDraft && !generating ? (
            <div className="mx-auto max-w-lg py-10 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-100 text-amber-600">
                <Sparkles className="h-8 w-8" />
              </div>
              <h3 className="mt-4 text-xl font-extrabold text-slate-900">
                準備結束《{wall.title}》了嗎？
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                按下開始後，系統將鎖定本牆面為課後唯讀狀態，並自動彙整今日所有的
                <strong>分區共創貼文、即時截圖互動統計與課堂彈幕</strong>，分別生成「學員版課後
                Takeaway」與「講師專屬教學洞察」供您預覽與微調。
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center sm:grid-cols-4">
                <div>
                  <p className="text-xs text-slate-500">公開區段</p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {sections.filter((s) => s.visibility !== "hidden").length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">共創貼文</p>
                  <p className="mt-1 text-xl font-extrabold text-indigo-600">
                    {posts.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">即時互動題</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-600">
                    {activities.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">參與學員</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600">
                    {participantCount}
                  </p>
                </div>
              </div>

              {error && (
                <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-600">
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleGenerate(true)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
                >
                  <GraduationCap className="h-5 w-5" />
                  執行「下課」並生成講師全班 AI 總結
                </button>
                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 text-sm font-extrabold text-emerald-800 shadow-sm transition hover:bg-emerald-100 disabled:opacity-50"
                >
                  {exportingExcel ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  直接匯出全班 Excel 報表（.xlsx）
                </button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                💡 學員版 Takeaway 僅呈現「個人得分、排名與個人互動紀錄」；想看他人檔案可隨時回互動牆下載。完整全班數據與 Excel 報表僅講師專屬。
              </p>
            </div>
          ) : generating ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
              <p className="mt-4 text-base font-bold text-slate-800">
                正在彙整全班貼文、即時截圖互動統計與彈幕提問...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                草稿與講師專屬洞察僅講師本人可見，學員尚未看到
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {justPublished && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2.5 text-emerald-800">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    <div>
                      <p className="text-sm font-bold">
                        Takeaway 已正式發佈給全體學員！
                      </p>
                      <p className="text-xs text-emerald-700">
                        學員畫面頂部已即時出現領取按鈕，並可匯出 PDF 或 Markdown 帶回家。
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/wall/${wall.id}/takeaway`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    開啟學員 Takeaway 頁面
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* Stats strip */}
              {stats && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">參與學員</p>
                    <p className="text-lg font-extrabold text-slate-900">
                      {stats.participantCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">共創貼文</p>
                    <p className="text-lg font-extrabold text-indigo-600">
                      {stats.postCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">互動題數</p>
                    <p className="text-lg font-extrabold text-amber-600">
                      {stats.activityCount || 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">作答人次</p>
                    <p className="text-lg font-extrabold text-emerald-600">
                      {stats.pollVoteCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">彈幕提問</p>
                    <p className="text-lg font-extrabold text-sky-600">
                      {stats.danmakuCount || 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                    <p className="text-[11px] text-slate-500">留言讚數</p>
                    <p className="text-lg font-extrabold text-rose-500">
                      {stats.commentCount + stats.reactionCount}
                    </p>
                  </div>
                </div>
              )}

              {/* Toolbar: Student Preview / Edit / Instructor Private Insights */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setTab("preview")}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      tab === "preview"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    學員版預覽
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("edit")}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      tab === "edit"
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    編輯學員版
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("instructor")}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      tab === "instructor"
                        ? "bg-white text-amber-700 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    講師教學洞察
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                    引擎：{modelName}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleGenerate(false)}
                    className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    重新生成草稿
                  </button>
                </div>
              </div>

              {error && (
                <p className="rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-600">
                  {error}
                </p>
              )}

              {/* Content Panel */}
              {tab === "preview" && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-inner">
                  <MarkdownRenderer markdown={markdown} />
                </div>
              )}

              {tab === "edit" && (
                <textarea
                  rows={16}
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                />
              )}

              {tab === "instructor" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    <span>
                      🔒 <strong>講師專屬分析</strong>：預設僅存在草稿給您內部參考，不會顯示在學員版頁面。
                    </span>
                    <label className="flex cursor-pointer items-center gap-1.5 font-bold">
                      <input
                        type="checkbox"
                        checked={includeInstructorInsights}
                        onChange={(e) => setIncludeInstructorInsights(e.target.checked)}
                        className="h-4 w-4 accent-amber-600"
                      />
                      發佈時一併公開給學員
                    </label>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-inner">
                    {instructorMarkdown ? (
                      <MarkdownRenderer markdown={instructorMarkdown} />
                    ) : (
                      <p className="py-6 text-center text-xs text-slate-400">
                        本次草稿尚未產生講師專屬洞察，可點右上角「重新生成草稿」。
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {hasDraft && !generating && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingExcel}
                onClick={handleExportExcel}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                {exportingExcel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                匯出全班 Excel（.xlsx）
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `${wall.title}-講師全班總結.md`,
                    instructorMarkdown
                      ? `${markdown}\n\n---\n\n${instructorMarkdown}`
                      : markdown
                  )
                }
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                下載 Markdown
              </button>
            </div>

            <div className="flex items-center gap-2">
              {draftSavedTip && (
                <span className="text-xs font-bold text-emerald-600">✓ 已儲存草稿</span>
              )}
              <button
                type="button"
                onClick={handleSaveDraftOnly}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                暫存草稿
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {publishing
                  ? "發佈中..."
                  : wall.takeawayStatus === "published"
                    ? "更新已發佈的 Takeaway"
                    : "確認發佈 Takeaway 給學員"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
