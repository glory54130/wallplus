"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { Post, PostSortOrder, Section, SectionVisibility, WallStatus } from "@/types/wallplus";
import { PostCard } from "./PostCard";

interface SectionColumnProps {
  wallId: string;
  wallStatus: WallStatus;
  section: Section;
  index: number;
  totalSections: number;
  posts: Post[];
  postSortOrder?: PostSortOrder;
  isInstructor: boolean;
  isLightBg: boolean;
  isDragOver?: boolean;
  isDraggingSection?: boolean;
  isDraggingPost?: boolean;
  isPostDropTarget?: boolean;
  movableSections?: Section[];
  currentUid?: string;
  currentName?: string;
  onAddPost: (section: Section) => void;
  onEditPost: (post: Post, section: Section) => void;
  onMovePost?: (postId: string, targetSectionId: string) => void;
  onReorderPostsInSection?: (sectionId: string, orderedPostIds: string[]) => void;
  onDragStartPost?: (postId: string) => void;
  onDragEndPost?: () => void;
  onDragOverPostOnSection?: (sectionId: string) => void;
  onDropPostOnSection?: (targetSectionId: string, explicitPostId?: string) => void;
  onUpdateSection: (
    sectionId: string,
    patch: Partial<Pick<Section, "title" | "description" | "visibility">>
  ) => void;
  onDeleteSection: (section: Section) => void;
  onMoveSection?: (sectionId: string, direction: "left" | "right") => void;
  onDragStartSection?: (sectionId: string) => void;
  onDragOverSection?: (sectionId: string) => void;
  onDropOnSection?: (targetSectionId: string) => void;
  onDragEndSection?: () => void;
  onRequireJoin: () => void;
}

