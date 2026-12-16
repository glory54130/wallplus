"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  GraduationCap,
  Lock,
  QrCode,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CopyrightFooter } from "@/components/CopyrightFooter";
import { PresenterBar } from "@/components/PresenterBar";
import { SectionColumn } from "@/components/SectionColumn";
import { PostComposerModal } from "@/components/PostComposerModal";
import { QrShareModal } from "@/components/QrShareModal";
import { TakeawayDrawerModal } from "@/components/TakeawayDrawerModal";
import { InstructorLiveStudioModal } from "@/components/live/InstructorLiveStudioModal";
import { StudentActivityPopup } from "@/components/live/StudentActivityPopup";
import { DanmakuOverlay } from "@/components/live/DanmakuOverlay";
import { DanmakuBar } from "@/components/live/DanmakuBar";
import { DanmakuDrawerModal } from "@/components/live/DanmakuDrawerModal";
import { useFloatingDanmakuPip } from "@/components/live/FloatingDanmakuPip";
import { useDanmakuNotifications } from "@/components/live/useDanmakuNotifications";
import {
  LeaderboardModal,
  rankParticipants,
} from "@/components/live/LeaderboardModal";
import { ClassroomGamesModal } from "@/components/live/ClassroomGamesModal";
import { StudentBuzzerPopup } from "@/components/live/StudentBuzzerPopup";
import { useAuth } from "@/lib/auth-context";
import { getWallService } from "@/lib/data/wall-service";
import { getWallTheme, isLightTheme } from "@/lib/utils";
import type {
  DanmakuMessage,
  LiveActivity,
  Participant,
  Post,
  Section,
  SectionVisibility,
  TakeawayDoc,
  Wall,
} from "@/types/wallplus";

