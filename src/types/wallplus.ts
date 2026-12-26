export type WallStatus = "active" | "dismissed";

export type PostSortOrder = "newest" | "oldest";

export type SectionVisibility = "hidden" | "open" | "locked";

export type TakeawayStatus = "none" | "draft" | "published";

export type AuthorRole = "instructor" | "student";

/**
 * Exact 16 attachment types retained from the user's Padlet menu screenshot
 * (Padlet renamed to Wallplus; AI Image, AI Speech, Spotify, Padlet Arcade, OneDrive excluded).
 */
export type AttachmentType =
  | "wallplus"
  | "upload"
  | "link"
  | "camera"
  | "video"
  | "audio"
  | "screen"
  | "draw"
  | "poll"
  | "gdrive"
  | "album"
  | "image_search"
  | "gif"
  | "youtube"
  | "web_search"
  | "location";

export interface WallTheme {
  id: string;
  name: string;
  bgClass: string;
  imageUrl?: string;
  accentHex: string;
  isLight: boolean;
}

export type LiveActivityType =
  | "poll"
  | "choice"
  | "short_answer"
  | "rating"
  | "hotspot"
  | "handwriting"
  | "ordering"
  | "drag_drop";

export interface DragDropItem {
  id: string;
  label: string;
  imageUrl?: string;
  color?: string;
}

export interface DragDropZone {
  id: string;
  label: string;
  /** Normalized 0..1 coordinates relative to the background image */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Single-item correct answer (1-to-1 blank mode) */
  correctItemId?: string;
  /** Multi-item correct answers (category/classification mode — order-independent!) */
  correctItemIds?: string[];
}

export interface DragDropConfig {
  items: DragDropItem[];
  zones: DragDropZone[];
  /** Allow dragging the same item into multiple zones (e.g. _i_e / _o_e) */
  reusableItems: boolean;
  /** "single" = 1 item per zone; "category" = multiple items per zone, order-independent */
  mode?: "single" | "category";
}

export type LiveActivityStatus = "active" | "revealed" | "closed";

export interface LiveActivitySummary {
  responseCount: number;
  optionCounts?: Record<string, number>;
  averageRating?: number;
  ratingDistribution?: Record<string, number>;
  correctRate?: number;
  gradedCount?: number;
  hotspots?: Array<{ x: number; y: number; authorName: string }>;
  topWords?: Array<{ text: string; count: number }>;
  sampleTexts?: Array<{ authorName: string; text: string }>;
  sampleDrawings?: Array<{
    uid?: string;
    authorName: string;
    imageUrl: string;
    isCorrect?: boolean;
  }>;
  orderingRanks?: Array<{
    item: string;
    avgRank: number;
    firstPlaceCount: number;
  }>;
  zoneStats?: Record<string, Record<string, number>>;
  updatedAt: number;
}

export interface LiveActivity {
  id: string;
  wallId: string;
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
  status: LiveActivityStatus;
  summary?: LiveActivitySummary;
  archivedToSectionId?: string;
  createdAt: number;
  updatedAt: number;
  closedAt?: number;
}

