"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  CopyPlus,
  ExternalLink,
  GraduationCap,
  Layers,
  LogIn,
  Pencil,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CopyrightFooter } from "@/components/CopyrightFooter";
import { QrShareModal } from "@/components/QrShareModal";
import { useAuth } from "@/lib/auth-context";
import { getWallService } from "@/lib/data/wall-service";
import { formatDateTime, getWallTheme } from "@/lib/utils";
import {
  ADMIN_EMAIL,
  WALL_THEMES,
  type Section,
  type SectionVisibility,
  type Wall,
} from "@/types/wallplus";

interface DraftSectionRow {
  id?: string;
  title: string;
  description: string;
  visibility: SectionVisibility;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, loading, isDemoMode, authError, signInAsInstructor, clearError } =
    useAuth();
  const [walls, setWalls] = useState<Wall[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [editingWall, setEditingWall] = useState<Wall | null>(null);
  const [originalSectionIds, setOriginalSectionIds] = useState<string[]>([]);
  const [loadingEditSections, setLoadingEditSections] = useState(false);
  const [qrWall, setQrWall] = useState<Wall | null>(null);
  const [copiedWallId, setCopiedWallId] = useState<string | null>(null);
  const [upgradingWallId, setUpgradingWallId] = useState<string | null>(null);

  // Duplicate wall modal state
  const [duplicateSource, setDuplicateSource] = useState<Wall | null>(null);
  const [dupTitle, setDupTitle] = useState("");
  const [dupCopyPosts, setDupCopyPosts] = useState<"none" | "instructor_only" | "all">("none");
  const [dupCopyComments, setDupCopyComments] = useState(false);
  const [dupResetProgress, setDupResetProgress] = useState(true);
  const [duplicating, setDuplicating] = useState(false);

  // Create / Edit form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [themeId, setThemeId] = useState(WALL_THEMES[0].id);
  const defaultSections = (): DraftSectionRow[] => [
    { title: "課前暖身與自我介紹", description: "", visibility: "open" },
    { title: "核心主題探索與提問", description: "", visibility: "hidden" },
    { title: "實作成果分享", description: "", visibility: "hidden" },
    { title: "今日收穫與課後行動", description: "", visibility: "hidden" },
  ];
  const [draftSections, setDraftSections] = useState<DraftSectionRow[]>(defaultSections);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const svc = getWallService();
    return svc.subscribeWalls(setWalls);
  }, []);

  const openCreateModal = () => {
    setEditingWall(null);
    setOriginalSectionIds([]);
    setTitle("");
    setDescription("");
    setThemeId(WALL_THEMES[0].id);
    setDraftSections(defaultSections());
    setShowCreate(true);
  };

  const openEditModal = (wall: Wall) => {
    setEditingWall(wall);
    setTitle(wall.title);
    setDescription(wall.description || "");
    setThemeId(wall.themeId || WALL_THEMES[0].id);
    setDraftSections([]);
    setLoadingEditSections(true);
    setShowCreate(true);

    const svc = getWallService();
    let unsub: (() => void) | null = null;
    unsub = svc.subscribeSections(wall.id, true, (secs: Section[]) => {
      const sorted = [...secs].sort((a, b) => a.order - b.order);
      setOriginalSectionIds(sorted.map((s) => s.id));
      setDraftSections(
        sorted.map((s) => ({
          id: s.id,
          title: s.title,
          description: s.description,
          visibility: s.visibility,
        }))
      );
      setLoadingEditSections(false);
      if (unsub) {
        unsub();
        unsub = null;
      }
    });
  };

  const handleSaveWall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const svc = getWallService();
      const validSections = draftSections.filter((s) => s.title.trim());

      if (editingWall) {
        await svc.updateWall(editingWall.id, {
          title: title.trim(),
          description: description.trim(),
          themeId,
        });

        const keptIds = new Set(
          validSections.map((s) => s.id).filter(Boolean) as string[]
        );

        // Delete removed sections
        for (const oldId of originalSectionIds) {
          if (!keptIds.has(oldId)) {
            await svc.deleteSection(editingWall.id, oldId);
          }
        }

        // Update existing & create newly added sections with exact order
        for (let idx = 0; idx < validSections.length; idx++) {
          const row = validSections[idx];
          if (row.id) {
            await svc.updateSection(editingWall.id, row.id, {
              title: row.title.trim(),
              description: row.description.trim(),
              visibility: row.visibility,
              order: idx,
            });
          } else {
            await svc.createSection(editingWall.id, {
              title: row.title.trim(),
              description: row.description.trim(),
              visibility: row.visibility,
              order: idx,
            });
          }
        }

        setShowCreate(false);
        setEditingWall(null);
      } else {
        const created = await svc.createWall({
          title: title.trim(),
          description: description.trim(),
          themeId,
          ownerEmail: ADMIN_EMAIL,
          initialSections: validSections.length > 0 ? validSections : undefined,
        });
        setShowCreate(false);
        setTitle("");
        setDescription("");
        router.push(`/wall/${created.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const moveDraftSection = (idx: number, direction: "up" | "down") => {
    setDraftSections((prev) => {
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const openDuplicateModal = (wall: Wall) => {
    setDuplicateSource(wall);
    setDupTitle(`${wall.title}（複製）`);
    setDupCopyPosts("none");
    setDupCopyComments(false);
    setDupResetProgress(true);
  };

  const handleDuplicateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!duplicateSource || !dupTitle.trim()) return;
    setDuplicating(true);
    try {
      const svc = getWallService();
      const created = await svc.duplicateWall({
        sourceWallId: duplicateSource.id,
        newTitle: dupTitle.trim(),
        copyPosts: dupCopyPosts,
        copyComments: dupCopyPosts !== "none" && dupCopyComments,
        resetSectionProgress: dupResetProgress,
      });
      setDuplicateSource(null);
      router.push(`/wall/${created.id}`);
    } finally {
      setDuplicating(false);
    }
  };

  const handleDeleteWall = async (wall: Wall) => {
    if (!confirm(`確定要刪除課程牆「${wall.title}」嗎？此動作無法復原。`)) return;
    const svc = getWallService();
    await svc.deleteWall(wall.id);
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-10">
        {loading ? (
          <div className="py-24 text-center text-slate-400">載入帳號狀態中...</div>
        ) : !user?.isInstructor ? (
          <div className="mx-auto mt-12 max-w-md rounded-3xl border border-white/10 bg-slate-900/90 p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
              <ShieldCheck className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-2xl font-bold">Wallplus 講師管理後台</h1>
            <p className="mt-2 text-sm text-slate-400">
              此後台僅限授權講師登入管理。登入後即可建立課程牆、控制隱藏區段與發佈課後 Takeaway。
            </p>

            {authError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 p-3 text-left text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">{authError}</div>
                <button type="button" onClick={clearError}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => signInAsInstructor()}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              <LogIn className="h-4 w-4" />
              {isDemoMode
                ? "進入本機展示後台（尚未連線 Firebase）"
                : "使用 Google 帳號登入講師後台"}
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Wallplus 講師管理控制台
                </div>
                <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
                  我的課程互動牆
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  事前編排各步驟區段並先設為「隱藏」，上課時再一鍵逐步開放給學員。
                </p>
              </div>

              <button
                type="button"
                onClick={openCreateModal}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110"
              >
                <Plus className="h-5 w-5" />
                建立新課程牆
              </button>
            </div>

            {/* Walls Grid */}
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {walls.map((wall) => {
                const theme = getWallTheme(wall.themeId);
                return (
                  <div
                    key={wall.id}
                    className="group flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-900/90 shadow-lg transition hover:border-indigo-400/40"
                  >
                    <div
                      className={`relative h-28 p-5 ${theme.bgClass} border-b border-white/10 bg-cover bg-center`}
                      style={
                        theme.imageUrl
                          ? {
                              backgroundImage: `linear-gradient(${
                                theme.isLight
                                  ? "rgba(255,255,255,0.28), rgba(255,255,255,0.28)"
                                  : "rgba(15,23,42,0.35), rgba(15,23,42,0.35)"
                              }), url(${theme.imageUrl})`,
                            }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            wall.status === "dismissed"
                              ? theme.isLight
                                ? "bg-amber-200/90 text-amber-900 border border-amber-400/50"
                                : "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                              : theme.isLight
                              ? "bg-emerald-200/90 text-emerald-900 border border-emerald-400/50"
                              : "bg-emerald-500/25 text-emerald-200 border border-emerald-400/40"
                          }`}
                        >
                          {wall.status === "dismissed" ? "已下課封存" : "上課進行中"}
                        </span>

                        {wall.takeawayStatus === "published" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm ${
                              theme.isLight
                                ? "bg-white/80 text-slate-800 shadow-sm"
                                : "bg-white/15 text-white"
                            }`}
                          >
                            <GraduationCap className="h-3 w-3" />
                            Takeaway 已發佈
                          </span>
                        )}
                      </div>
                      <h2
                        className={`mt-3 line-clamp-2 text-lg font-bold ${
                          theme.isLight ? "text-slate-900" : "text-white drop-shadow"
                        }`}
                      >
                        {wall.title}
                      </h2>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <p className="line-clamp-2 text-sm text-slate-400">
                          {wall.description || "尚無課程簡介"}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5">
                          <span className="truncate font-mono text-xs text-indigo-200">
                            代碼：{wall.id}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {wall.id.length > 8 && (
                              <button
                                type="button"
                                disabled={upgradingWallId === wall.id}
                                onClick={async () => {
                                  if (
                                    !confirm(
                                      `要將「${wall.title}」的長代碼升級成 6 碼短代碼嗎？（所有區段與貼文都會保留）`
                                    )
                                  ) {
                                    return;
                                  }
                                  setUpgradingWallId(wall.id);
                                  try {
                                    const svc = getWallService();
                                    await svc.upgradeWallToShortCode(wall.id);
                                  } finally {
                                    setUpgradingWallId(null);
                                  }
                                }}
                                className="rounded-md bg-indigo-500/30 px-2 py-0.5 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/50 disabled:opacity-50"
                                title="將舊的長代碼無痛轉為 6 碼短代碼"
                              >
                                {upgradingWallId === wall.id ? "轉換中..." : "轉 6 碼"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(wall.id);
                                  setCopiedWallId(wall.id);
                                  setTimeout(() => setCopiedWallId(null), 1800);
                                } catch {
                                  // ignore
                                }
                              }}
                              className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-white/20"
                            >
                              {copiedWallId === wall.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-300" />
                                  已複製
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  複製
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                        {wall.shortUrl && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5">
                            <span className="truncate font-mono text-xs font-bold text-emerald-200">
                              🔗 {wall.shortUrl.replace(/^https?:\/\//i, "")}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(wall.shortUrl!);
                                  setCopiedWallId(`${wall.id}:short`);
                                  setTimeout(() => setCopiedWallId(null), 1800);
                                } catch {
                                  // ignore
                                }
                              }}
                              className="shrink-0 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/35"
                            >
                              {copiedWallId === `${wall.id}:short` ? "已複製" : "複製短網址"}
                            </button>
                          </div>
                        )}
                        <p className="mt-2.5 text-xs text-slate-500">
                          最後更新：{formatDateTime(wall.updatedAt)}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center gap-2">
                        <Link
                          href={`/wall/${wall.id}`}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          進入互動牆
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditModal(wall)}
                          className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 transition hover:bg-indigo-500/25 hover:text-indigo-200"
                          title="編輯課程名稱、主題與區段"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDuplicateModal(wall)}
                          className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 transition hover:bg-emerald-500/25 hover:text-emerald-200"
                          title="複製此互動牆作為新課程"
                        >
                          <CopyPlus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrWall(wall)}
                          className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-200 transition hover:bg-white/15"
                          title="顯示課堂 QR Code"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        {wall.takeawayStatus === "published" && (
                          <Link
                            href={`/wall/${wall.id}/takeaway`}
                            className="rounded-xl border border-amber-400/30 bg-amber-500/15 p-2 text-amber-200 transition hover:bg-amber-500/25"
                            title="檢視已發佈的 Takeaway"
                          >
                            <GraduationCap className="h-4 w-4" />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteWall(wall)}
                          className="rounded-xl border border-white/10 p-2 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                          title="刪除課程牆"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {walls.length === 0 && (
                <div className="col-span-full rounded-3xl border border-dashed border-white/15 py-16 text-center text-slate-400">
                  <Layers className="mx-auto h-10 w-10 text-slate-600" />
                  <p className="mt-3 text-sm">還沒有任何課程牆，點右上角建立第一堂課吧！</p>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* Create / Edit Wall Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveWall}
            className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[90vh] sm:rounded-3xl"
          >
            {/* Fixed Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold sm:text-xl">
                  {editingWall ? "編輯 Wallplus 課程牆" : "建立新 Wallplus 課程牆"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  {editingWall
                    ? "可隨時修改課程資訊、背景主題，並增刪或調整區段順序。"
                    : "先規劃好這堂課的區段步驟，建議只將第一步設為「開放投稿」，其餘設為「隱藏」。"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setEditingWall(null);
                }}
                className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  課程名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：2026 生成式 AI 實戰工作坊"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  課程簡介（選填）
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="簡短說明這堂課的互動目標"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  牆面背景主題（含精選質感桌布與漸層）
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {WALL_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`rounded-xl p-1 text-center transition ${
                        themeId === t.id
                          ? "ring-2 ring-indigo-600 ring-offset-2"
                          : "opacity-85 hover:opacity-100"
                      }`}
                    >
                      <div
                        className={`h-10 rounded-lg border border-black/10 bg-cover bg-center ${t.bgClass}`}
                        style={
                          t.imageUrl
                            ? { backgroundImage: `url(${t.imageUrl})` }
                            : undefined
                        }
                      />
                      <span className="mt-1 block truncate text-xs font-medium text-slate-700">
                        {t.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700">
                    課堂區段步驟（PPT 逐步呈現設定）
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSections((prev) => [
                        ...prev,
                        {
                          title: "",
                          description: "",
                          visibility: "hidden",
                        },
                      ])
                    }
                    className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    增加區段
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {loadingEditSections ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-400">
                      載入課程區段中...
                    </div>
                  ) : null}
                  {draftSections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          setDraftSections((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, title: e.target.value } : row
                            )
                          )
                        }
                        placeholder="輸入區段名稱（順序編號會自動更新）"
                        className="min-w-[160px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-400"
                      />
                      <select
                        value={sec.visibility}
                        onChange={(e) =>
                          setDraftSections((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    visibility: e.target.value as SectionVisibility,
                                  }
                                : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <option value="open">🟢 開放投稿</option>
                        <option value="hidden">🔒 隱藏（稍後開啟）</option>
                        <option value="locked">🔐 唯讀鎖定</option>
                      </select>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveDraftSection(idx, "up")}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30"
                          title="上移區段"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftSections.length - 1}
                          onClick={() => moveDraftSection(idx, "down")}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30"
                          title="下移區段"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {draftSections.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSections((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Fixed Modal Footer */}
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setEditingWall(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving || loadingEditSections}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
              >
                {saving
                  ? "儲存中..."
                  : editingWall
                  ? "儲存課程變更"
                  : "建立並進入課程牆"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Duplicate Wall Modal */}
      {duplicateSource && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <form
            onSubmit={handleDuplicateSubmit}
            className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:max-h-[90vh] sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                  <CopyPlus className="h-4 w-4" />
                  複製互動牆範本
                </div>
                <h2 className="mt-0.5 text-lg font-bold">
                  複製《{duplicateSource.title}》
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDuplicateSource(null)}
                className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  新課程名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={dupTitle}
                  onChange={(e) => setDupTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  要複製哪些內容？
                </label>
                <div className="mt-2 space-y-2">
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                      dupCopyPosts === "none"
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="copyPosts"
                      checked={dupCopyPosts === "none"}
                      onChange={() => {
                        setDupCopyPosts("none");
                        setDupCopyComments(false);
                      }}
                      className="mt-0.5 accent-indigo-600"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        只複製區段標題與順序（不含貼文）
                      </p>
                      <p className="text-xs text-slate-500">
                        建立一面乾淨的新課程牆，適合新一梯次完全重新互動
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                      dupCopyPosts === "instructor_only"
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="copyPosts"
                      checked={dupCopyPosts === "instructor_only"}
                      onChange={() => setDupCopyPosts("instructor_only")}
                      className="mt-0.5 accent-indigo-600"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        複製區段 ＋ 講師預備的貼文（不含學員貼文）
                      </p>
                      <p className="text-xs text-slate-500">
                        保留老師預先準備的影片、投票題目與範例卡，清空上一班學員內容
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ${
                      dupCopyPosts === "all"
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="copyPosts"
                      checked={dupCopyPosts === "all"}
                      onChange={() => setDupCopyPosts("all")}
                      className="mt-0.5 accent-indigo-600"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        複製區段 ＋ 所有貼文（含講師與學員貼文）
                      </p>
                      <p className="text-xs text-slate-500">
                        保留原牆上所有卡片內容作為新課程參考或延伸
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {dupCopyPosts !== "none" && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={dupCopyComments}
                    onChange={(e) => setDupCopyComments(e.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
                  />
                  連同貼文底下的「留言回覆」一起複製
                </label>
              )}

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={dupResetProgress}
                  onChange={(e) => setDupResetProgress(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
                重設區段進度（只開放第 1 區段，其餘自動設為隱藏，方便新班級逐步開啟）
              </label>
            </div>

            <div className="pb-safe flex justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDuplicateSource(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={duplicating || !dupTitle.trim()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
              >
                <CopyPlus className="h-4 w-4" />
                {duplicating ? "複製中..." : "確認複製（產生新 6 碼牆）"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QR Modal */}
      <QrShareModal
        open={Boolean(qrWall)}
        onClose={() => setQrWall(null)}
        title={qrWall?.title || ""}
        wallCode={qrWall?.id}
        url={qrWall ? `${origin}/wall/${qrWall.id}` : ""}
        shortUrl={qrWall ? walls.find((w) => w.id === qrWall.id)?.shortUrl || qrWall.shortUrl : undefined}
        canCreateShortUrl
        onSaveShortUrl={async (shortUrl) => {
          if (!qrWall) return;
          await getWallService().updateWall(qrWall.id, { shortUrl });
          setQrWall((prev) => (prev ? { ...prev, shortUrl } : null));
        }}
      />
      <CopyrightFooter variant="dark" />
    </div>
  );
}
