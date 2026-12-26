import type {
  CardColorId,
  Comment,
  DanmakuMessage,
  DragDropConfig,
  LiveActivity,
  LiveActivityResponse,
  LiveActivityStatus,
  LiveActivitySummary,
  LiveActivityType,
  Participant,
  PollData,
  PollVote,
  Post,
  PostAttachment,
  QuestionBankItem,
  Reaction,
  Section,
  SectionVisibility,
  TakeawayDoc,
  Wall,
  WallStatus,
} from "@/types/wallplus";
import { isFirebaseConfigured } from "@/lib/firebase";
import { firebaseAdapter } from "./firebase-adapter";
import { localAdapter } from "./local-adapter";

export type Unsubscribe = () => void;

export interface CreatePostInput {
  wallId: string;
  sectionId: string;
  authorUid: string;
  authorName: string;
  authorRole: "instructor" | "student";
  title: string;
  body: string;
  color: CardColorId;
  attachment?: PostAttachment;
  poll?: PollData;
}

export interface UpdatePostInput {
  title?: string;
  body?: string;
  color?: CardColorId;
  pinned?: boolean;
  order?: number;
  sectionId?: string;
  attachment?: PostAttachment;
  poll?: PollData;
}

export interface DuplicateWallOptions {
  sourceWallId: string;
  newTitle: string;
  copyPosts: "none" | "instructor_only" | "all";
  copyComments: boolean;
  resetSectionProgress: boolean;
  copyQuestionBank?: boolean;
}

export interface CreateQuestionBankInput {
  type: LiveActivityType;
  title: string;
  prompt?: string;
  screenshotUrl?: string;
  options?: string[];
  allowMultiple?: boolean;
  correctOptions?: string[];
  ratingMax?: 5 | 10;
  hasCorrectOrder?: boolean;
  dragDropConfig?: DragDropConfig;
  teacherNote?: string;
  order?: number;
}

export interface UpdateQuestionBankInput {
  type?: LiveActivityType;
  title?: string;
  prompt?: string | null;
  screenshotUrl?: string | null;
  options?: string[] | null;
  allowMultiple?: boolean | null;
  correctOptions?: string[] | null;
  ratingMax?: 5 | 10 | null;
  hasCorrectOrder?: boolean | null;
  dragDropConfig?: DragDropConfig | null;
  teacherNote?: string | null;
  order?: number;
  launchedCount?: number;
  lastLaunchedAt?: number;
}

export interface WallAdapter {
  // Walls
  subscribeWalls(cb: (walls: Wall[]) => void): Unsubscribe;
  subscribeWall(wallId: string, cb: (wall: Wall | null) => void): Unsubscribe;
  createWall(input: {
    title: string;
    description: string;
    themeId: string;
    ownerEmail: string;
    initialSections?: Array<{ title: string; description: string; visibility: SectionVisibility }>;
  }): Promise<Wall>;
  updateWall(
    wallId: string,
    patch: Partial<
      Pick<
        Wall,
        | "title"
        | "description"
        | "themeId"
        | "status"
        | "takeawayStatus"
        | "autoLockPrevious"
        | "danmakuEnabled"
        | "danmakuAnonymous"
        | "activeActivityId"
        | "shortUrl"
        | "postSortOrder"
        | "buzzer"
        | "activeDraw"
      >
    >
  ): Promise<void>;
  deleteWall(wallId: string): Promise<void>;
  upgradeWallToShortCode(oldWallId: string): Promise<string>;
  duplicateWall(options: DuplicateWallOptions): Promise<Wall>;

  // Sections (PPT-style progressive reveal)
  subscribeSections(
    wallId: string,
    includeHidden: boolean,
    cb: (sections: Section[]) => void
  ): Unsubscribe;
  createSection(wallId: string, input: { title: string; description?: string; visibility?: SectionVisibility; order: number }): Promise<Section>;
  updateSection(
    wallId: string,
    sectionId: string,
    patch: Partial<Pick<Section, "title" | "description" | "visibility" | "order">>
  ): Promise<void>;
  deleteSection(wallId: string, sectionId: string): Promise<void>;
  batchUpdateSectionVisibilities(
    wallId: string,
    updates: Array<{ sectionId: string; visibility: SectionVisibility }>
  ): Promise<void>;
  reorderSections(wallId: string, orderedSectionIds: string[]): Promise<void>;

  // Posts
  subscribePosts(wallId: string, cb: (posts: Post[]) => void): Unsubscribe;
  createPost(input: CreatePostInput): Promise<Post>;
  updatePost(wallId: string, postId: string, patch: UpdatePostInput): Promise<void>;
  reorderPostsInSection(wallId: string, orderedPostIds: string[]): Promise<void>;
  deletePost(wallId: string, postId: string): Promise<void>;

  // Comments
  subscribeComments(wallId: string, postId: string, cb: (comments: Comment[]) => void): Unsubscribe;
  getAllCommentsForWall(wallId: string, postIds: string[]): Promise<Record<string, Comment[]>>;
  addComment(
    wallId: string,
    postId: string,
    input: {
      authorUid: string;
      authorName: string;
      authorRole: "instructor" | "student";
      text: string;
      attachment?: PostAttachment;
    }
  ): Promise<void>;
  deleteComment(wallId: string, postId: string, commentId: string): Promise<void>;

