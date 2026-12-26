import {
  ADMIN_EMAIL,
  POINTS_PER_ACTIVITY,
  POINTS_PER_CHOICE_CORRECT,
  POINTS_PER_COMMENT,
  POINTS_PER_DANMAKU,
  POINTS_PER_LIKE,
  POINTS_PER_POST,
} from "@/types/wallplus";
import type {
  Comment,
  DanmakuMessage,
  LiveActivity,
  LiveActivityResponse,
  Participant,
  PollVote,
  Post,
  QuestionBankItem,
  Reaction,
  Section,
  SectionVisibility,
  TakeawayDoc,
  Wall,
  WallStatus,
} from "@/types/wallplus";
import { generateId, generateWallCode } from "@/lib/utils";
import type {
  CreatePostInput,
  DuplicateWallOptions,
  UpdatePostInput,
  WallAdapter,
} from "./wall-service";

interface LocalDbState {
  walls: Record<string, Wall>;
  sections: Record<string, Section[]>;
  posts: Record<string, Post[]>;
  comments: Record<string, Comment[]>; // key: `${wallId}:${postId}`
  reactions: Record<string, Reaction[]>; // key: `${wallId}:${postId}`
  pollVotes: Record<string, PollVote[]>; // key: `${wallId}:${postId}`
  participants: Record<string, Participant[]>; // key: wallId
  activities?: Record<string, LiveActivity[]>; // key: wallId
  activityResponses?: Record<string, LiveActivityResponse[]>; // key: `${wallId}:${activityId}`
  questionBank?: Record<string, QuestionBankItem[]>; // key: wallId
  danmaku?: Record<string, DanmakuMessage[]>; // key: wallId
  takeaways: Record<string, TakeawayDoc>; // key: `${wallId}:draft` | `${wallId}:published`
}

const STORAGE_KEY = "wallplus_local_demo_db_v1";
const CHANNEL_NAME = "wallplus_local_sync";

let memoryState: LocalDbState | null = null;
const listeners = new Set<() => void>();
let bc: BroadcastChannel | null = null;