export function SectionColumn({
  wallId,
  wallStatus,
  section,
  index,
  totalSections,
  posts,
  postSortOrder = "newest",
  isInstructor,
  isLightBg,
  isDragOver = false,
  isDraggingSection = false,
  isDraggingPost = false,
  isPostDropTarget = false,
  movableSections = [],
  currentUid,
  currentName,
  onAddPost,
  onEditPost,
  onMovePost,
  onReorderPostsInSection,
  onDragStartPost,
  onDragEndPost,
  onDragOverPostOnSection,
  onDropPostOnSection,
  onUpdateSection,
  onDeleteSection,
  onMoveSection,
  onDragStartSection,
  onDragOverSection,
  onDropOnSection,
  onDragEndSection,
  onRequireJoin,
}: SectionColumnProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(section.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const sortedPosts = [...posts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const aHasOrder = typeof a.order === "number";
    const bHasOrder = typeof b.order === "number";
    if (aHasOrder && bHasOrder && a.order !== b.order) {
      return a.order! - b.order!;
    }
    if (aHasOrder !== bHasOrder) {
      // Newly added unordered posts appear at the top in "newest" mode, bottom in "oldest" mode
      if (postSortOrder === "oldest") return aHasOrder ? -1 : 1;
      return aHasOrder ? 1 : -1;
    }
    return postSortOrder === "oldest"
      ? a.createdAt - b.createdAt
      : b.createdAt - a.createdAt;
  });

  const handleMovePostOrder = (postId: string, direction: "up" | "down") => {
    if (!isInstructor || !onReorderPostsInSection) return;
    const idx = sortedPosts.findIndex((p) => p.id === postId);
    if (idx < 0) return;
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sortedPosts.length) return;
    if (sortedPosts[idx].pinned !== sortedPosts[targetIdx].pinned) return;
    const next = [...sortedPosts];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    onReorderPostsInSection(
      section.id,
      next.map((p) => p.id)
    );
  };

  const handleDropPostOnCard = (sourcePostId: string, targetPostId: string) => {
    if (!isInstructor) return;
    const sourceIdx = sortedPosts.findIndex((p) => p.id === sourcePostId);
    const targetIdx = sortedPosts.findIndex((p) => p.id === targetPostId);
    if (sourceIdx >= 0 && targetIdx >= 0 && onReorderPostsInSection) {
      if (sourceIdx === targetIdx) return;
      const next = [...sortedPosts];
      const [moved] = next.splice(sourceIdx, 1);
      next.splice(targetIdx, 0, moved);
      onReorderPostsInSection(
        section.id,
        next.map((p) => p.id)
      );
      return;
    }
    // Source card came from another section -> move it into this section
    onDropPostOnSection?.(section.id, sourcePostId);
  };

  const isHidden = section.visibility === "hidden";
  const isLocked = section.visibility === "locked" || wallStatus === "dismissed";
  const canPost =
    isInstructor || (wallStatus === "active" && section.visibility === "open");

  const saveHeader = () => {
    if (titleDraft.trim()) {
      onUpdateSection(section.id, {
        title: titleDraft.trim(),
      });
    }
    setEditingTitle(false);
  };

  const titleTextColor = isLightBg ? "text-slate-900" : "text-white";

  return (
    <section
      id={`section-${section.id}`}
      onDragOver={(e) => {
        const hasPostType =
          isDraggingPost ||
          e.dataTransfer.types.includes("application/x-wallplus-post");
        if (hasPostType) {
          if (canPost) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            onDragOverPostOnSection?.(section.id);
          }
          return;
        }
        const hasSectionType =
          isDraggingSection ||
          e.dataTransfer.types.includes("application/x-wallplus-section");
        if (!isInstructor || !hasSectionType) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOverSection?.(section.id);
      }}
      onDrop={(e) => {
        const customPostId = e.dataTransfer.getData("application/x-wallplus-post");
        const plain = e.dataTransfer.getData("text/plain");
        const fallbackPostId = plain.startsWith("wallplus-post:")
          ? plain.slice("wallplus-post:".length)
          : "";
        const resolvedPostId = customPostId || fallbackPostId;

        if (isDraggingPost || resolvedPostId) {
          e.preventDefault();
          e.stopPropagation();
          if (canPost) {
            onDropPostOnSection?.(section.id, resolvedPostId || undefined);
          }
          return;
        }
        const hasSectionType =
          isDraggingSection ||
          Boolean(e.dataTransfer.getData("application/x-wallplus-section"));
        if (!isInstructor || !hasSectionType) return;
        e.preventDefault();
        e.stopPropagation();
        onDropOnSection?.(section.id);
      }}
      className={`flex w-[172px] shrink-0 flex-col rounded-xl transition max-[480px]:w-[calc(100vw-24px)] max-[480px]:max-w-[420px] max-[480px]:snap-center ${
        isPostDropTarget
          ? "ring-2 ring-emerald-400 bg-emerald-500/15 p-1"
          : isDragOver
          ? "ring-2 ring-indigo-400 ring-offset-2 ring-offset-transparent"
          : ""
      } ${
        isHidden
          ? isLightBg
            ? "border border-dashed border-slate-400/70 bg-white/45 p-1.5 opacity-85 backdrop-blur-sm max-[480px]:p-2"
            : "border border-dashed border-white/25 bg-black/25 p-1.5 opacity-80 backdrop-blur-sm max-[480px]:p-2"
          : ""
      }`}
    >
      {/* Ultra-clean single-line Padlet-style Section Header (ONLY header drags the section!) */}
      <div
        className="mb-1.5"
        draggable={isInstructor && !editingTitle}
        onDragStart={(e) => {
          if (!isInstructor || editingTitle) return;
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("application/x-wallplus-section", section.id);
          onDragStartSection?.(section.id);
        }}
        onDragEnd={() => onDragEndSection?.()}
      >
        {editingTitle ? (
          <div className="space-y-1.5 rounded-lg border border-indigo-300 bg-white p-2 text-slate-900 shadow-lg">
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveHeader();
                } else if (e.key === "Escape") {
                  setEditingTitle(false);
                }
              }}
              placeholder="區段名稱"
              className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-bold outline-none focus:border-indigo-500"
            />
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => setEditingTitle(false)}
                className="rounded px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
              >
                取消
              </button>
              <button
                type="button"
                onClick={saveHeader}
                className="flex items-center gap-0.5 rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white"
              >
                <Check className="h-3 w-3" />
                儲存
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1 px-0.5">
            <div
              className={`flex min-w-0 flex-1 items-center gap-1.5 ${
                isInstructor ? "cursor-grab active:cursor-grabbing" : ""
              }`}
              title={
                isInstructor
                  ? `${section.title}（按住可拖曳調整順序）`
                  : section.title
              }
            >
              {isInstructor ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextVis: SectionVisibility =
                      section.visibility === "hidden"
                        ? "open"
                        : section.visibility === "open"
                        ? "locked"
                        : "hidden";
                    onUpdateSection(section.id, { visibility: nextVis });
                  }}
                  className={`shrink-0 rounded p-0.5 transition ${
                    isLightBg ? "hover:bg-black/10" : "hover:bg-white/20"
                  } ${
                    isHidden
                      ? isLightBg
                        ? "text-slate-500"
                        : "text-slate-300"
                      : isLocked
                      ? isLightBg
                        ? "text-amber-600"
                        : "text-amber-300"
                      : isLightBg
                      ? "text-emerald-600"
                      : "text-emerald-300"
                  }`}
                  title={`點擊快速切換模式（目前：${
                    isHidden ? "隱藏" : isLocked ? "唯讀鎖定" : "開放投稿"
                  }）`}
                >
                  {isHidden ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : isLocked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : (
                <>
                  {isHidden && (
                    <EyeOff
                      className="h-3.5 w-3.5 shrink-0 text-slate-300"
                      aria-label="隱藏中"
                    />
                  )}
                  {!isHidden && isLocked && (
                    <Lock
                      className="h-3 w-3 shrink-0 text-amber-300"
                      aria-label="唯讀鎖定"
                    />
                  )}
                </>
              )}
              <h3
                className={`truncate text-[13px] font-bold leading-tight drop-shadow-sm max-[480px]:text-[15px] ${titleTextColor}`}
              >
                {section.title}
              </h3>
            </div>

            {/* Compact Instructor ⋮ Action Menu (Padlet-style) */}
            {isInstructor && (
              <div ref={menuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className={`rounded-md p-1 transition ${
                    isLightBg
                      ? "text-slate-600 hover:bg-black/10"
                      : "text-white/75 hover:bg-white/15 hover:text-white"
                  }`}
                  title="區段管理選項"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 top-7 z-30 w-40 rounded-xl border border-slate-200 bg-white p-1.5 text-xs text-slate-700 shadow-2xl">
                    <div className="px-2 py-0.5 text-[10px] font-bold text-slate-400">
                      呈現狀態
                    </div>
                    {(
                      [
                        { val: "open", label: "開放投稿", icon: Eye },
                        { val: "locked", label: "唯讀鎖定", icon: Lock },
                        { val: "hidden", label: "隱藏（備課）", icon: EyeOff },
                      ] as Array<{
                        val: SectionVisibility;
                        label: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = section.visibility === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            onUpdateSection(section.id, { visibility: opt.val });
                            setMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 font-medium transition ${
                            active
                              ? "bg-indigo-50 font-bold text-indigo-700"
                              : "hover:bg-slate-100"
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5" />
                            {opt.label}
                          </span>
                          {active && <Check className="h-3 w-3" />}
                        </button>
                      );
                    })}

                    <div className="my-1 border-t border-slate-100" />

                    {totalSections > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => {
                            onMoveSection?.(section.id, "left");
                            setMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          往左移動
                        </button>
                        <button
                          type="button"
                          disabled={index === totalSections - 1}
                          onClick={() => {
                            onMoveSection?.(section.id, "right");
                            setMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-35"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                          往右移動
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(section.title);
                        setEditingTitle(true);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      重新命名
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDeleteSection(section);
                      }}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      刪除區段
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Responsive "+" Add Button: sleek 24px Padlet bar on desktop/half-screen, comfy 40px button on phones <=480px */}
      {canPost ? (
        <button
          type="button"
          onClick={() => onAddPost(section)}
          className={`mb-2 flex h-6 w-full items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition max-[480px]:mb-2.5 max-[480px]:h-10 max-[480px]:rounded-xl ${
            isLightBg
              ? "bg-black/10 text-slate-700 hover:bg-black/15"
              : "bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm"
          }`}
          title={isHidden ? "預先新增講師範例卡" : "在此區段新增貼文"}
        >
          <Plus className="h-3.5 w-3.5 max-[480px]:h-4 max-[480px]:w-4" />
          <span className="hidden max-[480px]:inline">在此區段新增貼文</span>
        </button>
      ) : (
        <div
          className={`mb-2 flex h-6 items-center justify-center gap-1 rounded-md text-[10px] font-medium max-[480px]:mb-2.5 max-[480px]:h-9 max-[480px]:rounded-xl max-[480px]:text-xs ${
            isLightBg
              ? "bg-black/5 text-slate-500"
              : "bg-black/25 text-white/55"
          }`}
        >
          <Lock className="h-2.5 w-2.5 max-[480px]:h-3 max-[480px]:w-3" />
          {wallStatus === "dismissed" ? "已下課" : "唯讀"}
        </div>
      )}

      {/* Drop hint banner while dragging a post card */}
      {isPostDropTarget && (
        <div className="mb-2 rounded-lg border border-dashed border-emerald-400 bg-emerald-500/20 px-2 py-1 text-center text-[11px] font-bold text-emerald-700 backdrop-blur-sm">
          放開即可移至此區段
        </div>
      )}

      {/* Posts Stack */}
      <div className="wall-scroll flex-1 space-y-2.5 overflow-y-auto pr-0.5 max-h-[calc(100dvh-200px)] max-[480px]:space-y-3 max-[480px]:max-h-[calc(100dvh-235px)]">
        {sortedPosts.map((post, postIdx) => {
          const prevPost = postIdx > 0 ? sortedPosts[postIdx - 1] : null;
          const nextPost =
            postIdx < sortedPosts.length - 1 ? sortedPosts[postIdx + 1] : null;
          const canMoveUp = Boolean(prevPost && prevPost.pinned === post.pinned);
          const canMoveDown = Boolean(nextPost && nextPost.pinned === post.pinned);
          return (
            <PostCard
              key={post.id}
              wallId={wallId}
              wallStatus={wallStatus}
              post={post}
              currentUid={currentUid}
              currentName={currentName}
              isInstructor={isInstructor}
              movableSections={movableSections}
              onEdit={(p) => onEditPost(p, section)}
              onMovePost={onMovePost}
              canMoveUp={canMoveUp}
              canMoveDown={canMoveDown}
              onMovePostOrder={isInstructor ? handleMovePostOrder : undefined}
              onDropPostOnCard={isInstructor ? handleDropPostOnCard : undefined}
              onDragStartPost={onDragStartPost}
              onDragEndPost={onDragEndPost}
              onRequireJoin={onRequireJoin}
            />
          );
        })}
      </div>
    </section>
  );
}
