import type {
  CardColorId,
  Comment,
  Participant,
  PollData,
  PollVote,
  Post,
  PostAttachment,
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
    patch: Partial<Pick<Wall, "title" | "description" | "themeId" | "status" | "takeawayStatus" | "autoLockPrevious">>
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
  deletePost(wallId: string, postId: string): Promise<void>;

  // Comments
  subscribeComments(wallId: string, postId: string, cb: (comments: Comment[]) => void): Unsubscribe;
  getAllCommentsForWall(wallId: string, postIds: string[]): Promise<Record<string, Comment[]>>;
  addComment(
    wallId: string,
    postId: string,
    input: { authorUid: string; authorName: string; authorRole: "instructor" | "student"; text: string }
  ): Promise<void>;
  deleteComment(wallId: string, postId: string, commentId: string): Promise<void>;

  // Reactions
  subscribeReactions(wallId: string, postId: string, cb: (reactions: Reaction[]) => void): Unsubscribe;
  toggleReaction(wallId: string, postId: string, uid: string, emoji?: string): Promise<void>;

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

  // Participants
  subscribeParticipants(wallId: string, cb: (participants: Participant[]) => void): Unsubscribe;
  registerParticipant(wallId: string, uid: string, nickname: string): Promise<void>;

  // Media Upload
  uploadMedia(
    wallId: string,
    authorUid: string,
    file: Blob,
    fileName: string
  ): Promise<{ url: string; fileName: string; mimeType: string; fileSize: number }>;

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