function createSeedState(): LocalDbState {
  const now = Date.now();
  const wallId = "demo-ai-workshop";
  const sec1 = "sec_warmup";
  const sec2 = "sec_ideation";
  const sec3 = "sec_prototype";
  const sec4 = "sec_reflection";

  const post1 = "post_intro_1";
  const post2 = "post_poll_1";
  const post3 = "post_idea_1";
  const post4 = "post_idea_2";
  const post5 = "post_hidden_sample";

  return {
    walls: {
      [wallId]: {
        id: wallId,
        title: "AI 互動工作坊：從靈感到原型實戰",
        description: "體驗 Wallplus 的 PPT 式逐步區段控制與課後 AI Takeaway 摘要",
        status: "active",
        themeId: "aurora",
        ownerEmail: ADMIN_EMAIL,
        takeawayStatus: "none",
        autoLockPrevious: true,
        createdAt: now - 3600_000,
        updatedAt: now - 600_000,
      },
    },
    sections: {
      [wallId]: [
        {
          id: sec1,
          wallId,
          title: "課前破冰與期望投票",
          description: "此步驟已完成，已鎖定為唯讀供大家回顧",
          order: 0,
          visibility: "locked",
          createdAt: now - 3500_000,
          updatedAt: now - 1800_000,
        },
        {
          id: sec2,
          wallId,
          title: "工作痛點腦力激盪",
          description: "現在開放投稿！請分享你最想用 AI 解決的日常流程",
          order: 1,
          visibility: "open",
          createdAt: now - 3400_000,
          updatedAt: now - 900_000,
        },
        {
          id: sec3,
          wallId,
          title: "實作原型與 3 分鐘成果錄影",
          description: "講師按下「下一步」後才會對學員顯示此區段",
          order: 2,
          visibility: "hidden",
          createdAt: now - 3300_000,
          updatedAt: now - 3300_000,
        },
        {
          id: sec4,
          wallId,
          title: "今日收穫與行動承諾",
          description: "課堂最後 10 分鐘開放，完成後將由講師執行「下課」產出 Takeaway",
          order: 3,
          visibility: "hidden",
          createdAt: now - 3200_000,
          updatedAt: now - 3200_000,
        },
      ],
    },
    posts: {
      [wallId]: [
        {
          id: post1,
          wallId,
          sectionId: sec1,
          authorUid: "demo_instructor",
          authorName: "示範講師",
          authorRole: "instructor",
          title: "歡迎來到 Wallplus 互動教室！",
          body: "大家可以先看這支短片了解今天的實作目標，等一下我們會一步一步開啟各個區段，完全不用擔心傳錯地方。",
          color: "violet",
          pinned: true,
          attachment: {
            type: "youtube",
            url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            youtubeId: "dQw4w9WgXcQ",
            title: "課程導覽影片範例",
          },
          likeCount: 6,
          commentCount: 1,
          createdAt: now - 3000_000,
          updatedAt: now - 3000_000,
        },
        {
          id: post2,
          wallId,
          sectionId: sec1,
          authorUid: "demo_instructor",
          authorName: "示範講師",
          authorRole: "instructor",
          title: "課前快速調查",
          body: "請問大家平常最常把 AI 用在哪一類任務？",
          color: "sky",
          pinned: false,
          attachment: { type: "poll" },
          poll: {
            question: "你目前最常使用 AI 協助哪項工作？",
            allowMultiple: false,
            options: [
              { id: "opt_1", label: "會議記錄與摘要整理" },
              { id: "opt_2", label: "簡報文案與教學設計" },
              { id: "opt_3", label: "程式開發與自動化工具" },
              { id: "opt_4", label: "剛起步，今天想全面認識" },
            ],
          },
          likeCount: 4,
          commentCount: 0,
          createdAt: now - 2800_000,
          updatedAt: now - 2800_000,
        },
        {
          id: post3,
          wallId,
          sectionId: sec2,
          authorUid: "student_alice",
          authorName: "怡君",
          authorRole: "student",
          title: "每次工作坊結束後整理白板重點都要花 2 小時",
          body: "以前用傳統便利貼牆，學員分享很多好點子，但下課後沒時間整理，學員也帶不走重點，超希望能有一鍵課後精華！",
          color: "amber",
          pinned: false,
          likeCount: 9,
          commentCount: 2,
          createdAt: now - 1200_000,
          updatedAt: now - 1200_000,
        },
        {
          id: post4,
          wallId,
          sectionId: sec2,
          authorUid: "student_kevin",
          authorName: "凱文",
          authorRole: "student",
          title: "學員常常把 Step 3 的作業貼到 Step 1",
          body: "如果老師可以像放映 PPT 一樣逐步解鎖區段，並自動鎖定上一個區段，課堂秩序跟專注度一定會好很多！",
          color: "emerald",
          pinned: false,
          likeCount: 7,
          commentCount: 1,
          createdAt: now - 900_000,
          updatedAt: now - 900_000,
        },
        {
          id: post5,
          wallId,
          sectionId: sec3,
          authorUid: "demo_instructor",
          authorName: "示範講師",
          authorRole: "instructor",
          title: "【講師課前範例】成果展示格式",
          body: "此區段目前為「隱藏」狀態，學員看不到；等老師按下「下一步」開放 Step 3 時，學員就能看到這張範例卡片！",
          color: "rose",
          pinned: true,
          likeCount: 0,
          commentCount: 0,
          createdAt: now - 2500_000,
          updatedAt: now - 2500_000,
        },
      ],
    },
    comments: {
      [`${wallId}:${post1}`]: [
        {
          id: "c_1",
          postId: post1,
          authorUid: "student_alice",
          authorName: "怡君",
          authorRole: "student",
          text: "掃 QR Code 直接輸暱稱就能進來超方便！",
          createdAt: now - 2700_000,
        },
      ],
      [`${wallId}:${post3}`]: [
        {
          id: "c_2",
          postId: post3,
          authorUid: "student_kevin",
          authorName: "凱文",
          authorRole: "student",
          text: "完全同感！如果有 PDF 可以下載回去給主管看就太棒了。",
          createdAt: now - 1000_000,
        },
        {
          id: "c_3",
          postId: post3,
          authorUid: "demo_instructor",
          authorName: "示範講師",
          authorRole: "instructor",
          text: "今天下課時我會直接按「下課」指令產出 Takeaway 給大家帶回去！",
          createdAt: now - 800_000,
        },
      ],
      [`${wallId}:${post4}`]: [
        {
          id: "c_4",
          postId: post4,
          authorUid: "student_mira",
          authorName: "Mira",
          authorRole: "student",
          text: "而且前一個步驟變成唯讀鎖定，還是看得到同學靈感又不會貼錯！",
          createdAt: now - 700_000,
        },
      ],
    },
    reactions: {
      [`${wallId}:${post3}`]: [
        { uid: "student_kevin", emoji: "❤️", createdAt: now - 1100_000 },
        { uid: "student_mira", emoji: "❤️", createdAt: now - 1050_000 },
      ],
    },
    pollVotes: {
      [`${wallId}:${post2}`]: [
        { uid: "student_alice", optionIds: ["opt_1"], voterName: "怡君", updatedAt: now - 2400_000 },
        { uid: "student_kevin", optionIds: ["opt_3"], voterName: "凱文", updatedAt: now - 2300_000 },
        { uid: "student_mira", optionIds: ["opt_2"], voterName: "Mira", updatedAt: now - 2200_000 },
        { uid: "student_leo", optionIds: ["opt_1"], voterName: "Leo", updatedAt: now - 2100_000 },
        { uid: "student_amy", optionIds: ["opt_2"], voterName: "Amy", updatedAt: now - 2000_000 },
      ],
    },
    participants: {
      [wallId]: [
        { uid: "student_alice", nickname: "怡君", joinedAt: now - 2900_000, lastActiveAt: now - 800_000 },
        { uid: "student_kevin", nickname: "凱文", joinedAt: now - 2850_000, lastActiveAt: now - 900_000 },
        { uid: "student_mira", nickname: "Mira", joinedAt: now - 2700_000, lastActiveAt: now - 700_000 },
        { uid: "student_leo", nickname: "Leo", joinedAt: now - 2600_000, lastActiveAt: now - 2100_000 },
        { uid: "student_amy", nickname: "Amy", joinedAt: now - 2500_000, lastActiveAt: now - 2000_000 },
      ],
    },
    takeaways: {},
  };
}

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!bc) {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = () => {
      memoryState = null;
      notifyAll();
    };
  }
  return bc;
}

function loadState(): LocalDbState {
  if (memoryState) return memoryState;
  if (typeof window === "undefined") {
    memoryState = createSeedState();
    return memoryState;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      memoryState = JSON.parse(raw) as LocalDbState;
      return memoryState;
    }
  } catch {
    // fallback to seed
  }
  memoryState = createSeedState();
  saveState(memoryState, false);
  return memoryState;
}

function saveState(next: LocalDbState, broadcast = true) {
  memoryState = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Large binary blobs (e.g. recorded video) can exceed localStorage ~5MB quota;
      // keep live in memory so demo session continues smoothly.
    }
    if (broadcast) {
      getChannel()?.postMessage({ type: "sync", ts: Date.now() });
    }
  }
  notifyAll();
}

function notifyAll() {
  listeners.forEach((fn) => fn());
}

