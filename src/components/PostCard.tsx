"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Check,
  Heart,
  MessageCircle,
  Pencil,
  Pin,
  Trash2,
} from "lucide-react";
import type {
  Comment,
  PollVote,
  Post,
  Reaction,
  Section,
  WallStatus,
} from "@/types/wallplus";
import { getWallService } from "@/lib/data/wall-service";
import { formatTime, getCardColorStyle } from "@/lib/utils";
import { AttachmentRenderer } from "./AttachmentRenderer";
import { CommentComposer } from "./CommentComposer";

interface PostCardProps {
  wallId: string;
  wallStatus: WallStatus;
  post: Post;
  currentUid?: string;
  currentName?: string;
  isInstructor: boolean;
  movableSections?: Section[];
  onEdit: (post: Post) => void;
  onMovePost?: (postId: string, targetSectionId: string) => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMovePostOrder?: (postId: string, direction: "up" | "down") => void;
  onDropPostOnCard?: (sourcePostId: string, targetPostId: string) => void;
  onDragStartPost?: (postId: string) => void;
  onDragEndPost?: () => void;
  onRequireJoin: () => void;
}

export function PostCard({
  wallId,
  wallStatus,
  post,
  currentUid,
  currentName,
  isInstructor,
  movableSections = [],
  onEdit,
  onMovePost,
  canMoveUp = false,
  canMoveDown = false,
  onMovePostOrder,
  onDropPostOnCard,
  onDragStartPost,
  onDragEndPost,
  onRequireJoin,
}: PostCardProps) {
  const svc = getWallService();
  const colorStyle = getCardColorStyle(post.color);

  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [showComments, setShowComments] = useState(false);
  const [localLiked, setLocalLiked] = useState<boolean | null>(null);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [moveMenuPos, setMoveMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [isDragOverCard, setIsDragOverCard] = useState(false);
  const moveMenuRef = useRef<HTMLDivElement | null>(null);
  const movePopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moveMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        moveMenuRef.current &&
        !moveMenuRef.current.contains(target) &&
        (!movePopoverRef.current || !movePopoverRef.current.contains(target))
      ) {
        setMoveMenuOpen(false);
      }
    };
    const handleClose = () => setMoveMenuOpen(false);
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("resize", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("resize", handleClose);
    };
  }, [moveMenuOpen]);

  // 500-user scaling optimization: lazy-subscribe comments & reactions only when expanded,
  // avoiding (N posts × 500 students) idle Firestore subcollection listeners on initial load!
  useEffect(() => {
    if (!currentUid) {
      setLocalLiked(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`wallplus:likes:${wallId}:${currentUid}`);
      if (!raw) {
        setLocalLiked(null);
        return;
      }
      const list = JSON.parse(raw) as string[];
      if (Array.isArray(list) && list.includes(post.id)) {
        setLocalLiked(true);
      } else {
        setLocalLiked(false);
      }
    } catch {
      setLocalLiked(null);
    }
  }, [wallId, currentUid, post.id]);

  const persistLikedFlag = (liked: boolean) => {
    if (!currentUid) return;
    try {
      const key = `wallplus:likes:${wallId}:${currentUid}`;
      const raw = window.localStorage.getItem(key);
      const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
      if (liked) set.add(post.id);
      else set.delete(post.id);
      window.localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-500)));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!showComments) return;
    const u1 = svc.subscribeReactions(wallId, post.id, (nextReactions) => {
      setReactions(nextReactions);
      if (currentUid) {
        const actuallyLiked = nextReactions.some((r) => r.uid === currentUid);
        setLocalLiked(actuallyLiked);
        persistLikedFlag(actuallyLiked);
      }
    });
    const u2 = svc.subscribeComments(wallId, post.id, setComments);
    return () => {
      u1();
      u2();
    };
  }, [svc, wallId, post.id, showComments, currentUid]);

  useEffect(() => {
    if (!post.poll) return;
    return svc.subscribePollVotes(wallId, post.id, setPollVotes);
  }, [svc, wallId, post.id, post.poll]);

  const hasLiked =
    localLiked !== null
      ? localLiked
      : Boolean(currentUid && reactions.some((r) => r.uid === currentUid));
  const canModify =
    isInstructor ||
    (Boolean(currentUid && currentUid === post.authorUid) && wallStatus === "active");

  const handleLike = async () => {
    if (!currentUid) {
      onRequireJoin();
      return;
    }
    const prevLiked = hasLiked;
    const desiredLiked = !prevLiked;
    setLocalLiked(desiredLiked);
    persistLikedFlag(desiredLiked);
    try {
      const finalLiked = await svc.toggleReaction(wallId, post.id, currentUid, "❤️", {
        awardPoints: !isInstructor,
        nickname: currentName,
        desiredLiked,
      });
      setLocalLiked(finalLiked);
      persistLikedFlag(finalLiked);
    } catch {
      setLocalLiked(prevLiked);
      persistLikedFlag(prevLiked);
    }
  };

  const handleVote = async (optionId: string) => {
    if (!post.poll) return;
    if (wallStatus === "dismissed" && !isInstructor) return;
    if (!currentUid || !currentName) {
      onRequireJoin();
      return;
    }
    const mine = pollVotes.find((v) => v.uid === currentUid)?.optionIds || [];
    let next: string[];
    if (post.poll.allowMultiple) {
      next = mine.includes(optionId)
        ? mine.filter((id) => id !== optionId)
        : [...mine, optionId];
    } else {
      next = [optionId];
    }
    await svc.castPollVote(wallId, post.id, currentUid, currentName, next);
  };

  const handleTogglePin = async () => {
    if (!isInstructor) return;
    await svc.updatePost(wallId, post.id, { pinned: !post.pinned });
  };

  const handleDelete = async () => {
    if (!confirm("確定要刪除這則貼文嗎？")) return;
    await svc.deletePost(wallId, post.id);
  };

  const renderPoll = () => {
    if (!post.poll) return null;
    const totalVoters = pollVotes.length;
    const myVote = pollVotes.find((v) => v.uid === currentUid)?.optionIds || [];

    return (
      <div className="mt-3 rounded-xl border border-emerald-200/80 bg-white/90 p-3">
        <p className="text-xs font-bold text-slate-800">{post.poll.question}</p>
        <p className="mt-0.5 text-[10px] text-slate-500">
          {post.poll.allowMultiple ? "可複選" : "單選"} · 目前共 {totalVoters} 人投票
        </p>

        <div className="mt-2.5 space-y-1.5">
          {post.poll.options.map((opt) => {
            const count = pollVotes.filter((v) => v.optionIds.includes(opt.id)).length;
            const pct = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
            const selected = myVote.includes(opt.id);

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleVote(opt.id)}
                disabled={wallStatus === "dismissed" && !isInstructor}
                className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition ${
                  selected
                    ? "border-emerald-500 font-bold text-emerald-950"
                    : "border-slate-200 text-slate-700 hover:border-emerald-300"
                }`}
              >
                <div
                  className={`absolute inset-y-0 left-0 transition-all ${
                    selected ? "bg-emerald-200/70" : "bg-slate-100"
                  }`}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between gap-2">
                  <span>{opt.label}</span>
                  <span className="shrink-0 font-mono text-[11px] font-semibold">
                    {count} ({pct}%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const otherMoveTargets = movableSections.filter((s) => s.id !== post.sectionId);
  const canMoveCard = Boolean(canModify && onMovePost && otherMoveTargets.length > 0);
  const canDragCard = canMoveCard || Boolean(isInstructor && onDropPostOnCard);

  return (
    <article
      draggable={canDragCard}
      onDragStart={(e) => {
        if (!canDragCard) return;
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("application/x-wallplus-post", post.id);
        e.dataTransfer.setData("text/plain", `wallplus-post:${post.id}`);
        onDragStartPost?.(post.id);
      }}
      onDragOver={(e) => {
        if (!isInstructor || !onDropPostOnCard) return;
        if (!e.dataTransfer.types.includes("application/x-wallplus-post")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!isDragOverCard) setIsDragOverCard(true);
      }}
      onDragLeave={() => {
        if (isDragOverCard) setIsDragOverCard(false);
      }}
      onDrop={(e) => {
        if (!isInstructor || !onDropPostOnCard) return;
        const customPostId = e.dataTransfer.getData("application/x-wallplus-post");
        const plain = e.dataTransfer.getData("text/plain");
        const sourceId =
          customPostId ||
          (plain.startsWith("wallplus-post:")
            ? plain.slice("wallplus-post:".length)
            : "");
        setIsDragOverCard(false);
        if (!sourceId || sourceId === post.id) return;
        e.preventDefault();
        e.stopPropagation();
        onDropPostOnCard(sourceId, post.id);
      }}
      onDragEnd={(e) => {
        if (!canDragCard) return;
        e.stopPropagation();
        setIsDragOverCard(false);
        onDragEndPost?.();
      }}
      className={`group relative rounded-lg border p-2 shadow-sm transition hover:shadow-md max-[480px]:rounded-xl max-[480px]:p-3.5 ${
        canDragCard ? "cursor-grab active:cursor-grabbing" : ""
      } ${
        isDragOverCard ? "ring-2 ring-indigo-500 ring-offset-1" : ""
      } ${colorStyle.bg} ${colorStyle.border}`}
    >
      {/* Card Header: Author + Actions (compact-column safe) */}
      <div className="flex items-start justify-between gap-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              post.authorRole === "instructor"
                ? "bg-indigo-600 text-white"
                : "bg-slate-200 text-slate-700"
            }`}
          >
            {post.authorName.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex items-center gap-1">
              <span className="truncate text-[11px] font-bold text-slate-800">
                {post.authorName}
              </span>
              {post.authorRole === "instructor" && (
                <span className="shrink-0 whitespace-nowrap rounded bg-indigo-100 px-1 py-0.2 text-[9px] font-bold text-indigo-700">
                  講師
                </span>
              )}
              {post.pinned && (
                <span
                  className="inline-flex shrink-0 items-center whitespace-nowrap rounded bg-amber-100 px-1 py-0.2 text-[9px] font-bold text-amber-800"
                  title="置頂貼文"
                >
                  <Pin className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
            <span className="block text-[9px] text-slate-400">
              {formatTime(post.createdAt)}
            </span>
          </div>
        </div>

        {(canModify || isInstructor) && (
          <div className="flex shrink-0 items-center opacity-80 transition group-hover:opacity-100">
            {isInstructor && onMovePostOrder && (canMoveUp || canMoveDown) && (
              <>
                <button
                  type="button"
                  disabled={!canMoveUp}
                  onClick={() => onMovePostOrder(post.id, "up")}
                  className="rounded p-0.5 text-slate-400 transition hover:bg-indigo-100 hover:text-indigo-700 disabled:opacity-25"
                  title="上移貼文順序（也可直接拖曳到其他卡片上）"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={!canMoveDown}
                  onClick={() => onMovePostOrder(post.id, "down")}
                  className="rounded p-0.5 text-slate-400 transition hover:bg-indigo-100 hover:text-indigo-700 disabled:opacity-25"
                  title="下移貼文順序（也可直接拖曳到其他卡片上）"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </>
            )}
            {isInstructor && (
              <button
                type="button"
                onClick={handleTogglePin}
                className={`rounded p-1 transition ${
                  post.pinned
                    ? "text-amber-600 hover:bg-amber-100"
                    : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                }`}
                title={post.pinned ? "取消置頂" : "置頂卡片"}
              >
                <Pin className="h-3 w-3" />
              </button>
            )}
            {canMoveCard && (
              <div ref={moveMenuRef} className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (moveMenuOpen) {
                      setMoveMenuOpen(false);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    const menuW = 224; // w-56
                    const menuH = 240;
                    const left = Math.max(
                      8,
                      Math.min(rect.right - menuW, window.innerWidth - menuW - 8)
                    );
                    const top =
                      rect.bottom + 6 + menuH > window.innerHeight
                        ? Math.max(8, rect.top - menuH - 6)
                        : rect.bottom + 6;
                    setMoveMenuPos({ top, left });
                    setMoveMenuOpen(true);
                  }}
                  className="rounded p-1 text-slate-400 transition hover:bg-indigo-100 hover:text-indigo-700"
                  title="移到其他區段（也可直接拖曳卡片）"
                >
                  <ArrowRightLeft className="h-3 w-3" />
                </button>

                {moveMenuOpen &&
                  moveMenuPos &&
                  typeof document !== "undefined" &&
                  createPortal(
                    <div
                      ref={movePopoverRef}
                      style={{ top: moveMenuPos.top, left: moveMenuPos.left }}
                      className="fixed z-[100] w-56 rounded-xl border border-slate-200 bg-white p-1.5 text-xs text-slate-700 shadow-2xl"
                    >
                      <p className="px-2 py-1 text-[10px] font-bold text-slate-400">
                        移動貼文至區段
                      </p>
                      <div className="max-h-56 space-y-0.5 overflow-y-auto">
                        {movableSections.map((sec) => {
                          const isCurrent = sec.id === post.sectionId;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              disabled={isCurrent}
                              onClick={() => {
                                onMovePost?.(post.id, sec.id);
                                setMoveMenuOpen(false);
                              }}
                              className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left transition ${
                                isCurrent
                                  ? "bg-indigo-50 font-bold text-indigo-700"
                                  : "hover:bg-slate-100"
                              }`}
                            >
                              <span className="truncate">{sec.title}</span>
                              {isCurrent && <Check className="h-3 w-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>,
                    document.body
                  )}
              </div>
            )}
            {canModify && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(post)}
                  className="rounded p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  title="編輯"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="rounded p-1 text-slate-400 transition hover:bg-rose-100 hover:text-rose-600"
                  title="刪除"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Content */}
      {post.title && (
        <h4 className="mt-2 text-xs font-bold leading-snug text-slate-900 max-[480px]:text-sm">
          {post.title}
        </h4>
      )}
      {post.body && (
        <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700 max-[480px]:text-[13px]">
          {post.body}
        </p>
      )}

      {/* Attachments & Polls */}
      <AttachmentRenderer attachment={post.attachment} fallbackAlt={post.title} />
      {renderPoll()}

      {/* Footer: Like & Comments */}
      <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs text-slate-500">
        <button
          type="button"
          onClick={handleLike}
          className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition ${
            hasLiked
              ? "bg-rose-100 text-rose-600"
              : "hover:bg-slate-200/60 hover:text-slate-800"
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${hasLiked ? "fill-current" : ""}`} />
          <span>{Math.max(post.likeCount, reactions.length)}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowComments((v) => !v)}
          className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition hover:bg-slate-200/60 hover:text-slate-800"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>{showComments ? comments.length : post.commentCount || 0} 則留言</span>
        </button>
      </div>

      {/* Comments Drawer */}
      {showComments && (
        <div className="mt-2.5 space-y-2 border-t border-slate-200/60 pt-2.5">
          {comments.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-2 rounded-xl bg-white/80 px-2.5 py-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <span className="font-bold text-slate-800">{c.authorName}</span>
                {c.authorRole === "instructor" && (
                  <span className="ml-1 rounded bg-indigo-100 px-1 text-[9px] font-bold text-indigo-700">
                    講師
                  </span>
                )}
                {c.text && (
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-700">
                    {c.text}
                  </p>
                )}
                {c.attachment && (
                  <AttachmentRenderer attachment={c.attachment} compact />
                )}
              </div>
              {(isInstructor || c.authorUid === currentUid) && (
                <button
                  type="button"
                  onClick={() => svc.deleteComment(wallId, post.id, c.id)}
                  className="shrink-0 text-slate-300 hover:text-rose-500"
                  title="刪除留言"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}

          {(wallStatus === "active" || isInstructor) && (
            <CommentComposer
              wallId={wallId}
              postId={post.id}
              currentUid={currentUid}
              currentName={currentName}
              isInstructor={isInstructor}
              onRequireJoin={onRequireJoin}
            />
          )}
        </div>
      )}
    </article>
  );
}