export interface QuestionBankItem {
  id: string;
  wallId: string;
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
  /** Instructor-only private note (never shown to students; hidden by default in projector-safe mode) */
  teacherNote?: string;
  order: number;
  launchedCount?: number;
  lastLaunchedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface LiveActivityResponse {
  uid: string;
  authorName: string;
  selectedOptions?: string[];
  text?: string;
  rating?: number;
  point?: { x: number; y: number };
  drawingUrl?: string;
  zoneAssignments?: Record<string, string>;
  isCorrect?: boolean;
  awardedPoints?: number;
  updatedAt: number;
}

export interface DanmakuMessage {
  id: string;
  wallId: string;
  authorUid: string;
  authorName: string;
  isAnonymous: boolean;
  text: string;
  color: string;
  pinned?: boolean;
  answered?: boolean;
  createdAt: number;
}

export interface WallBuzzerState {
  id: string;
  status: "open" | "claimed" | "closed";
  prompt?: string;
  startedAt: number;
  winnerUid?: string | null;
  winnerName?: string | null;
  claimedAt?: number | null;
  elapsedMs?: number | null;
}

export interface WallDrawState {
  winnerUid: string;
  winnerName: string;
  drawnAt: number;
  round: number;
  poolLabel?: string;
}

export interface Wall {
  id: string;
  title: string;
  description: string;
  status: WallStatus;
  themeId: string;
  ownerEmail: string;
  takeawayStatus: TakeawayStatus;
  autoLockPrevious: boolean;
  danmakuEnabled?: boolean;
  danmakuAnonymous?: boolean;
  activeActivityId?: string | null;
  shortUrl?: string;
  postSortOrder?: PostSortOrder;
  buzzer?: WallBuzzerState | null;
  activeDraw?: WallDrawState | null;
  createdAt: number;
  updatedAt: number;
}

export interface Section {
  id: string;
  wallId: string;
  title: string;
  description: string;
  order: number;
  visibility: SectionVisibility;
  createdAt: number;
  updatedAt: number;
}

export interface PostAttachment {
  type: AttachmentType;
  url?: string;
  urls?: string[]; // for album (multi-image)
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  durationSec?: number; // for audio / video / screen (max 180s)
  linkedWallId?: string;
  linkedWallTitle?: string;
  youtubeId?: string;
  gdriveFileId?: string;
  lat?: number;
  lng?: number;
  placeName?: string;
  address?: string;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface PollData {
  question: string;
  allowMultiple: boolean;
  options: PollOption[];
}

export interface Post {
  id: string;
  wallId: string;
  sectionId: string;
  authorUid: string;
  authorName: string;
  authorRole: AuthorRole;
  title: string;
  body: string;
  color: CardColorId;
  pinned: boolean;
  order?: number;
  attachment?: PostAttachment;
  poll?: PollData;
  likeCount: number;
  commentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface Comment {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorRole: AuthorRole;
  text: string;
  attachment?: PostAttachment;
  createdAt: number;
}

export interface Reaction {
  uid: string;
  emoji: string;
  createdAt: number;
}

export interface PollVote {
  uid: string;
  optionIds: string[];
  voterName: string;
  updatedAt: number;
}

export interface Participant {
  uid: string;
  nickname: string;
  joinedAt: number;
  lastActiveAt: number;
  score?: number;
  postCount?: number;
  commentCount?: number;
  likeCount?: number;
  danmakuCount?: number;
  activityCount?: number;
  activityPoints?: number;
  bonusPoints?: number;
}

export const POINTS_PER_POST = 10;
export const POINTS_PER_COMMENT = 10;
export const POINTS_PER_LIKE = 5;
export const POINTS_PER_DANMAKU = 10;
export const POINTS_PER_ACTIVITY = 10;
export const POINTS_PER_CHOICE_CORRECT = 40;
export const POINTS_PER_DRAW_ANSWER = 10;
export const POINTS_PER_BUZZER_WIN = 50;

export interface TakeawayStats {
  participantCount: number;
  postCount: number;
  commentCount: number;
  reactionCount: number;
  pollVoteCount: number;
  activityCount?: number;
  danmakuCount?: number;
  sectionBreakdown: Array<{
    sectionTitle: string;
    postCount: number;
  }>;
  topPosts: Array<{
    title: string;
    authorName: string;
    likeCount: number;
    commentCount: number;
  }>;
}

export interface TakeawayDoc {
  wallId: string;
  wallTitle: string;
  status: "draft" | "published";
  markdown: string;
  instructorMarkdown?: string;
  includeInstructorInsights?: boolean;
  stats: TakeawayStats;
  generatedByModel: string;
  generatedAt: number;
  updatedAt: number;
  publishedAt?: number;
}

export type CardColorId =
  | "white"
  | "rose"
  | "amber"
  | "emerald"
  | "sky"
  | "violet";

export const CARD_COLORS: Array<{
  id: CardColorId;
  label: string;
  bg: string;
  border: string;
  swatch: string;
}> = [
  { id: "white", label: "純白", bg: "bg-white", border: "border-slate-200/90", swatch: "#ffffff" },
  { id: "rose", label: "暖粉", bg: "bg-rose-50/90", border: "border-rose-200/80", swatch: "#ffe4e6" },
  { id: "amber", label: "晨光", bg: "bg-amber-50/90", border: "border-amber-200/80", swatch: "#fef3c7" },
  { id: "emerald", label: "薄荷", bg: "bg-emerald-50/90", border: "border-emerald-200/80", swatch: "#d1fae5" },
  { id: "sky", label: "晴空", bg: "bg-sky-50/90", border: "border-sky-200/80", swatch: "#e0f2fe" },
  { id: "violet", label: "薰衣草", bg: "bg-violet-50/90", border: "border-violet-200/80", swatch: "#ede9fe" },
];

export const WALL_THEMES: WallTheme[] = [
  // Featured generated crisp wallpapers
  {
    id: "wp-botanical-leaves",
    name: "森系綠葉",
    bgClass: "bg-emerald-950",
    imageUrl: "/wallpapers/botanical-leaves.webp",
    accentHex: "#10b981",
    isLight: false,
  },
  {
    id: "wp-pastel-clouds",
    name: "晨光雲朵",
    bgClass: "bg-sky-100",
    imageUrl: "/wallpapers/pastel-clouds.webp",
    accentHex: "#38bdf8",
    isLight: true,
  },
  {
    id: "wp-watercolor-meadow",
    name: "日系水彩",
    bgClass: "bg-teal-50",
    imageUrl: "/wallpapers/watercolor-meadow.webp",
    accentHex: "#14b8a6",
    isLight: true,
  },
  {
    id: "wp-warm-studio-wood",
    name: "北歐木紋",
    bgClass: "bg-amber-50",
    imageUrl: "/wallpapers/warm-studio-wood.webp",
    accentHex: "#d97706",
    isLight: true,
  },
  {
    id: "wp-sunny-bokeh",
    name: "陽光林影",
    bgClass: "bg-lime-50",
    imageUrl: "/wallpapers/sunny-botanical-bokeh.webp",
    accentHex: "#65a30d",
    isLight: true,
  },
  {
    id: "wp-pastel-geo",
    name: "北歐幾何",
    bgClass: "bg-rose-50",
    imageUrl: "/wallpapers/pastel-geometric.webp",
    accentHex: "#f43f5e",
    isLight: true,
  },
  // Bright & fresh gradients
  {
    id: "sunlit-mint",
    name: "薄荷清晨",
    bgClass: "bg-gradient-to-br from-emerald-100 via-teal-50 to-cyan-100",
    accentHex: "#0d9488",
    isLight: true,
  },
  {
    id: "sky-breeze",
    name: "晴空微風",
    bgClass: "bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100",
    accentHex: "#2563eb",
    isLight: true,
  },
  {
    id: "peach-blossom",
    name: "蜜桃晨曦",
    bgClass: "bg-gradient-to-br from-rose-100 via-orange-50 to-amber-100",
    accentHex: "#f43f5e",
    isLight: true,
  },
  {
    id: "butter-cream",
    name: "奶油暖陽",
    bgClass: "bg-gradient-to-br from-amber-100 via-yellow-50 to-lime-100",
    accentHex: "#d97706",
    isLight: true,
  },
  {
    id: "lavender-mist",
    name: "薰衣草霧",
    bgClass: "bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-100",
    accentHex: "#7c3aed",
    isLight: true,
  },
  {
    id: "paper",
    name: "溫潤書頁",
    bgClass: "bg-gradient-to-br from-stone-100 via-amber-50/60 to-slate-100",
    accentHex: "#d97706",
    isLight: true,
  },
  {
    id: "cork-warm",
    name: "教室軟木",
    bgClass: "bg-gradient-to-br from-amber-200/80 via-orange-100 to-yellow-100",
    accentHex: "#b45309",
    isLight: true,
  },
  {
    id: "botanical",
    name: "翠綠漸層",
    bgClass: "bg-gradient-to-br from-emerald-700 via-teal-700 to-green-800",
    accentHex: "#34d399",
    isLight: false,
  },
  {
    id: "ocean-wave",
    name: "蔚藍海灣",
    bgClass: "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-600",
    accentHex: "#38bdf8",
    isLight: false,
  },
  {
    id: "coral-sunset",
    name: "珊瑚晚霞",
    bgClass: "bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500",
    accentHex: "#fb7185",
    isLight: false,
  },
  {
    id: "berry-pop",
    name: "莓果派對",
    bgClass: "bg-gradient-to-br from-fuchsia-600 via-purple-600 to-indigo-700",
    accentHex: "#e879f9",
    isLight: false,
  },
  {
    id: "aurora",
    name: "晨霧極光",
    bgClass: "bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900",
    accentHex: "#818cf8",
    isLight: false,
  },
  {
    id: "ocean",
    name: "靜謐深海",
    bgClass: "bg-gradient-to-br from-cyan-950 via-slate-900 to-teal-950",
    accentHex: "#2dd4bf",
    isLight: false,
  },
  {
    id: "forest",
    name: "松林微光",
    bgClass: "bg-gradient-to-br from-emerald-950 via-slate-900 to-stone-900",
    accentHex: "#34d399",
    isLight: false,
  },
  {
    id: "sunset",
    name: "暮色暖橘",
    bgClass: "bg-gradient-to-br from-rose-950 via-slate-900 to-amber-950",
    accentHex: "#fb7185",
    isLight: false,
  },
];

export const ADMIN_EMAIL = (
  process.env.NEXT_PUBLIC_ADMIN_EMAIL || ""
).trim();

export const MAX_RECORDING_SECONDS = 180; // 3 minutes limit
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