export default function WallBoardPage() {
  const params = useParams<{ wallId: string }>();
  const wallId = params.wallId;
  const { user, loading: authLoading, joinAsStudent } = useAuth();
  const svc = useMemo(() => getWallService(), []);

  const [wall, setWall] = useState<Wall | null | undefined>(undefined);
  const [sections, setSections] = useState<Section[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [publishedTakeaway, setPublishedTakeaway] = useState<TakeawayDoc | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [activeMobileSectionId, setActiveMobileSectionId] = useState<string>("");
  const [composerState, setComposerState] = useState<{
    section: Section;
    editingPost?: Post | null;
  } | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [showTakeawayModal, setShowTakeawayModal] = useState(false);

  // Native Live Activities & Real-Time Danmaku state
  const [activities, setActivities] = useState<LiveActivity[]>([]);
  const [danmaku, setDanmaku] = useState<DanmakuMessage[]>([]);
  const [showLiveStudio, setShowLiveStudio] = useState(false);
  const [showDanmakuDrawer, setShowDanmakuDrawer] = useState(false);
  const [unreadDanmakuCount, setUnreadDanmakuCount] = useState(0);
  const seenDanmakuCountRef = useRef<number | null>(null);
  const [showDanmakuOverlay, setShowDanmakuOverlay] = useState(true);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showGamesModal, setShowGamesModal] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  // Add Section modal
  const [showAddSection, setShowAddSection] = useState(false);
  const [newSecTitle, setNewSecTitle] = useState("");
  const [newSecDesc, setNewSecDesc] = useState("");
  const [newSecVis, setNewSecVis] = useState<SectionVisibility>("hidden");

  // Student nickname join modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [nicknameInput, setNicknameInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [dismissedPrompt, setDismissedPrompt] = useState(false);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const [draggingSectionId, setDraggingSectionId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);
  const [draggingPostId, setDraggingPostId] = useState<string | null>(null);
  const [postDropSectionId, setPostDropSectionId] = useState<string | null>(null);
  const draggingPostRef = useRef<string | null>(null);
  const draggingSectionRef = useRef<string | null>(null);

  const realIsInstructor = Boolean(user?.isInstructor);
  const isInstructor = realIsInstructor && !previewAsStudent;
  const prevVisibleIdsRef = useRef<string[]>([]);
  const registeredKeyRef = useRef<string>("");

  useEffect(() => {
    const u1 = svc.subscribeWall(wallId, setWall);
    const u2 = svc.subscribePosts(wallId, setPosts);
    const u3 = svc.subscribeParticipants(wallId, setParticipants);
    const u4 = svc.subscribeTakeaway(wallId, "published", setPublishedTakeaway);
    const u5 = svc.subscribeActivities(wallId, setActivities);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [svc, wallId]);

  const {
    isPipOpen,
    pipError,
    togglePip,
    pipPortal,
  } = useFloatingDanmakuPip({
    wallTitle: wall?.title || "Wallplus 課堂",
    messages: danmaku,
  });

  const {
    notifyEnabled,
    soundEnabled: notifySoundEnabled,
    setSoundEnabled: setNotifySoundEnabled,
    notifyError,
    toggleNotify,
  } = useDanmakuNotifications({
    wallTitle: wall?.title || "Wallplus 課堂",
    messages: danmaku,
  });

  // Subscribe to danmaku stream (instructor always subscribed; students subscribed when overlay/drawer/PiP/notify enabled to save Spark reads)
  useEffect(() => {
    if (!isInstructor && !showDanmakuDrawer && !showDanmakuOverlay && !isPipOpen && !notifyEnabled) return;
    return svc.subscribeDanmaku(wallId, setDanmaku, 60);
  }, [svc, wallId, isInstructor, showDanmakuDrawer, showDanmakuOverlay, isPipOpen, notifyEnabled]);

  // Track unread new danmaku questions for the notification bell red badge
  useEffect(() => {
    if (showDanmakuDrawer) {
      seenDanmakuCountRef.current = danmaku.length;
      setUnreadDanmakuCount(0);
      return;
    }
    if (seenDanmakuCountRef.current === null) {
      seenDanmakuCountRef.current = danmaku.length;
      return;
    }
    if (danmaku.length > seenDanmakuCountRef.current) {
      setUnreadDanmakuCount(danmaku.length - seenDanmakuCountRef.current);
    } else if (danmaku.length < seenDanmakuCountRef.current) {
      seenDanmakuCountRef.current = danmaku.length;
      setUnreadDanmakuCount(0);
    }
  }, [danmaku.length, showDanmakuDrawer]);

  // Default students to non-flying danmaku overlay on first load for low Firestore reads (can enable in drawer anytime)
  useEffect(() => {
    if (!authLoading && !isInstructor) {
      setShowDanmakuOverlay(false);
    }
  }, [authLoading, isInstructor]);

  // Stop screen capture stream on unmount
  useEffect(() => {
    return () => {
      screenStream?.getTracks().forEach((t) => t.stop());
    };
  }, [screenStream]);

  const handleConnectScreen = async (): Promise<MediaStream | null> => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== "function"
    ) {
      throw new Error("目前裝置瀏覽器不支援螢幕擷取，可改用 Ctrl+V 貼上截圖或上傳圖片");
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
    stream.getVideoTracks().forEach((t) => {
      t.addEventListener("ended", () => setScreenStream(null));
    });
    setScreenStream(stream);
    return stream;
  };

  const handleDisconnectScreen = () => {
    screenStream?.getTracks().forEach((t) => t.stop());
    setScreenStream(null);
  };

  const handleSendDanmaku = async (
    text: string,
    isAnonymous: boolean,
    color: string
  ) => {
    if (!user) {
      setShowJoinModal(true);
      return;
    }
    await svc.sendDanmaku(wallId, {
      authorUid: user.uid,
      authorName: user.displayName,
      isAnonymous,
      text,
      color,
      awardPoints: !isInstructor,
    });
  };

  const rankedParticipants = useMemo(
    () => rankParticipants(participants),
    [participants]
  );
  const myRankEntry = useMemo(
    () => (user && !isInstructor ? rankedParticipants.find((p) => p.uid === user.uid) || null : null),
    [rankedParticipants, user, isInstructor]
  );

  const activeLiveActivity = useMemo(() => {
    if (wall?.activeActivityId) {
      const found = activities.find((a) => a.id === wall.activeActivityId);
      if (found && (found.status === "active" || found.status === "revealed")) {
        return found;
      }
    }
    return (
      activities.find((a) => a.status === "active" || a.status === "revealed") || null
    );
  }, [wall?.activeActivityId, activities]);

  useEffect(() => {
    return svc.subscribeSections(wallId, isInstructor, setSections);
  }, [svc, wallId, isInstructor]);

  // Register student participant presence once per (wallId, uid, nickname)
  const wallLoadedId = wall?.id;
  useEffect(() => {
    if (!user || user.isInstructor || !wallLoadedId) return;
    const key = `${wallLoadedId}:${user.uid}:${user.displayName}`;
    if (registeredKeyRef.current === key) return;
    registeredKeyRef.current = key;
    svc.registerParticipant(wallLoadedId, user.uid, user.displayName).catch(() => {});
  }, [svc, wallLoadedId, user]);

  // Prompt unauthenticated visitors to enter nickname (zero registration!)
  useEffect(() => {
    if (!authLoading && !user && wall && !dismissedPrompt) {
      setShowJoinModal(true);
    }
  }, [authLoading, user, wall, dismissedPrompt]);

  // Auto-scroll student viewport when instructor reveals a brand new section!
  useEffect(() => {
    const visibleIds = sections
      .filter((s) => s.visibility !== "hidden")
      .map((s) => s.id);

    if (prevVisibleIdsRef.current.length > 0 && visibleIds.length > prevVisibleIdsRef.current.length) {
      const newlyRevealed = visibleIds.find(
        (id) => !prevVisibleIdsRef.current.includes(id)
      );
      if (newlyRevealed) {
        setActiveMobileSectionId(newlyRevealed);
        setTimeout(() => {
          document
            .getElementById(`section-${newlyRevealed}`)
            ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }, 120);
      }
    }
    prevVisibleIdsRef.current = visibleIds;
  }, [sections]);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nicknameInput.trim()) return;
    setJoining(true);
    try {
      const joined = await joinAsStudent(nicknameInput.trim());
      await svc.registerParticipant(wallId, joined.uid, joined.displayName);
      setShowJoinModal(false);
    } finally {
      setJoining(false);
    }
  };

  // PPT-style Step Next: reveal first hidden section, optionally lock previous open sections
  const handleStepNext = async () => {
    if (!wall) return;
    const sorted = [...sections].sort((a, b) => a.order - b.order);
    const nextHidden = sorted.find((s) => s.visibility === "hidden");
    if (!nextHidden) return;

    const updates: Array<{ sectionId: string; visibility: SectionVisibility }> = [];
    if (wall.autoLockPrevious) {
      sorted
        .filter((s) => s.visibility === "open")
        .forEach((s) => updates.push({ sectionId: s.id, visibility: "locked" }));
    }
    updates.push({ sectionId: nextHidden.id, visibility: "open" });
    await svc.batchUpdateSectionVisibilities(wallId, updates);
  };

  // PPT-style Step Prev: hide last visible section and re-open the one before it
  const handleStepPrev = async () => {
    const sorted = [...sections].sort((a, b) => a.order - b.order);
    const visible = sorted.filter((s) => s.visibility !== "hidden");
    if (visible.length <= 1) return;
    const last = visible[visible.length - 1];
    const prev = visible[visible.length - 2];
    await svc.batchUpdateSectionVisibilities(wallId, [
      { sectionId: last.id, visibility: "hidden" },
      { sectionId: prev.id, visibility: "open" },
    ]);
  };

  const handleAddSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSecTitle.trim()) return;
    const maxOrder = sections.reduce((m, s) => Math.max(m, s.order), -1);
    await svc.createSection(wallId, {
      title: newSecTitle.trim(),
      description: newSecDesc.trim(),
      visibility: newSecVis,
      order: maxOrder + 1,
    });
    setNewSecTitle("");
    setNewSecDesc("");
    setNewSecVis("hidden");
    setShowAddSection(false);
  };

  const handleDeleteSection = async (sec: Section) => {
    if (!confirm(`確定要刪除區段「${sec.title}」嗎？`)) return;
    await svc.deleteSection(wallId, sec.id);
  };

  const handleMoveSection = async (sectionId: string, direction: "left" | "right") => {
    const sorted = [...sections].sort((a, b) => a.order - b.order);
    const idx = sorted.findIndex((s) => s.id === sectionId);
    if (idx < 0) return;
    const targetIdx = direction === "left" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const next = [...sorted];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    await svc.reorderSections(
      wallId,
      next.map((s) => s.id)
    );
  };

  const handleDropOnSection = async (targetSectionId: string) => {
    const sourceSecId = draggingSectionRef.current || draggingSectionId;
    draggingSectionRef.current = null;
    setDraggingSectionId(null);
    setDragOverSectionId(null);
    if (!sourceSecId || sourceSecId === targetSectionId) {
      return;
    }
    const sorted = [...sections].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((s) => s.id === sourceSecId);
    const toIdx = sorted.findIndex((s) => s.id === targetSectionId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...sorted];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await svc.reorderSections(
      wallId,
      next.map((s) => s.id)
    );
  };

  const handleAddPostClick = (sec: Section) => {
    if (!user) {
      setShowJoinModal(true);
      return;
    }
    setComposerState({ section: sec, editingPost: null });
  };

  const handleMovePost = async (postId: string, targetSectionId: string) => {
    const post = posts.find((p) => p.id === postId);
    if (!post || post.sectionId === targetSectionId) return;
    try {
      await svc.updatePost(wallId, postId, { sectionId: targetSectionId });
    } catch (err) {
      alert(
        err instanceof Error
          ? `無法移動貼文：${err.message}`
          : "無法移動貼文，請確認目標區段目前為開放投稿狀態。"
      );
    }
  };

  const handleDropPostOnSection = async (
    targetSectionId: string,
    explicitPostId?: string
  ) => {
    const postId = explicitPostId || draggingPostRef.current || draggingPostId;
    draggingPostRef.current = null;
    setDraggingPostId(null);
    setPostDropSectionId(null);
    if (!postId) return;
    await handleMovePost(postId, targetSectionId);
  };

  if (wall === undefined) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <Navbar compact />
        <div className="py-24 text-center text-slate-400">載入 Wallplus 互動牆中...</div>
      </div>
    );
  }

  if (wall === null) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <Navbar compact />
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <h1 className="text-2xl font-bold">找不到此課程牆</h1>
          <p className="mt-2 text-sm text-slate-400">
            請確認連結或課堂代碼是否正確，或回到首頁重新加入。
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
          >
            <ArrowLeft className="h-4 w-4" />
            返回首頁
          </Link>
        </div>
      </div>
    );
  }

  const theme = getWallTheme(wall.themeId);
  const light = isLightTheme(wall.themeId);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/wall/${wall.id}`;

  const q = searchQuery.trim().toLowerCase();
  const filteredPosts = q
    ? posts.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q)
      )
    : posts;

  const visibleSections = [...sections]
    .filter((s) => isInstructor || s.visibility !== "hidden")
    .sort((a, b) => a.order - b.order);

  const movableSections = isInstructor
    ? visibleSections
    : visibleSections.filter((s) => s.visibility === "open");

  return (
    <div
      className={`relative flex min-h-[100dvh] flex-col ${theme.bgClass}`}
      style={
        theme.imageUrl
          ? {
              backgroundImage: `linear-gradient(${
                theme.isLight
                  ? "rgba(255,255,255,0.18), rgba(255,255,255,0.18)"
                  : "rgba(15,23,42,0.28), rgba(15,23,42,0.28)"
              }), url(${theme.imageUrl})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundAttachment: "fixed",
            }
          : undefined
      }
    >
      <Navbar
        compact
        studentFacing
        forceStudentView={previewAsStudent}
        rightSlot={
          <div className="flex items-center gap-1.5">
            <div className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-slate-200 sm:flex">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋卡片或作者..."
                className="w-32 bg-transparent text-xs text-white placeholder-slate-400 outline-none focus:w-44 transition-all"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery("")}>
                  <X className="h-3 w-3 text-slate-400" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15 sm:hidden"
              title="搜尋卡片"
            >
              <Search className="h-4 w-4" />
            </button>

            {!isInstructor && (
              <button
                type="button"
                onClick={() => setShowQr(true)}
                className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
                title="分享課堂 QR Code"
              >
                <QrCode className="h-4 w-4" />
              </button>
            )}
          </div>
        }
      />

      {/* Expandable Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="border-b border-white/10 bg-slate-900/90 px-3 py-2 sm:hidden">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-300" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋卡片或作者..."
              className="w-full bg-transparent text-base text-white placeholder-slate-300 outline-none"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery("")}>
                <X className="h-4 w-4 text-slate-300" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Instructor PPT Presenter Bar */}
      {isInstructor && (
        <PresenterBar
          wall={wall}
          sections={sections}
          participantCount={participants.length}
          postCount={posts.length}
          onStepNext={handleStepNext}
          onStepPrev={handleStepPrev}
          onSetSectionVisibility={(secId, vis) =>
            svc.updateSection(wallId, secId, { visibility: vis })
          }
          onToggleAutoLock={(enabled) =>
            svc.updateWall(wallId, { autoLockPrevious: enabled })
          }
          onChangePostSortOrder={(postSortOrder) =>
            svc.updateWall(wallId, { postSortOrder })
          }
          onChangeTheme={(themeId) => svc.updateWall(wallId, { themeId })}
          onAddSection={() => setShowAddSection(true)}
          onOpenQr={() => setShowQr(true)}
          onOpenTakeaway={() => setShowTakeawayModal(true)}
          onReopenClass={() => svc.setWallStatus(wallId, "active")}
          onPreviewStudent={() => setPreviewAsStudent(true)}
          onOpenLiveStudio={() => setShowLiveStudio(true)}
          hasActiveActivity={Boolean(activeLiveActivity)}
          onOpenDanmakuDrawer={() => {
            setShowDanmakuDrawer(true);
            setUnreadDanmakuCount(0);
            seenDanmakuCountRef.current = danmaku.length;
          }}
          danmakuCount={danmaku.length}
          unreadDanmakuCount={unreadDanmakuCount}
          onToggleDanmakuNotify={toggleNotify}
          isDanmakuNotifyEnabled={notifyEnabled}
          onOpenGames={() => setShowGamesModal(true)}
          hasActiveBuzzer={Boolean(wall.buzzer && wall.buzzer.status !== "closed")}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
        />
      )}

      {/* Active Lucky Draw Winner Celebration Banner */}
      {wall.activeDraw && (
        <div className="border-b border-amber-300/40 bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-4 py-2 text-center text-xs font-extrabold text-white shadow-md sm:text-sm">
          🎲 第 {wall.activeDraw.round} 輪抽籤
          {wall.activeDraw.poolLabel ? `（${wall.activeDraw.poolLabel}）` : ""}
          ：恭喜「{wall.activeDraw.winnerName}」被抽中！
          {isInstructor && (
            <button
              type="button"
              onClick={() => svc.updateWall(wall.id, { activeDraw: null })}
              className="ml-3 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] hover:bg-white/30"
            >
              關閉公告
            </button>
          )}
        </div>
      )}

      {/* Flying Danmaku & Pinned Question Spotlight Overlay */}
      <DanmakuOverlay
        messages={danmaku}
        enabled={showDanmakuOverlay && wall.danmakuEnabled !== false}
      />

      {/* Always-on-Top Floating Danmaku Window Portal (Document PiP) */}
      {pipPortal}

      {/* Floating return pill ONLY when the logged-in instructor is previewing Student view */}
      {realIsInstructor && previewAsStudent && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full border border-indigo-400/50 bg-slate-900/95 px-4 py-2 text-xs font-bold text-white shadow-2xl backdrop-blur-md">
          <span>正在預覽學員視角（隱藏區段不可見）</span>
          <button
            type="button"
            onClick={() => setPreviewAsStudent(false)}
            className="rounded-full bg-indigo-600 px-3 py-1 text-white hover:bg-indigo-500"
          >
            回到講師控制台
          </button>
        </div>
      )}

      {/* Published Takeaway Celebration Banner for Students & Instructor */}
      {publishedTakeaway && (
        <div className="border-b border-amber-400/30 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-4 py-2.5 text-white shadow-md">
          <div className="mx-auto flex max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>
                🎉 本堂課已下課！講師已發佈今日互動總結與課後 Takeaway，歡迎帶回家複習
              </span>
            </div>
            <Link
              href={`/wall/${wall.id}/takeaway`}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1 text-xs font-extrabold text-orange-600 shadow transition hover:bg-amber-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              領取課後 Takeaway（PDF / MD）
            </Link>
          </div>
        </div>
      )}

      {/* Wall Title Bar */}
      <div className="px-3.5 pb-1.5 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h1
              className={`text-base font-extrabold tracking-tight sm:text-lg ${
                light ? "text-slate-900" : "text-white"
              }`}
            >
              {wall.title}
            </h1>
            {wall.description && (
              <p
                className={`hidden text-[11px] sm:block ${
                  light ? "text-slate-600" : "text-white/70"
                }`}
              >
                {wall.description}
              </p>
            )}
          </div>

          <div
            className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
              light ? "text-slate-600" : "text-white/80"
            }`}
          >
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm transition hover:brightness-110 ${
                light
                  ? "bg-white/80 text-slate-800 shadow-sm ring-1 ring-slate-200"
                  : "bg-black/30 text-white ring-1 ring-white/15"
              }`}
              title="點擊查看全班即時排行榜"
            >
              <Users className="h-3 w-3 text-sky-400" />
              <span>全部參與者 {participants.length} 人</span>
            </button>

            {myRankEntry && (
              <button
                type="button"
                onClick={() => setShowLeaderboard(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-0.5 text-[11px] font-extrabold text-white shadow transition hover:brightness-110"
                title="貼文/留言/彈幕/互動 +10、按讚 +5、正解選擇題 +40、抽籤回答 +10、搶答 +50（點擊查看排行榜與規則）"
              >
                <Trophy className="h-3 w-3" />
                <span>
                  {myRankEntry.totalScore} 分 · 第 {myRankEntry.rank} 名
                </span>
              </button>
            )}

            {!user && (
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="rounded-full bg-indigo-600 px-3 py-0.5 text-[11px] font-bold text-white shadow hover:bg-indigo-500"
              >
                輸入暱稱參與
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Quick-Jump Section Tabs (True Phones <= 480px ONLY, Student view only so instructor never confuses with PresenterBar) */}
      {!isInstructor && visibleSections.length > 1 && (
        <div className="no-scrollbar hidden items-center gap-1.5 overflow-x-auto px-3 pb-1.5 pt-0.5 max-[480px]:flex">
          {visibleSections.map((sec, idx) => {
            const isOpen = sec.visibility === "open" && wall.status === "active";
            const isLocked = sec.visibility === "locked" || wall.status === "dismissed";
            const isActive =
              activeMobileSectionId === sec.id ||
              (!activeMobileSectionId && idx === 0);
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setActiveMobileSectionId(sec.id);
                  document
                    .getElementById(`section-${sec.id}`)
                    ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                }}
                className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "bg-white text-slate-900 shadow"
                    : light
                    ? "bg-black/10 text-slate-700"
                    : "bg-white/15 text-white/90"
                }`}
              >
                {isLocked && <Lock className="h-3 w-3 opacity-70" />}
                {isOpen && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                <span className="max-w-[130px] truncate">{sec.title}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Horizontal Sections Board (Scroll-snap on Phones <= 480px, Clean Padlet Shelf on Half-screen Desktop / Tablet / Desktop) */}
      <main className="wall-scroll flex flex-1 items-start gap-2.5 overflow-x-auto px-3.5 pb-6 pt-1 max-[480px]:snap-x max-[480px]:snap-mandatory max-[480px]:gap-3 max-[480px]:px-3">
        {visibleSections.map((sec, idx) => (
          <SectionColumn
            key={sec.id}
            wallId={wall.id}
            wallStatus={wall.status}
            section={sec}
            index={idx}
            totalSections={visibleSections.length}
            posts={filteredPosts.filter((p) => p.sectionId === sec.id)}
            postSortOrder={wall.postSortOrder || "newest"}
            isInstructor={isInstructor}
            isLightBg={light}
            isDragOver={dragOverSectionId === sec.id && draggingSectionId !== sec.id}
            isDraggingSection={Boolean(draggingSectionId)}
            isDraggingPost={Boolean(draggingPostId)}
            isPostDropTarget={
              Boolean(draggingPostId) && postDropSectionId === sec.id
            }
            movableSections={movableSections}
            currentUid={user?.uid}
            currentName={user?.displayName}
            onAddPost={handleAddPostClick}
            onEditPost={(post, section) =>
              setComposerState({ section, editingPost: post })
            }
            onMovePost={handleMovePost}
            onReorderPostsInSection={
              isInstructor
                ? (_secId, orderedPostIds) =>
                    svc.reorderPostsInSection(wall.id, orderedPostIds)
                : undefined
            }
            onDragStartPost={(postId) => {
              draggingSectionRef.current = null;
              draggingPostRef.current = postId;
              requestAnimationFrame(() => {
                setDraggingSectionId(null);
                setDraggingPostId(postId);
              });
            }}
            onDragEndPost={() => {
              draggingPostRef.current = null;
              setDraggingPostId(null);
              setPostDropSectionId(null);
            }}
            onDragOverPostOnSection={setPostDropSectionId}
            onDropPostOnSection={handleDropPostOnSection}
            onUpdateSection={(secId, patch) => svc.updateSection(wall.id, secId, patch)}
            onDeleteSection={handleDeleteSection}
            onMoveSection={handleMoveSection}
            onDragStartSection={(secId) => {
              draggingPostRef.current = null;
              draggingSectionRef.current = secId;
              requestAnimationFrame(() => {
                setDraggingPostId(null);
                setDraggingSectionId(secId);
              });
            }}
            onDragOverSection={setDragOverSectionId}
            onDropOnSection={handleDropOnSection}
            onDragEndSection={() => {
              draggingSectionRef.current = null;
              setDraggingSectionId(null);
              setDragOverSectionId(null);
            }}
            onRequireJoin={() => setShowJoinModal(true)}
          />
        ))}

        {visibleSections.length === 0 && (
          <div className="mx-auto my-20 max-w-md rounded-3xl border border-white/15 bg-slate-900/60 p-8 text-center text-white backdrop-blur-md">
            <Sparkles className="mx-auto h-10 w-10 text-indigo-300" />
            <h2 className="mt-3 text-lg font-bold">課程即將開始！</h2>
            <p className="mt-1.5 text-sm text-slate-300">
              講師正在準備第一個互動區段，開放後畫面會自動即時顯示，無需重新整理。
            </p>
          </div>
        )}
      </main>

      {/* Post Composer Modal */}
      {composerState && user && (
        <PostComposerModal
          open={Boolean(composerState)}
          wallId={wall.id}
          sectionId={composerState.section.id}
          sectionTitle={composerState.section.title}
          authorUid={user.uid}
          authorName={user.displayName}
          authorRole={isInstructor ? "instructor" : "student"}
          editingPost={composerState.editingPost}
          movableSections={movableSections}
          onClose={() => setComposerState(null)}
        />
      )}

      {/* QR Share Modal */}
      <QrShareModal
        open={showQr}
        onClose={() => setShowQr(false)}
        title={wall.title}
        wallCode={wall.id}
        url={shareUrl}
        shortUrl={wall.shortUrl}
        canCreateShortUrl={isInstructor}
        onSaveShortUrl={(shortUrl) => svc.updateWall(wall.id, { shortUrl })}
      />

      {/* Takeaway Preview / Publish Modal (Instructor) */}
      {isInstructor && (
        <TakeawayDrawerModal
          open={showTakeawayModal}
          onClose={() => setShowTakeawayModal(false)}
          wall={wall}
          sections={sections}
          posts={posts}
          activities={activities}
          participants={participants}
          participantCount={participants.length}
        />
      )}

      {/* Real-Time Leaderboard Modal */}
      <LeaderboardModal
        open={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
        participants={participants}
        currentUid={user?.uid}
        isInstructor={isInstructor}
        onAwardBonus={(uid, delta) => svc.awardBonusPoints(wall.id, uid, delta)}
      />

      {/* Instructor Lucky Draw & Fastest Buzzer Studio */}
      {isInstructor && (
        <ClassroomGamesModal
          open={showGamesModal}
          onClose={() => setShowGamesModal(false)}
          wall={wall}
          participants={participants}
          activities={activities}
          onUpdateWall={(patch) => svc.updateWall(wall.id, patch)}
          onAwardBonus={(uid, delta) => svc.awardBonusPoints(wall.id, uid, delta)}
        />
      )}

      {/* Student Auto-Pop Fastest Buzzer */}
      {!isInstructor && wall.buzzer && wall.buzzer.status !== "closed" && (
        <StudentBuzzerPopup
          buzzer={wall.buzzer}
          currentUid={user?.uid}
          onNeedJoin={() => setShowJoinModal(true)}
          onClaim={async () => {
            if (!user || !wall.buzzer) return;
            await svc.claimBuzzer(wall.id, wall.buzzer.id, user.uid, user.displayName);
          }}
        />
      )}

      {/* Instructor Live Screenshot & 6-Type Activity Studio */}
      {isInstructor && user && (
        <InstructorLiveStudioModal
          open={showLiveStudio}
          onClose={() => setShowLiveStudio(false)}
          wallId={wall.id}
          instructorUid={user.uid}
          instructorName={user.displayName}
          participantCount={participants.length}
          sections={sections}
          activities={activities}
          screenStream={screenStream}
          onConnectScreen={handleConnectScreen}
          onDisconnectScreen={handleDisconnectScreen}
        />
      )}

      {/* Student Auto-Pop Live Question Modal */}
      {!isInstructor && activeLiveActivity && (
        <StudentActivityPopup
          wallId={wall.id}
          activity={activeLiveActivity}
          studentUid={user?.uid || ""}
          studentName={user?.displayName || "學員"}
          onNeedJoin={() => setShowJoinModal(true)}
        />
      )}

      {/* Danmaku & Word Cloud Drawer */}
      <DanmakuDrawerModal
        open={showDanmakuDrawer}
        onClose={() => setShowDanmakuDrawer(false)}
        messages={danmaku}
        isInstructor={isInstructor}
        danmakuEnabled={wall.danmakuEnabled !== false}
        danmakuAnonymous={wall.danmakuAnonymous !== false}
        showOverlay={showDanmakuOverlay}
        onToggleOverlay={setShowDanmakuOverlay}
        onToggleEnabled={(enabled) =>
          svc.updateWall(wall.id, { danmakuEnabled: enabled })
        }
        onToggleAnonymous={(allow) =>
          svc.updateWall(wall.id, { danmakuAnonymous: allow })
        }
        onToggleFloatingDanmaku={togglePip}
        isFloatingDanmakuOpen={isPipOpen}
        floatingDanmakuError={pipError}
        onToggleDanmakuNotify={toggleNotify}
        isDanmakuNotifyEnabled={notifyEnabled}
        danmakuNotifySound={notifySoundEnabled}
        onToggleDanmakuNotifySound={setNotifySoundEnabled}
        danmakuNotifyError={notifyError}
        onTogglePin={(msg) =>
          svc.updateDanmaku(wall.id, msg.id, { pinned: !msg.pinned })
        }
        onToggleAnswered={(msg) =>
          svc.updateDanmaku(wall.id, msg.id, { answered: !msg.answered })
        }
        onDelete={(msgId) => svc.deleteDanmaku(wall.id, msgId)}
      />

      {/* Persistent Classroom Danmaku Composer Bar */}
      <DanmakuBar
        enabled={wall.danmakuEnabled !== false}
        allowAnonymous={wall.danmakuAnonymous !== false}
        disabled={wall.status === "dismissed"}
        messageCount={danmaku.length}
        onSend={handleSendDanmaku}
        onOpenDrawer={() => setShowDanmakuDrawer(true)}
      />

      {/* Add Section Modal (Instructor) */}
      {showAddSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
            <h3 className="text-lg font-bold">新增課堂區段</h3>
            <form onSubmit={handleAddSectionSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  區段名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={newSecTitle}
                  onChange={(e) => setNewSecTitle(e.target.value)}
                  placeholder="例如：分組 QA 回饋"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  初始呈現狀態
                </label>
                <select
                  value={newSecVis}
                  onChange={(e) => setNewSecVis(e.target.value as SectionVisibility)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none"
                >
                  <option value="hidden">🔒 隱藏（稍後再逐步顯示）</option>
                  <option value="open">🟢 立即開放投稿</option>
                  <option value="locked">🔐 唯讀鎖定</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSection(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                >
                  建立區段
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Nickname Join Modal (Zero Registration) */}
      {showJoinModal && !user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-xl font-extrabold">加入《{wall.title}》</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              免註冊帳號！輸入你在這堂課想顯示的暱稱，即可發文、按讚、留言與參與互動。
            </p>
            <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
              <span className="font-extrabold text-amber-800">🏆 課堂加分規則：</span>
              貼文／留言／彈幕／即時互動 <b>+10</b>、按讚 <b>+5</b>、正解選擇題答對 <b>+40</b>、抽籤回答 <b>+10</b>、搶答成功 <b>+50</b>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                required
                autoFocus
                maxLength={30}
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                placeholder="輸入你的暱稱（例如：小美、Kevin）"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 sm:text-sm"
              />
              <button
                type="submit"
                disabled={joining || !nicknameInput.trim()}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white shadow transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {joining ? "加入中..." : "進入互動牆"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowJoinModal(false);
                  setDismissedPrompt(true);
                }}
                className="w-full py-1.5 text-xs font-medium text-slate-400 hover:text-slate-700"
              >
                先旁觀瀏覽，稍後再輸入暱稱
              </button>
            </form>
          </div>
        </div>
      )}

      <CopyrightFooter variant="wall" compact />
    </div>
  );
}
