"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  HardDrive,
  Heart,
  MapPin,
  MessageCircle,
  Pencil,
  Pin,
  Send,
  Sparkles,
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
import {
  formatDuration,
  formatFileSize,
  formatTime,
  getCardColorStyle,
} from "@/lib/utils";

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
  const [commentText, setCommentText] = useState("");
  const [albumIdx, setAlbumIdx] = useState(0);
  const [showDrivePreview, setShowDrivePreview] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const moveMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moveMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moveMenuRef.current && !moveMenuRef.current.contains(e.target as Node)) {
        setMoveMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [moveMenuOpen]);

  useEffect(() => {
    const u1 = svc.subscribeReactions(wallId, post.id, setReactions);
    const u2 = svc.subscribeComments(wallId, post.id, setComments);
    const u3 = post.poll
      ? svc.subscribePollVotes(wallId, post.id, setPollVotes)
      : () => {};
    return () => {
      u1();
      u2();
      u3();
    };
  }, [svc, wallId, post.id, post.poll]);

  const hasLiked = Boolean(currentUid && reactions.some((r) => r.uid === currentUid));
  const canModify =
    isInstructor ||
    (Boolean(currentUid && currentUid === post.authorUid) && wallStatus === "active");

  const handleLike = async () => {
    if (!currentUid) {
      onRequireJoin();
      return;
    }
    await svc.toggleReaction(wallId, post.id, currentUid);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (!currentUid || !currentName) {
      onRequireJoin();
      return;
    }
    await svc.addComment(wallId, post.id, {
      authorUid: currentUid,
      authorName: currentName,
      authorRole: isInstructor ? "instructor" : "student",
      text: commentText.trim(),
    });
    setCommentText("");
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

  const renderAttachment = () => {
    const att = post.attachment;
    if (!att) return null;

    if (att.type === "youtube" && att.youtubeId) {
      return (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${att.youtubeId}`}
            title={att.title || "YouTube"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="aspect-video w-full border-0"
          />
        </div>
      );
    }

    if (
      (att.type === "camera" ||
        att.type === "draw" ||
        att.type === "image_search" ||
        att.type === "gif") &&
      att.url
    ) {
      return (
        <a
          href={att.url}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="mt-2.5 block overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
        >
          <img
            src={att.url}
            alt={att.title || post.title || "附件圖片"}
            draggable={false}
            className="max-h-64 w-full object-cover"
          />
        </a>
      );
    }

    if (att.type === "album" && att.urls && att.urls.length > 0) {
      const safeIdx = albumIdx % att.urls.length;
      return (
        <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
          <img
            src={att.urls[safeIdx]}
            alt={`相簿第 ${safeIdx + 1} 張`}
            className="h-56 w-full object-contain"
          />
          {att.urls.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setAlbumIdx((i) => (i - 1 + att.urls!.length) % att.urls!.length)
                }
                className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAlbumIdx((i) => (i + 1) % att.urls!.length)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span className="absolute bottom-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                {safeIdx + 1} / {att.urls.length}
              </span>
            </>
          )}
        </div>
      );
    }

    if ((att.type === "video" || att.type === "screen") && att.url) {
      return (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-black">
          <video src={att.url} controls className="max-h-64 w-full" />
          {att.durationSec ? (
            <div className="bg-slate-900 px-2.5 py-1 text-[10px] text-slate-300">
              {att.type === "screen" ? "螢幕錄製" : "課堂錄影"} ·{" "}
              {formatDuration(att.durationSec)}
            </div>
          ) : null}
        </div>
      );
    }

    if (att.type === "audio" && att.url) {
      return (
        <div className="mt-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
          <audio src={att.url} controls className="w-full" />
          {att.durationSec ? (
            <p className="mt-1 text-[10px] text-slate-500">
              語音錄製 · {formatDuration(att.durationSec)}
            </p>
          ) : null}
        </div>
      );
    }

    if (att.type === "upload" && att.url) {
      if (att.mimeType?.startsWith("image/")) {
        return (
          <a
            href={att.url}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            className="mt-2.5 block overflow-hidden rounded-xl border border-slate-200"
          >
            <img
              src={att.url}
              alt={att.fileName || "上傳圖片"}
              draggable={false}
              className="max-h-64 w-full object-cover"
            />
          </a>
        );
      }
      return (
        <a
          href={att.url}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="mt-2.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white/80 p-3 transition hover:bg-slate-50"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-slate-800">
              {att.fileName || "附件檔案"}
            </p>
            <p className="text-[11px] text-slate-500">
              {formatFileSize(att.fileSize)} · 點擊開啟或下載
            </p>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
        </a>
      );
    }

    if (att.type === "wallplus" && att.linkedWallId) {
      return (
        <Link
          href={`/wall/${att.linkedWallId}`}
          draggable={false}
          className="mt-2.5 flex items-center gap-3 rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 p-3 transition hover:brightness-95"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase text-violet-600">
              Wallplus 互動牆
            </span>
            <p className="truncate text-xs font-bold text-slate-900">
              {att.linkedWallTitle || att.linkedWallId}
            </p>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-violet-500" />
        </Link>
      );
    }

    if (att.type === "gdrive" && att.url) {
      return (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50/70">
          <div className="flex items-center gap-2.5 p-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <HardDrive className="h-4 w-4" />
            </div>
            <a
              href={att.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              className="min-w-0 flex-1 hover:underline"
            >
              <p className="truncate text-xs font-bold text-slate-800">
                {att.title || "Google Drive 雲端檔案"}
              </p>
              <p className="truncate text-[10px] text-slate-500">{att.url}</p>
            </a>
            <a
              href={att.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              className="shrink-0 text-emerald-600 hover:text-emerald-700"
              title="開新分頁開啟"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          {att.gdriveFileId && (
            <div className="border-t border-emerald-200/70 bg-white/70 px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => setShowDrivePreview((v) => !v)}
                className="text-[11px] font-semibold text-emerald-700 hover:underline"
              >
                {showDrivePreview ? "收合檔案預覽 ▲" : "展開雲端檔案預覽 ▼"}
              </button>
              {showDrivePreview && (
                <iframe
                  src={`https://drive.google.com/file/d/${att.gdriveFileId}/preview`}
                  title={att.title || "Google Drive 預覽"}
                  className="mt-2 h-48 w-full rounded-lg border border-slate-200 bg-white"
                  allow="autoplay"
                />
              )}
            </div>
          )}
        </div>
      );
    }

    if (att.type === "location" && att.lat !== undefined && att.lng !== undefined) {
      return (
        <div className="mt-2.5 overflow-hidden rounded-xl border border-orange-200 bg-white">
          <iframe
            title={att.placeName || "地圖位置"}
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${att.lng - 0.01},${att.lat - 0.008},${att.lng + 0.01},${att.lat + 0.008}&layer=mapnik&marker=${att.lat},${att.lng}`}
            className="h-36 w-full border-0"
          />
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${att.lat},${att.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-orange-50"
          >
            <span className="flex items-center gap-1.5 truncate font-bold text-slate-800">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-500" />
              <span className="truncate">{att.placeName}</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </a>
        </div>
      );
    }

    if ((att.type === "link" || att.type === "web_search") && att.url) {
      return (
        <a
          href={att.url}
          target="_blank"
          rel="noopener noreferrer"
          draggable={false}
          className="mt-2.5 block overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-indigo-300"
        >
          {att.thumbnailUrl && (
            <img
              src={att.thumbnailUrl}
              alt={att.title || ""}
              draggable={false}
              className="max-h-36 w-full object-cover"
            />
          )}
          <div className="p-2.5">
            <p className="line-clamp-2 text-xs font-bold text-slate-800">
              {att.title || att.url}
            </p>
            {att.description && (
              <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                {att.description}
              </p>
            )}
            <p className="mt-1 flex items-center gap-1 truncate text-[10px] text-indigo-600">
              <ExternalLink className="h-3 w-3 shrink-0" />
              <span className="truncate">{att.url}</span>
            </p>
          </div>
        </a>
      );
    }

    return null;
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

  return (
    <article
      draggable={canMoveCard}
      onDragStart={(e) => {
        if (!canMoveCard) return;
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("application/x-wallplus-post", post.id);
        e.dataTransfer.setData("text/plain", `wallplus-post:${post.id}`);
        onDragStartPost?.(post.id);
      }}
      onDragEnd={(e) => {
        if (!canMoveCard) return;
        e.stopPropagation();
        onDragEndPost?.();
      }}
      className={`group relative rounded-lg border p-2 shadow-sm transition hover:shadow-md max-[480px]:rounded-xl max-[480px]:p-3.5 ${
        canMoveCard ? "cursor-grab active:cursor-grabbing" : ""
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
                  onClick={() => setMoveMenuOpen((v) => !v)}
                  className="rounded p-1 text-slate-400 transition hover:bg-indigo-100 hover:text-indigo-700"
                  title="移到其他區段（也可直接拖曳卡片）"
                >
                  <ArrowRightLeft className="h-3 w-3" />
                </button>

                {moveMenuOpen && (
                  <div className="absolute right-0 top-6 z-40 w-44 rounded-xl border border-slate-200 bg-white p-1.5 text-xs text-slate-700 shadow-2xl">
                    <p className="px-2 py-1 text-[10px] font-bold text-slate-400">
                      移動貼文至區段
                    </p>
                    <div className="max-h-48 space-y-0.5 overflow-y-auto">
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
                  </div>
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
      {renderAttachment()}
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
          <span>{comments.length} 則留言</span>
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
              <div className="min-w-0">
                <span className="font-bold text-slate-800">{c.authorName}</span>
                {c.authorRole === "instructor" && (
                  <span className="ml-1 rounded bg-indigo-100 px-1 text-[9px] font-bold text-indigo-700">
                    講師
                  </span>
                )}
                <p className="mt-0.5 text-slate-700">{c.text}</p>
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
            <form onSubmit={handleAddComment} className="flex w-full items-center gap-1 pt-1 max-[480px]:gap-1.5">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="新增留言..."
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] outline-none focus:border-indigo-400 max-[480px]:px-2.5 max-[480px]:py-2 max-[480px]:text-base"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                className="shrink-0 rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-500 disabled:opacity-40 max-[480px]:p-2"
              >
                <Send className="h-3 w-3 max-[480px]:h-3.5 max-[480px]:w-3.5" />
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