function subscribe(fn: () => void): () => void {
  if (typeof window !== "undefined") {
    getChannel();
  }
  listeners.add(fn);
  fn();
  return () => {
    listeners.delete(fn);
  };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const localAdapter: WallAdapter = {
  subscribeWalls(cb) {
    return subscribe(() => {
      const s = loadState();
      const list = Object.values(s.walls).sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    });
  },

  subscribeWall(wallId, cb) {
    return subscribe(() => {
      const s = loadState();
      cb(s.walls[wallId] ? { ...s.walls[wallId] } : null);
    });
  },

  async createWall(input) {
    const s = loadState();
    const now = Date.now();
    const wallId = generateWallCode();
    const wall: Wall = {
      id: wallId,
      title: input.title,
      description: input.description,
      status: "active",
      themeId: input.themeId,
      ownerEmail: input.ownerEmail,
      takeawayStatus: "none",
      autoLockPrevious: true,
      createdAt: now,
      updatedAt: now,
    };
    const initial = input.initialSections?.length
      ? input.initialSections
      : [
          { title: "課前暖身與自我介紹", description: "請分享你的暱稱與今天最想收穫的事", visibility: "open" as SectionVisibility },
          { title: "核心主題探索", description: "待講師開放後開始互動", visibility: "hidden" as SectionVisibility },
          { title: "實作成果分享", description: "上傳作品、截圖或 3 分鐘內錄影", visibility: "hidden" as SectionVisibility },
        ];

    const sections: Section[] = initial.map((sec, idx) => ({
      id: generateId("sec"),
      wallId,
      title: sec.title,
      description: sec.description,
      order: idx,
      visibility: sec.visibility,
      createdAt: now + idx,
      updatedAt: now + idx,
    }));

    saveState({
      ...s,
      walls: { ...s.walls, [wallId]: wall },
      sections: { ...s.sections, [wallId]: sections },
      posts: { ...s.posts, [wallId]: [] },
      participants: { ...s.participants, [wallId]: [] },
    });
    return wall;
  },

  async updateWall(wallId, patch) {
    const s = loadState();
    const existing = s.walls[wallId];
    if (!existing) return;
    saveState({
      ...s,
      walls: {
        ...s.walls,
        [wallId]: { ...existing, ...patch, updatedAt: Date.now() },
      },
    });
  },

  async deleteWall(wallId) {
    const s = loadState();
    const walls = { ...s.walls };
    delete walls[wallId];
    saveState({ ...s, walls });
  },

  async upgradeWallToShortCode(oldWallId) {
    const s = loadState();
    const oldWall = s.walls[oldWallId];
    if (!oldWall) throw new Error("找不到原課程牆");
    const newWallId = generateWallCode();
    const now = Date.now();

    const walls = { ...s.walls };
    delete walls[oldWallId];
    walls[newWallId] = { ...oldWall, id: newWallId, updatedAt: now };

    const sections = { ...s.sections };
    sections[newWallId] = (sections[oldWallId] || []).map((sec) => ({
      ...sec,
      wallId: newWallId,
    }));
    delete sections[oldWallId];

    const posts = { ...s.posts };
    posts[newWallId] = (posts[oldWallId] || []).map((p) => ({
      ...p,
      wallId: newWallId,
    }));
    delete posts[oldWallId];

    saveState({ ...s, walls, sections, posts });
    return newWallId;
  },

  async duplicateWall(options: DuplicateWallOptions) {
    const s = loadState();
    const srcWall = s.walls[options.sourceWallId];
    if (!srcWall) throw new Error("找不到要複製的來源課程牆");

    const newWallId = generateWallCode();
    const now = Date.now();
    const newWall: Wall = {
      ...srcWall,
      id: newWallId,
      title: options.newTitle.trim() || `${srcWall.title}（複製）`,
      status: "active",
      takeawayStatus: "none",
      createdAt: now,
      updatedAt: now,
    };

    const srcSections = [...(s.sections[options.sourceWallId] || [])].sort(
      (a, b) => a.order - b.order
    );
    const secIdMap = new Map<string, string>();
    const newSections: Section[] = srcSections.map((sec, idx) => {
      const newSecId = generateId("sec");
      secIdMap.set(sec.id, newSecId);
      return {
        ...sec,
        id: newSecId,
        wallId: newWallId,
        order: idx,
        visibility: options.resetSectionProgress
          ? idx === 0
            ? "open"
            : "hidden"
          : sec.visibility,
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });

    const newPosts: Post[] = [];
    const nextComments = { ...s.comments };

    if (options.copyPosts !== "none") {
      const srcPosts = s.posts[options.sourceWallId] || [];
      for (const p of srcPosts) {
        if (!secIdMap.has(p.sectionId)) continue;
        if (options.copyPosts === "instructor_only" && p.authorRole !== "instructor") {
          continue;
        }
        const newPostId = generateId("post");
        const srcCmts = s.comments[`${options.sourceWallId}:${p.id}`] || [];
        if (options.copyComments && srcCmts.length > 0) {
          nextComments[`${newWallId}:${newPostId}`] = srcCmts.map((c) => ({
            ...c,
            id: generateId("cmt"),
            postId: newPostId,
          }));
        }
        newPosts.push({
          ...p,
          id: newPostId,
          wallId: newWallId,
          sectionId: secIdMap.get(p.sectionId)!,
          likeCount: 0,
          commentCount: options.copyComments ? srcCmts.length : 0,
          updatedAt: now,
        });
      }
    }

    const newQuestionBank: QuestionBankItem[] =
      options.copyQuestionBank !== false
        ? [...(s.questionBank?.[options.sourceWallId] || [])]
            .sort((a, b) => a.order - b.order)
            .map((item, idx) => ({
              ...item,
              id: generateId("qb"),
              wallId: newWallId,
              order: idx,
              launchedCount: 0,
              lastLaunchedAt: undefined,
              createdAt: now + idx,
              updatedAt: now + idx,
            }))
        : [];

    saveState({
      ...s,
      walls: { ...s.walls, [newWallId]: newWall },
      sections: { ...s.sections, [newWallId]: newSections },
      posts: { ...s.posts, [newWallId]: newPosts },
      comments: nextComments,
      participants: { ...s.participants, [newWallId]: [] },
      questionBank: {
        ...(s.questionBank || {}),
        [newWallId]: newQuestionBank,
      },
    });

    return newWall;
  },

  subscribeSections(wallId, includeHidden, cb) {
    return subscribe(() => {
      const s = loadState();
      const list = [...(s.sections[wallId] || [])]
        .filter((sec) => includeHidden || sec.visibility !== "hidden")
        .sort((a, b) => a.order - b.order);
      cb(list);
    });
  },

  async createSection(wallId, input) {
    const s = loadState();
    const now = Date.now();
    const sec: Section = {
      id: generateId("sec"),
      wallId,
      title: input.title,
      description: input.description || "",
      order: input.order,
      visibility: input.visibility || "hidden",
      createdAt: now,
      updatedAt: now,
    };
    saveState({
      ...s,
      sections: {
        ...s.sections,
        [wallId]: [...(s.sections[wallId] || []), sec],
      },
    });
    return sec;
  },

  async updateSection(wallId, sectionId, patch) {
    const s = loadState();
    const list = (s.sections[wallId] || []).map((sec) =>
      sec.id === sectionId ? { ...sec, ...patch, updatedAt: Date.now() } : sec
    );
    saveState({
      ...s,
      sections: { ...s.sections, [wallId]: list },
    });
  },

  async deleteSection(wallId, sectionId) {
    const s = loadState();
    saveState({
      ...s,
      sections: {
        ...s.sections,
        [wallId]: (s.sections[wallId] || []).filter((sec) => sec.id !== sectionId),
      },
    });
  },

  async batchUpdateSectionVisibilities(wallId, updates) {
    const s = loadState();
    const map = new Map(updates.map((u) => [u.sectionId, u.visibility]));
    const now = Date.now();
    const list = (s.sections[wallId] || []).map((sec) =>
      map.has(sec.id)
        ? { ...sec, visibility: map.get(sec.id)!, updatedAt: now }
        : sec
    );
    saveState({
      ...s,
      sections: { ...s.sections, [wallId]: list },
    });
  },

  async reorderSections(wallId, orderedSectionIds) {
    const s = loadState();
    const orderMap = new Map(orderedSectionIds.map((id, idx) => [id, idx]));
    const now = Date.now();
    const list = (s.sections[wallId] || []).map((sec) =>
      orderMap.has(sec.id)
        ? { ...sec, order: orderMap.get(sec.id)!, updatedAt: now }
        : sec
    );
    saveState({
      ...s,
      sections: { ...s.sections, [wallId]: list },
    });
  },

  subscribePosts(wallId, cb) {
    return subscribe(() => {
      const s = loadState();
      const list = [...(s.posts[wallId] || [])].sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    });
  },

  async createPost(input: CreatePostInput) {
    const s = loadState();
    const now = Date.now();
    const post: Post = {
      id: generateId("post"),
      wallId: input.wallId,
      sectionId: input.sectionId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      authorRole: input.authorRole,
      title: input.title,
      body: input.body,
      color: input.color,
      pinned: false,
      attachment: input.attachment,
      poll: input.poll,
      likeCount: 0,
      commentCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const curParticipants = s.participants[input.wallId] || [];
    const nextParticipants =
      input.authorRole === "student"
        ? (() => {
            const exists = curParticipants.some((p) => p.uid === input.authorUid);
            if (exists) {
              return curParticipants.map((p) =>
                p.uid === input.authorUid
                  ? {
                      ...p,
                      nickname: input.authorName,
                      lastActiveAt: now,
                      score: (p.score || 0) + POINTS_PER_POST,
                      postCount: (p.postCount || 0) + 1,
                    }
                  : p
              );
            }
            return [
              ...curParticipants,
              {
                uid: input.authorUid,
                nickname: input.authorName,
                joinedAt: now,
                lastActiveAt: now,
                score: POINTS_PER_POST,
                postCount: 1,
                danmakuCount: 0,
                bonusPoints: 0,
              },
            ];
          })()
        : curParticipants;

    saveState({
      ...s,
      posts: {
        ...s.posts,
        [input.wallId]: [post, ...(s.posts[input.wallId] || [])],
      },
      participants: {
        ...s.participants,
        [input.wallId]: nextParticipants,
      },
    });
    return post;
  },

  async updatePost(wallId, postId, patch: UpdatePostInput) {
    const s = loadState();
    const list = (s.posts[wallId] || []).map((p) =>
      p.id === postId ? { ...p, ...patch, updatedAt: Date.now() } : p
    );
    saveState({
      ...s,
      posts: { ...s.posts, [wallId]: list },
    });
  },

  async deletePost(wallId, postId) {
    const s = loadState();
    saveState({
      ...s,
      posts: {
        ...s.posts,
        [wallId]: (s.posts[wallId] || []).filter((p) => p.id !== postId),
      },
    });
  },

  async reorderPostsInSection(wallId, orderedPostIds) {
    const s = loadState();
    const orderMap = new Map(orderedPostIds.map((id, idx) => [id, idx]));
    const now = Date.now();
    const nextPosts = (s.posts[wallId] || []).map((p) =>
      orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id)!, updatedAt: now } : p
    );
    saveState({
      ...s,
      posts: { ...s.posts, [wallId]: nextPosts },
    });
  },

  subscribeComments(wallId, postId, cb) {
    return subscribe(() => {
      const s = loadState();
      const key = `${wallId}:${postId}`;
      cb([...(s.comments[key] || [])].sort((a, b) => a.createdAt - b.createdAt));
    });
  },

  async getAllCommentsForWall(wallId, postIds) {
    const s = loadState();
    const res: Record<string, Comment[]> = {};
    for (const postId of postIds) {
      res[postId] = [...(s.comments[`${wallId}:${postId}`] || [])];
    }
    return res;
  },

  async addComment(wallId, postId, input) {
    const s = loadState();
    const key = `${wallId}:${postId}`;
    const comment: Comment = {
      id: generateId("cmt"),
      postId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      authorRole: input.authorRole,
      text: input.text,
      attachment: input.attachment,
      createdAt: Date.now(),
    };
    const now = comment.createdAt;
    const nextComments = [...(s.comments[key] || []), comment];
    const nextPosts = (s.posts[wallId] || []).map((p) =>
      p.id === postId ? { ...p, commentCount: nextComments.length } : p
    );
    const curParticipants = s.participants[wallId] || [];
    const nextParticipants =
      input.authorRole === "student"
        ? (() => {
            const exists = curParticipants.some((p) => p.uid === input.authorUid);
            if (exists) {
              return curParticipants.map((p) =>
                p.uid === input.authorUid
                  ? {
                      ...p,
                      nickname: input.authorName,
                      lastActiveAt: now,
                      score: (p.score || 0) + POINTS_PER_COMMENT,
                      commentCount: (p.commentCount || 0) + 1,
                    }
                  : p
              );
            }
            return [
              ...curParticipants,
              {
                uid: input.authorUid,
                nickname: input.authorName,
                joinedAt: now,
                lastActiveAt: now,
                score: POINTS_PER_COMMENT,
                postCount: 0,
                commentCount: 1,
                likeCount: 0,
                danmakuCount: 0,
                activityCount: 0,
                activityPoints: 0,
                bonusPoints: 0,
              },
            ];
          })()
        : curParticipants;

    saveState({
      ...s,
      comments: { ...s.comments, [key]: nextComments },
      posts: { ...s.posts, [wallId]: nextPosts },
      participants: { ...s.participants, [wallId]: nextParticipants },
    });
  },

  async deleteComment(wallId, postId, commentId) {
    const s = loadState();
    const key = `${wallId}:${postId}`;
    const nextComments = (s.comments[key] || []).filter((c) => c.id !== commentId);
    const nextPosts = (s.posts[wallId] || []).map((p) =>
      p.id === postId ? { ...p, commentCount: nextComments.length } : p
    );
    saveState({
      ...s,
      comments: { ...s.comments, [key]: nextComments },
      posts: { ...s.posts, [wallId]: nextPosts },
    });
  },

  subscribeReactions(wallId, postId, cb) {
    return subscribe(() => {
      const s = loadState();
      cb([...(s.reactions[`${wallId}:${postId}`] || [])]);
    });
  },

  async toggleReaction(wallId, postId, uid, emoji = "❤️", options) {
    const s = loadState();
    const key = `${wallId}:${postId}`;
    const current = s.reactions[key] || [];
    const alreadyLiked = current.some((r) => r.uid === uid);
    const targetLiked =
      typeof options?.desiredLiked === "boolean"
        ? options.desiredLiked
        : !alreadyLiked;

    if (targetLiked === alreadyLiked) {
      return alreadyLiked;
    }

    const now = Date.now();
    const nextReactions = targetLiked
      ? [...current, { uid, emoji, createdAt: now }]
      : current.filter((r) => r.uid !== uid);
    const delta = targetLiked ? 1 : -1;
    const nextPosts = (s.posts[wallId] || []).map((p) =>
      p.id === postId ? { ...p, likeCount: Math.max(0, p.likeCount + delta) } : p
    );

    const curParticipants = s.participants[wallId] || [];
    const nextParticipants = options?.awardPoints
      ? (() => {
          const pExists = curParticipants.some((p) => p.uid === uid);
          const ptsDelta = targetLiked ? POINTS_PER_LIKE : -POINTS_PER_LIKE;
          if (pExists) {
            return curParticipants.map((p) =>
              p.uid === uid
                ? {
                    ...p,
                    lastActiveAt: now,
                    score: Math.max(0, (p.score || 0) + ptsDelta),
                    likeCount: Math.max(0, (p.likeCount || 0) + delta),
                  }
                : p
            );
          }
          if (!targetLiked) return curParticipants;
          return [
            ...curParticipants,
            {
              uid,
              nickname: options.nickname || "學員",
              joinedAt: now,
              lastActiveAt: now,
              score: POINTS_PER_LIKE,
              postCount: 0,
              commentCount: 0,
              likeCount: 1,
              danmakuCount: 0,
              activityCount: 0,
              activityPoints: 0,
              bonusPoints: 0,
            },
          ];
        })()
      : curParticipants;

    saveState({
      ...s,
      reactions: { ...s.reactions, [key]: nextReactions },
      posts: { ...s.posts, [wallId]: nextPosts },
      participants: { ...s.participants, [wallId]: nextParticipants },
    });
    return targetLiked;
  },

  subscribePollVotes(wallId, postId, cb) {
    return subscribe(() => {
      const s = loadState();
      cb([...(s.pollVotes[`${wallId}:${postId}`] || [])]);
    });
  },

  async getAllPollVotesForWall(wallId, postIds) {
    const s = loadState();
    const res: Record<string, PollVote[]> = {};
    for (const postId of postIds) {
      res[postId] = [...(s.pollVotes[`${wallId}:${postId}`] || [])];
    }
    return res;
  },

  async castPollVote(wallId, postId, uid, voterName, optionIds) {
    const s = loadState();
    const key = `${wallId}:${postId}`;
    const current = (s.pollVotes[key] || []).filter((v) => v.uid !== uid);
    const nextVotes: PollVote[] = [
      ...current,
      { uid, optionIds, voterName, updatedAt: Date.now() },
    ];
    saveState({
      ...s,
      pollVotes: { ...s.pollVotes, [key]: nextVotes },
    });
  },

  subscribeParticipants(wallId, cb) {
    return subscribe(() => {
      const s = loadState();
      cb([...(s.participants[wallId] || [])]);
    });
  },

  subscribeParticipant(wallId, uid, cb) {
    return subscribe(() => {
      const s = loadState();
      const found = (s.participants[wallId] || []).find((p) => p.uid === uid) || null;
      cb(found ? { ...found } : null);
    });
  },

  async registerParticipant(wallId, uid, nickname) {
    const s = loadState();
    const now = Date.now();
    const current = s.participants[wallId] || [];
    const idx = current.findIndex((p) => p.uid === uid);
    const next =
      idx >= 0
        ? current.map((p, i) => (i === idx ? { ...p, nickname, lastActiveAt: now } : p))
        : [
            ...current,
            {
              uid,
              nickname,
              joinedAt: now,
              lastActiveAt: now,
              score: 0,
              postCount: 0,
              danmakuCount: 0,
              bonusPoints: 0,
            },
          ];
    saveState({
      ...s,
      participants: { ...s.participants, [wallId]: next },
    });
  },

  async awardBonusPoints(wallId, uid, deltaPoints) {
    const s = loadState();
    const now = Date.now();
    const current = s.participants[wallId] || [];
    const next = current.map((p) =>
      p.uid === uid
        ? {
            ...p,
            bonusPoints: Math.max(0, (p.bonusPoints || 0) + deltaPoints),
            score: Math.max(0, (p.score || 0) + deltaPoints),
            lastActiveAt: now,
          }
        : p
    );
    saveState({
      ...s,
      participants: { ...s.participants, [wallId]: next },
    });
  },

  async claimBuzzer(wallId, buzzerId, uid, nickname) {
    const s = loadState();
    const w = s.walls[wallId];
    if (!w || !w.buzzer || w.buzzer.id !== buzzerId) return { won: false };
    if (w.buzzer.status !== "open") {
      return {
        won: w.buzzer.winnerUid === uid,
        winnerName: w.buzzer.winnerName || undefined,
        elapsedMs: w.buzzer.elapsedMs ?? undefined,
      };
    }
    const now = Date.now();
    const elapsedMs = Math.max(0, now - w.buzzer.startedAt);
    saveState({
      ...s,
      walls: {
        ...s.walls,
        [wallId]: {
          ...w,
          buzzer: {
            ...w.buzzer,
            status: "claimed",
            winnerUid: uid,
            winnerName: nickname,
            claimedAt: now,
            elapsedMs,
          },
          updatedAt: now,
        },
      },
    });
    return { won: true, winnerName: nickname, elapsedMs };
  },

  async uploadMedia(_wallId, _authorUid, file, fileName) {
    const url =
      file.size <= 2 * 1024 * 1024
        ? await blobToDataUrl(file)
        : URL.createObjectURL(file);
    return {
      url,
      fileName,
      mimeType: file.type || "application/octet-stream",
      fileSize: file.size,
    };
  },

  subscribeActivities(wallId, cb) {
    return subscribe(() => {
      const s = loadState();
      const list = [...(s.activities?.[wallId] || [])].sort(
        (a, b) => b.createdAt - a.createdAt
      );
      cb(list);
    });
  },

  async createActivity(wallId, input) {
    const s = loadState();
    const now = Date.now();
    const act: LiveActivity = {
      id: generateId("act"),
      wallId,
      type: input.type,
      title: input.title.trim(),
      prompt: input.prompt?.trim() || undefined,
      screenshotUrl: input.screenshotUrl || undefined,
      options: input.options,
      allowMultiple: input.allowMultiple,
      correctOptions: input.correctOptions,
      ratingMax: input.ratingMax,
      hasCorrectOrder: input.hasCorrectOrder,
      dragDropConfig: input.dragDropConfig,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    const existingWall = s.walls[wallId];
    saveState({
      ...s,
      activities: {
        ...(s.activities || {}),
        [wallId]: [act, ...(s.activities?.[wallId] || [])],
      },
      walls: existingWall
        ? { ...s.walls, [wallId]: { ...existingWall, activeActivityId: act.id, updatedAt: now } }
        : s.walls,
    });
    return act;
  },

  async updateActivity(wallId, activityId, patch) {
    const s = loadState();
    const now = Date.now();
    const list = (s.activities?.[wallId] || []).map((a) =>
      a.id === activityId ? { ...a, ...patch, updatedAt: now } : a
    );
    const existingWall = s.walls[wallId];
    const nextWall =
      existingWall && patch.status === "closed"
        ? { ...existingWall, activeActivityId: null, updatedAt: now }
        : existingWall && patch.status === "active"
          ? { ...existingWall, activeActivityId: activityId, updatedAt: now }
          : existingWall;
    saveState({
      ...s,
      activities: { ...(s.activities || {}), [wallId]: list },
      walls: nextWall ? { ...s.walls, [wallId]: nextWall } : s.walls,
    });
  },

  async deleteActivity(wallId, activityId) {
    const s = loadState();
    const nextRes = { ...(s.activityResponses || {}) };
    delete nextRes[`${wallId}:${activityId}`];
    saveState({
      ...s,
      activities: {
        ...(s.activities || {}),
        [wallId]: (s.activities?.[wallId] || []).filter((a) => a.id !== activityId),
      },
      activityResponses: nextRes,
    });
  },

  subscribeActivityResponses(wallId, activityId, cb) {
    return subscribe(() => {
      const s = loadState();
      cb([...(s.activityResponses?.[`${wallId}:${activityId}`] || [])]);
    });
  },

  async getMyActivityResponse(wallId, activityId, uid) {
    const s = loadState();
    const list = s.activityResponses?.[`${wallId}:${activityId}`] || [];
    return list.find((r) => r.uid === uid) || null;
  },

  async getAllActivityResponsesForWall(wallId, activityIds) {
    const s = loadState();
    const res: Record<string, LiveActivityResponse[]> = {};
    for (const id of activityIds) {
      res[id] = [...(s.activityResponses?.[`${wallId}:${id}`] || [])];
    }
    return res;
  },

  async submitActivityResponse(wallId, activityId, response, options) {
    const s = loadState();
    const key = `${wallId}:${activityId}`;
    const now = Date.now();
    const existingList = s.activityResponses?.[key] || [];
    const prevResp = existingList.find((r) => r.uid === response.uid);
    const others = existingList.filter((r) => r.uid !== response.uid);

    const shouldAward = options?.awardPoints !== false;
    const targetPoints = shouldAward
      ? response.isCorrect === true
        ? POINTS_PER_CHOICE_CORRECT
        : POINTS_PER_ACTIVITY
      : 0;
    const prevPoints = prevResp?.awardedPoints || 0;
    const delta = targetPoints - prevPoints;
    const isFirstResponse = !prevResp;

    const curParticipants = s.participants[wallId] || [];
    const nextParticipants =
      shouldAward && (delta !== 0 || isFirstResponse)
        ? (() => {
            const pExists = curParticipants.some((p) => p.uid === response.uid);
            if (pExists) {
              return curParticipants.map((p) =>
                p.uid === response.uid
                  ? {
                      ...p,
                      nickname: response.authorName || p.nickname,
                      lastActiveAt: now,
                      score: Math.max(0, (p.score || 0) + delta),
                      activityCount:
                        (p.activityCount || 0) + (isFirstResponse ? 1 : 0),
                      activityPoints: Math.max(
                        0,
                        (p.activityPoints || 0) + delta
                      ),
                    }
                  : p
              );
            }
            return [
              ...curParticipants,
              {
                uid: response.uid,
                nickname: response.authorName || "學員",
                joinedAt: now,
                lastActiveAt: now,
                score: targetPoints,
                postCount: 0,
                commentCount: 0,
                likeCount: 0,
                danmakuCount: 0,
                activityCount: 1,
                activityPoints: targetPoints,
                bonusPoints: 0,
              },
            ];
          })()
        : curParticipants;

    saveState({
      ...s,
      activityResponses: {
        ...(s.activityResponses || {}),
        [key]: [
          ...others,
          {
            ...response,
            awardedPoints: shouldAward ? targetPoints : undefined,
            updatedAt: now,
          },
        ],
      },
      participants: { ...s.participants, [wallId]: nextParticipants },
    });
  },

  async gradeActivityResponse(wallId, activityId, uid, isCorrect) {
    const s = loadState();
    const key = `${wallId}:${activityId}`;
    const now = Date.now();
    const list = s.activityResponses?.[key] || [];
    const target = list.find((r) => r.uid === uid);
    if (!target) return;

    const prevAwarded =
      typeof target.awardedPoints === "number"
        ? target.awardedPoints
        : POINTS_PER_ACTIVITY;
    const targetPoints =
      isCorrect === true ? POINTS_PER_CHOICE_CORRECT : POINTS_PER_ACTIVITY;
    const delta = targetPoints - prevAwarded;

    const nextList = list.map((r) => {
      if (r.uid !== uid) return r;
      const updated: LiveActivityResponse = {
        ...r,
        awardedPoints: targetPoints,
        updatedAt: now,
      };
      if (isCorrect === null) {
        delete updated.isCorrect;
      } else {
        updated.isCorrect = isCorrect;
      }
      return updated;
    });

    const nextParticipants =
      delta !== 0
        ? (s.participants[wallId] || []).map((p) =>
            p.uid === uid
              ? {
                  ...p,
                  score: Math.max(0, (p.score || 0) + delta),
                  activityPoints: Math.max(0, (p.activityPoints || 0) + delta),
                  lastActiveAt: now,
                }
              : p
          )
        : s.participants[wallId] || [];

    saveState({
      ...s,
      activityResponses: {
        ...(s.activityResponses || {}),
        [key]: nextList,
      },
      participants: { ...s.participants, [wallId]: nextParticipants },
    });
  },

  subscribeQuestionBank(wallId, cb) {
    return subscribe(() => {
      const s = loadState();
      const list = [...(s.questionBank?.[wallId] || [])].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt
      );
      cb(list);
    });
  },

  async createQuestionBankItem(wallId, input) {
    const s = loadState();
    const now = Date.now();
    const existing = s.questionBank?.[wallId] || [];
    const item: QuestionBankItem = {
      id: generateId("qb"),
      wallId,
      type: input.type,
      title: input.title.trim(),
      prompt: input.prompt?.trim() || undefined,
      screenshotUrl: input.screenshotUrl || undefined,
      options: input.options,
      allowMultiple: input.allowMultiple,
      correctOptions: input.correctOptions,
      ratingMax: input.ratingMax,
      hasCorrectOrder: input.hasCorrectOrder,
      dragDropConfig: input.dragDropConfig,
      teacherNote: input.teacherNote?.trim() || undefined,
      order: typeof input.order === "number" ? input.order : existing.length,
      launchedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    saveState({
      ...s,
      questionBank: {
        ...(s.questionBank || {}),
        [wallId]: [...existing, item],
      },
    });
    return item;
  },

  async updateQuestionBankItem(wallId, itemId, patch) {
    const s = loadState();
    const now = Date.now();
    const list = (s.questionBank?.[wallId] || []).map((item) => {
      if (item.id !== itemId) return item;
      const next: QuestionBankItem = { ...item, updatedAt: now };
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        if (v === null) {
          delete (next as unknown as Record<string, unknown>)[k];
        } else {
          (next as unknown as Record<string, unknown>)[k] = v;
        }
      }
      return next;
    });
    saveState({
      ...s,
      questionBank: {
        ...(s.questionBank || {}),
        [wallId]: list,
      },
    });
  },

  async deleteQuestionBankItem(wallId, itemId) {
    const s = loadState();
    saveState({
      ...s,
      questionBank: {
        ...(s.questionBank || {}),
        [wallId]: (s.questionBank?.[wallId] || []).filter((i) => i.id !== itemId),
      },
    });
  },

  async reorderQuestionBank(wallId, orderedItemIds) {
    const s = loadState();
    const now = Date.now();
    const rankMap = new Map(orderedItemIds.map((id, idx) => [id, idx]));
    const list = (s.questionBank?.[wallId] || [])
      .map((item) =>
        rankMap.has(item.id)
          ? { ...item, order: rankMap.get(item.id)!, updatedAt: now }
          : item
      )
      .sort((a, b) => a.order - b.order);
    saveState({
      ...s,
      questionBank: {
        ...(s.questionBank || {}),
        [wallId]: list,
      },
    });
  },

  subscribeDanmaku(wallId, cb, limitCount = 60) {
    return subscribe(() => {
      const s = loadState();
      const list = [...(s.danmaku?.[wallId] || [])]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limitCount);
      cb(list);
    });
  },

  async getAllDanmakuForWall(wallId) {
    const s = loadState();
    return [...(s.danmaku?.[wallId] || [])].sort((a, b) => a.createdAt - b.createdAt);
  },

  async sendDanmaku(wallId, input) {
    const s = loadState();
    const msg: DanmakuMessage = {
      id: generateId("dm"),
      wallId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      isAnonymous: input.isAnonymous,
      text: input.text.trim().slice(0, 120),
      color: input.color,
      pinned: false,
      answered: false,
      createdAt: Date.now(),
    };
    const now = msg.createdAt;
    const curParticipants = s.participants[wallId] || [];
    const nextParticipants =
      input.awardPoints !== false
        ? (() => {
            const exists = curParticipants.some((p) => p.uid === input.authorUid);
            if (exists) {
              return curParticipants.map((p) =>
                p.uid === input.authorUid
                  ? {
                      ...p,
                      nickname: input.authorName,
                      lastActiveAt: now,
                      score: (p.score || 0) + POINTS_PER_DANMAKU,
                      danmakuCount: (p.danmakuCount || 0) + 1,
                    }
                  : p
              );
            }
            return [
              ...curParticipants,
              {
                uid: input.authorUid,
                nickname: input.authorName,
                joinedAt: now,
                lastActiveAt: now,
                score: POINTS_PER_DANMAKU,
                postCount: 0,
                danmakuCount: 1,
                bonusPoints: 0,
              },
            ];
          })()
        : curParticipants;

    saveState({
      ...s,
      danmaku: {
        ...(s.danmaku || {}),
        [wallId]: [msg, ...(s.danmaku?.[wallId] || [])],
      },
      participants: {
        ...s.participants,
        [wallId]: nextParticipants,
      },
    });
    return msg;
  },

  async updateDanmaku(wallId, msgId, patch) {
    const s = loadState();
    const list = (s.danmaku?.[wallId] || []).map((m) =>
      m.id === msgId ? { ...m, ...patch } : m
    );
    saveState({
      ...s,
      danmaku: { ...(s.danmaku || {}), [wallId]: list },
    });
  },

  async deleteDanmaku(wallId, msgId) {
    const s = loadState();
    const list = (s.danmaku?.[wallId] || []).filter((m) => m.id !== msgId);
    saveState({
      ...s,
      danmaku: { ...(s.danmaku || {}), [wallId]: list },
    });
  },

  subscribeTakeaway(wallId, kind, cb) {
    return subscribe(() => {
      const s = loadState();
      const doc = s.takeaways[`${wallId}:${kind}`] || null;
      cb(doc ? { ...doc } : null);
    });
  },

  async saveTakeawayDraft(wallId, takeawayDoc) {
    const s = loadState();
    const existingWall = s.walls[wallId];
    if (!existingWall) return;
    saveState({
      ...s,
      takeaways: {
        ...s.takeaways,
        [`${wallId}:draft`]: { ...takeawayDoc, status: "draft", updatedAt: Date.now() },
      },
      walls: {
        ...s.walls,
        [wallId]: { ...existingWall, takeawayStatus: "draft", updatedAt: Date.now() },
      },
    });
  },

  async publishTakeaway(wallId, takeawayDoc) {
    const s = loadState();
    const existingWall = s.walls[wallId];
    if (!existingWall) return;
    const now = Date.now();
    const published: TakeawayDoc = {
      ...takeawayDoc,
      status: "published",
      publishedAt: now,
      updatedAt: now,
    };
    saveState({
      ...s,
      takeaways: {
        ...s.takeaways,
        [`${wallId}:published`]: published,
      },
      walls: {
        ...s.walls,
        [wallId]: {
          ...existingWall,
          takeawayStatus: "published",
          status: "dismissed",
          updatedAt: now,
        },
      },
    });
  },

  async setWallStatus(wallId, status: WallStatus) {
    const s = loadState();
    const existingWall = s.walls[wallId];
    if (!existingWall) return;
    saveState({
      ...s,
      walls: {
        ...s.walls,
        [wallId]: { ...existingWall, status, updatedAt: Date.now() },
      },
    });
  },
};