  // Reactions
  subscribeReactions(wallId: string, postId: string, cb: (reactions: Reaction[]) => void): Unsubscribe;
  toggleReaction(
    wallId: string,
    postId: string,
    uid: string,
    emoji?: string,
    options?: { awardPoints?: boolean; nickname?: string; desiredLiked?: boolean }
  ): Promise<boolean>;

  // Polls
  subscribePollVotes(wallId: string, postId: string, cb: (votes: PollVote[]) => void): Unsubscribe;
  getAllPollVotesForWall(wallId: string, postIds: string[]): Promise<Record<string, PollVote[]>>;
  castPollVote(
    wallId: string,
    postId: string,
    uid: string,
    voterName: string,
    optionIds: string[]
  ): Promise<void>;

  // Participants & Scoring
  subscribeParticipants(wallId: string, cb: (participants: Participant[]) => void): Unsubscribe;
  subscribeParticipant(
    wallId: string,
    uid: string,
    cb: (participant: Participant | null) => void
  ): Unsubscribe;
  registerParticipant(wallId: string, uid: string, nickname: string): Promise<void>;
  awardBonusPoints(wallId: string, uid: string, deltaPoints: number): Promise<void>;

  // Atomic Fastest-Finger Buzzer Claim
  claimBuzzer(
    wallId: string,
    buzzerId: string,
    uid: string,
    nickname: string
  ): Promise<{ won: boolean; winnerName?: string; elapsedMs?: number }>;

  // Media Upload
  uploadMedia(
    wallId: string,
    authorUid: string,
    file: Blob,
    fileName: string
  ): Promise<{ url: string; fileName: string; mimeType: string; fileSize: number }>;

  // Live Interactive Activities (截圖即時出題：投票／選擇／問答文字雲／評分／圖上點選／電寫／拖曳排序)
  subscribeActivities(wallId: string, cb: (activities: LiveActivity[]) => void): Unsubscribe;
  createActivity(
    wallId: string,
    input: {
      type: LiveActivityType;
      title: string;
      prompt?: string;
      screenshotUrl?: string;
      options?: string[];
      allowMultiple?: boolean;
      correctOptions?: string[];
      ratingMax?: 5 | 10;
      hasCorrectOrder?: boolean;
      dragDropConfig?: DragDropConfig;
    }
  ): Promise<LiveActivity>;
  updateActivity(
    wallId: string,
    activityId: string,
    patch: Partial<{
      status: LiveActivityStatus;
      summary: LiveActivitySummary;
      archivedToSectionId: string;
      closedAt: number;
    }>
  ): Promise<void>;
  deleteActivity(wallId: string, activityId: string): Promise<void>;
  subscribeActivityResponses(
    wallId: string,
    activityId: string,
    cb: (responses: LiveActivityResponse[]) => void
  ): Unsubscribe;
  getMyActivityResponse(
    wallId: string,
    activityId: string,
    uid: string
  ): Promise<LiveActivityResponse | null>;
  getAllActivityResponsesForWall(
    wallId: string,
    activityIds: string[]
  ): Promise<Record<string, LiveActivityResponse[]>>;
  submitActivityResponse(
    wallId: string,
    activityId: string,
    response: LiveActivityResponse,
    options?: { awardPoints?: boolean }
  ): Promise<void>;
  gradeActivityResponse(
    wallId: string,
    activityId: string,
    uid: string,
    isCorrect: boolean | null
  ): Promise<void>;

  // Per-Wall Instructor Question Bank (備課題庫，可拖曳排序、一鍵派題)
  subscribeQuestionBank(
    wallId: string,
    cb: (items: QuestionBankItem[]) => void
  ): Unsubscribe;
  createQuestionBankItem(
    wallId: string,
    input: CreateQuestionBankInput
  ): Promise<QuestionBankItem>;
  updateQuestionBankItem(
    wallId: string,
    itemId: string,
    patch: UpdateQuestionBankInput
  ): Promise<void>;
  deleteQuestionBankItem(wallId: string, itemId: string): Promise<void>;
  reorderQuestionBank(wallId: string, orderedItemIds: string[]): Promise<void>;

  // Real-Time Danmaku (彈幕 & 課堂發問)
  subscribeDanmaku(
    wallId: string,
    cb: (messages: DanmakuMessage[]) => void,
    limitCount?: number
  ): Unsubscribe;
  getAllDanmakuForWall(wallId: string): Promise<DanmakuMessage[]>;
  sendDanmaku(
    wallId: string,
    input: {
      authorUid: string;
      authorName: string;
      isAnonymous: boolean;
      text: string;
      color: string;
      awardPoints?: boolean;
    }
  ): Promise<DanmakuMessage>;
  updateDanmaku(
    wallId: string,
    msgId: string,
    patch: Partial<Pick<DanmakuMessage, "pinned" | "answered">>
  ): Promise<void>;
  deleteDanmaku(wallId: string, msgId: string): Promise<void>;

  // Takeaway (draft for instructor only, published for all)
  subscribeTakeaway(
    wallId: string,
    kind: "draft" | "published",
    cb: (doc: TakeawayDoc | null) => void
  ): Unsubscribe;
  saveTakeawayDraft(wallId: string, doc: TakeawayDoc): Promise<void>;
  publishTakeaway(wallId: string, doc: TakeawayDoc): Promise<void>;
  setWallStatus(wallId: string, status: WallStatus): Promise<void>;
}

export function getWallService(): WallAdapter {
  return isFirebaseConfigured() ? firebaseAdapter : localAdapter;
}
