import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { getAuthHeaders } from "@/lib/client-auth-header";
import { generateId, generateWallCode } from "@/lib/utils";
import {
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
import type {
  CreatePostInput,
  DuplicateWallOptions,
  UpdatePostInput,
  WallAdapter,
} from "./wall-service";

function requireDb() {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase Firestore 尚未設定");
  return db;
}

function stripUndefinedValue(v: unknown): unknown {
  if (Array.isArray(v)) {
    return v
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedValue(item));
  }
  if (v && typeof v === "object") {
    return stripUndefined(v as Record<string, unknown>);
  }
  return v;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = stripUndefinedValue(v);
    }
  }
  return out;
}

async function commitOpsInChunks(
  db: ReturnType<typeof requireDb>,
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  chunkSize = 400
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + chunkSize)) {
      op(batch);
    }
    await batch.commit();
  }
}

export const firebaseAdapter: WallAdapter = {
  subscribeWalls(cb) {
    const db = requireDb();
    const q = query(collection(db, "walls"), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snap) => {
        cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wall, "id">) })));
      },
      (err) => {
        console.error("subscribeWalls error:", err);
        cb([]);
      }
    );
  },

  subscribeWall(wallId, cb) {
    const db = requireDb();
    return onSnapshot(
      doc(db, "walls", wallId),
      (snap) => {
        if (!snap.exists()) {
          cb(null);
        } else {
          cb({ id: snap.id, ...(snap.data() as Omit<Wall, "id">) });
        }
      },
      (err) => {
        console.error("subscribeWall error:", err);
        cb(null);
      }
    );
  },

  async createWall(input) {
    const db = requireDb();
    const now = Date.now();
    const wallId = generateWallCode();
    const wallData: Omit<Wall, "id"> = {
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
    const batch = writeBatch(db);
    batch.set(doc(db, "walls", wallId), wallData);

    const sections = input.initialSections?.length
      ? input.initialSections
      : [
          { title: "課前暖身與自我介紹", description: "請分享你的暱稱與今天最想收穫的事", visibility: "open" as SectionVisibility },
          { title: "核心主題探索", description: "開放本區段後再開始張貼想法", visibility: "hidden" as SectionVisibility },
          { title: "實作成果分享", description: "上傳作品、截圖或錄影（3 分鐘內）", visibility: "hidden" as SectionVisibility },
        ];

    sections.forEach((sec, idx) => {
      const secId = generateId("sec");
      batch.set(doc(db, "walls", wallId, "sections", secId), {
        wallId,
        title: sec.title,
        description: sec.description,
        order: idx,
        visibility: sec.visibility,
        createdAt: now + idx,
        updatedAt: now + idx,
      });
    });

    await batch.commit();
    return { id: wallId, ...wallData };
  },

  async updateWall(wallId, patch) {
    const db = requireDb();
    await updateDoc(doc(db, "walls", wallId), {
      ...stripUndefined(patch as Record<string, unknown>),
      updatedAt: Date.now(),
    });
  },

  async deleteWall(wallId) {
    const db = requireDb();
    await deleteDoc(doc(db, "walls", wallId));
  },

  async upgradeWallToShortCode(oldWallId) {
    const db = requireDb();
    const oldWallSnap = await getDoc(doc(db, "walls", oldWallId));
    if (!oldWallSnap.exists()) {
      throw new Error("找不到原課程牆");
    }

    const oldWall = oldWallSnap.data() as Omit<Wall, "id">;
    const newWallId = generateWallCode();
    const now = Date.now();

    const [
      secSnap,
      postSnap,
      qbSnap,
      actSnap,
      dmSnap,
      partSnap,
      draftSnap,
      pubSnap,
    ] = await Promise.all([
      getDocs(collection(db, "walls", oldWallId, "sections")),
      getDocs(collection(db, "walls", oldWallId, "posts")),
      getDocs(collection(db, "walls", oldWallId, "questionBank")),
      getDocs(collection(db, "walls", oldWallId, "activities")),
      getDocs(collection(db, "walls", oldWallId, "danmaku")),
      getDocs(collection(db, "walls", oldWallId, "participants")),
      getDoc(doc(db, "walls", oldWallId, "takeaways", "draft")),
      getDoc(doc(db, "walls", oldWallId, "takeaways", "published")),
    ]);

    // Stage 1: wall doc + sections (required before posts by Firestore rules)
    await setDoc(
      doc(db, "walls", newWallId),
      stripUndefined({
        ...oldWall,
        updatedAt: now,
      } as unknown as Record<string, unknown>)
    );

    const secOps = secSnap.docs.map((d) => {
      const sec = d.data() as Omit<Section, "id">;
      return (b: ReturnType<typeof writeBatch>) =>
        b.set(
          doc(db, "walls", newWallId, "sections", d.id),
          stripUndefined({
            ...sec,
            wallId: newWallId,
            updatedAt: now,
          } as unknown as Record<string, unknown>)
        );
    });
    await commitOpsInChunks(db, secOps);

    // Stage 2: posts
    const postOps = postSnap.docs.map((d) => {
      const p = d.data() as Omit<Post, "id">;
      return (b: ReturnType<typeof writeBatch>) =>
        b.set(
          doc(db, "walls", newWallId, "posts", d.id),
          stripUndefined({
            ...p,
            wallId: newWallId,
            updatedAt: now,
          } as unknown as Record<string, unknown>)
        );
    });
    await commitOpsInChunks(db, postOps);

    // Stage 3: post subcollections (comments, reactions, pollVotes)
    const postSubOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    await Promise.all(
      postSnap.docs.map(async (pd) => {
        const [cSnap, rSnap, vSnap] = await Promise.all([
          getDocs(collection(db, "walls", oldWallId, "posts", pd.id, "comments")),
          getDocs(collection(db, "walls", oldWallId, "posts", pd.id, "reactions")),
          getDocs(collection(db, "walls", oldWallId, "posts", pd.id, "pollVotes")),
        ]);
        cSnap.docs.forEach((d) => {
          const data = d.data();
          postSubOps.push((b) =>
            b.set(
              doc(db, "walls", newWallId, "posts", pd.id, "comments", d.id),
              stripUndefined({ ...data } as Record<string, unknown>)
            )
          );
        });
        rSnap.docs.forEach((d) => {
          const data = d.data();
          postSubOps.push((b) =>
            b.set(
              doc(db, "walls", newWallId, "posts", pd.id, "reactions", d.id),
              stripUndefined({ ...data } as Record<string, unknown>)
            )
          );
        });
        vSnap.docs.forEach((d) => {
          const data = d.data();
          postSubOps.push((b) =>
            b.set(
              doc(db, "walls", newWallId, "posts", pd.id, "pollVotes", d.id),
              stripUndefined({ ...data } as Record<string, unknown>)
            )
          );
        });
      })
    );
    await commitOpsInChunks(db, postSubOps);

    // Stage 4: questionBank, activities, danmaku, participants, takeaways
    const miscOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    qbSnap.docs.forEach((d) => {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "questionBank", d.id),
          stripUndefined({ ...d.data(), wallId: newWallId } as Record<string, unknown>)
        )
      );
    });
    actSnap.docs.forEach((d) => {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "activities", d.id),
          stripUndefined({ ...d.data(), wallId: newWallId } as Record<string, unknown>)
        )
      );
    });
    dmSnap.docs.forEach((d) => {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "danmaku", d.id),
          stripUndefined({ ...d.data(), wallId: newWallId } as Record<string, unknown>)
        )
      );
    });
    partSnap.docs.forEach((d) => {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "participants", d.id),
          stripUndefined({ ...d.data() } as Record<string, unknown>)
        )
      );
    });
    if (draftSnap.exists()) {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "takeaways", "draft"),
          stripUndefined({ ...draftSnap.data(), wallId: newWallId } as Record<string, unknown>)
        )
      );
    }
    if (pubSnap.exists()) {
      miscOps.push((b) =>
        b.set(
          doc(db, "walls", newWallId, "takeaways", "published"),
          stripUndefined({ ...pubSnap.data(), wallId: newWallId } as Record<string, unknown>)
        )
      );
    }
    await commitOpsInChunks(db, miscOps);

    // Stage 5: activity responses
    const actRespOps: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    await Promise.all(
      actSnap.docs.map(async (ad) => {
        const resSnap = await getDocs(
          collection(db, "walls", oldWallId, "activities", ad.id, "responses")
        );
        resSnap.docs.forEach((d) => {
          actRespOps.push((b) =>
            b.set(
              doc(db, "walls", newWallId, "activities", ad.id, "responses", d.id),
              stripUndefined({ ...d.data() } as Record<string, unknown>)
            )
          );
        });
      })
    );
    await commitOpsInChunks(db, actRespOps);

    await deleteDoc(doc(db, "walls", oldWallId));
    return newWallId;
  },

  async duplicateWall(options: DuplicateWallOptions) {
    const db = requireDb();
    const {
      sourceWallId,
      newTitle,
      copyPosts,
      copyComments,
      resetSectionProgress,
    } = options;

    const srcWallSnap = await getDoc(doc(db, "walls", sourceWallId));
    if (!srcWallSnap.exists()) {
      throw new Error("找不到要複製的來源課程牆");
    }
    const srcWall = srcWallSnap.data() as Omit<Wall, "id">;
    const newWallId = generateWallCode();
    const now = Date.now();

    const newWallData: Omit<Wall, "id"> = {
      title: newTitle.trim() || `${srcWall.title}（複製）`,
      description: srcWall.description || "",
      status: "active",
      themeId: srcWall.themeId,
      ownerEmail: srcWall.ownerEmail,
      takeawayStatus: "none",
      autoLockPrevious: srcWall.autoLockPrevious ?? true,
      createdAt: now,
      updatedAt: now,
    };

    const secSnap = await getDocs(
      query(collection(db, "walls", sourceWallId, "sections"), orderBy("order", "asc"))
    );

    // Stage 1: Commit new wall + all cloned sections
    const sectionIdMap = new Map<string, string>();
    const wallBatch = writeBatch(db);
    wallBatch.set(doc(db, "walls", newWallId), newWallData);

    secSnap.docs.forEach((d, idx) => {
      const sec = d.data() as Omit<Section, "id">;
      const newSecId = generateId("sec");
      sectionIdMap.set(d.id, newSecId);
      const visibility: SectionVisibility = resetSectionProgress
        ? idx === 0
          ? "open"
          : "hidden"
        : sec.visibility;

      wallBatch.set(
        doc(db, "walls", newWallId, "sections", newSecId),
        stripUndefined({
          wallId: newWallId,
          title: sec.title,
          description: sec.description || "",
          order: idx,
          visibility,
          createdAt: now + idx,
          updatedAt: now + idx,
        })
      );
    });
    await wallBatch.commit();

    // Stage 2: Optionally clone posts (instructor-only or all)
    if (copyPosts !== "none") {
      const postSnap = await getDocs(collection(db, "walls", sourceWallId, "posts"));
      const matchingPosts = postSnap.docs.filter((d) => {
        const p = d.data() as Omit<Post, "id">;
        if (!sectionIdMap.has(p.sectionId)) return false;
        if (copyPosts === "instructor_only") return p.authorRole === "instructor";
        return true;
      });

      const commentsByOldPost = new Map<string, Array<Omit<Comment, "id">>>();
      if (copyComments && matchingPosts.length > 0) {
        await Promise.all(
          matchingPosts.map(async (d) => {
            const cSnap = await getDocs(
              query(
                collection(db, "walls", sourceWallId, "posts", d.id, "comments"),
                orderBy("createdAt", "asc")
              )
            );
            commentsByOldPost.set(
              d.id,
              cSnap.docs.map((cd) => cd.data() as Omit<Comment, "id">)
            );
          })
        );
      }

      const postIdMap = new Map<string, string>();
      // Write posts in batches of 400 (Firestore max 500 ops/batch)
      for (let i = 0; i < matchingPosts.length; i += 400) {
        const chunk = matchingPosts.slice(i, i + 400);
        const postBatch = writeBatch(db);
        chunk.forEach((d, offset) => {
          const p = d.data() as Omit<Post, "id">;
          const newPostId = generateId("post");
          postIdMap.set(d.id, newPostId);
          const clonedComments = commentsByOldPost.get(d.id) || [];
          postBatch.set(
            doc(db, "walls", newWallId, "posts", newPostId),
            stripUndefined({
              ...p,
              wallId: newWallId,
              sectionId: sectionIdMap.get(p.sectionId)!,
              likeCount: 0,
              commentCount: copyComments ? clonedComments.length : 0,
              createdAt: p.createdAt || now + i + offset,
              updatedAt: now,
            } as unknown as Record<string, unknown>)
          );
        });
        await postBatch.commit();
      }

      // Stage 3: Write cloned comments AFTER posts are committed (satisfies Firestore rules exists() check!)
      if (copyComments) {
        const allCommentOps: Array<{
          newPostId: string;
          comment: Omit<Comment, "id">;
        }> = [];
        for (const [oldPostId, cmts] of commentsByOldPost.entries()) {
          const newPostId = postIdMap.get(oldPostId);
          if (!newPostId) continue;
          for (const c of cmts) {
            allCommentOps.push({ newPostId, comment: c });
          }
        }
        for (let i = 0; i < allCommentOps.length; i += 400) {
          const chunk = allCommentOps.slice(i, i + 400);
          const cmtBatch = writeBatch(db);
          chunk.forEach(({ newPostId, comment }) => {
            const cRef = doc(
              collection(db, "walls", newWallId, "posts", newPostId, "comments")
            );
            cmtBatch.set(
              cRef,
              stripUndefined({
                postId: newPostId,
                authorUid: comment.authorUid,
                authorName: comment.authorName,
                authorRole: comment.authorRole,
                text: comment.text,
                attachment: comment.attachment,
                createdAt: comment.createdAt || now,
              } as Record<string, unknown>)
            );
          });
          await cmtBatch.commit();
        }
      }
    }

    // Stage 4: Optionally clone instructor Question Bank items
    if (options.copyQuestionBank !== false) {
      try {
        const qbSnap = await getDocs(
          query(
            collection(db, "walls", sourceWallId, "questionBank"),
            orderBy("order", "asc")
          )
        );
        if (!qbSnap.empty) {
          for (let i = 0; i < qbSnap.docs.length; i += 400) {
            const chunk = qbSnap.docs.slice(i, i + 400);
            const qbBatch = writeBatch(db);
            chunk.forEach((d, offset) => {
              const item = d.data() as Omit<QuestionBankItem, "id">;
              const newItemId = generateId("qb");
              const {
                launchedCount: _lc,
                lastLaunchedAt: _ll,
                ...restItem
              } = item;
              qbBatch.set(
                doc(db, "walls", newWallId, "questionBank", newItemId),
                stripUndefined({
                  ...restItem,
                  wallId: newWallId,
                  order: i + offset,
                  launchedCount: 0,
                  createdAt: now + i + offset,
                  updatedAt: now + i + offset,
                } as unknown as Record<string, unknown>)
              );
            });
            await qbBatch.commit();
          }
        }
      } catch {
        // Ignore if source wall has no questionBank or rules not yet deployed
      }
    }

    return { id: newWallId, ...newWallData };
  },

  subscribeSections(wallId, includeHidden, cb) {
    const db = requireDb();
    const colRef = collection(db, "walls", wallId, "sections");
    const q = includeHidden
      ? query(colRef, orderBy("order", "asc"))
      : query(colRef, where("visibility", "in", ["open", "locked"]));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Section, "id">) }))
          .sort((a, b) => a.order - b.order);
        cb(list);
      },
      (err) => {
        console.error("subscribeSections error:", err);
      }
    );
  },

  async createSection(wallId, input) {
    const db = requireDb();
    const now = Date.now();
    const secId = generateId("sec");
    const data: Omit<Section, "id"> = {
      wallId,
      title: input.title,
      description: input.description || "",
      order: input.order,
      visibility: input.visibility || "hidden",
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(doc(db, "walls", wallId, "sections", secId), data);
    return { id: secId, ...data };
  },

  async updateSection(wallId, sectionId, patch) {
    const db = requireDb();
    await updateDoc(doc(db, "walls", wallId, "sections", sectionId), {
      ...stripUndefined(patch as Record<string, unknown>),
      updatedAt: Date.now(),
    });
  },

  async deleteSection(wallId, sectionId) {
    const db = requireDb();
    await deleteDoc(doc(db, "walls", wallId, "sections", sectionId));
  },

  async batchUpdateSectionVisibilities(wallId, updates) {
    const db = requireDb();
    const batch = writeBatch(db);
    const now = Date.now();
    for (const u of updates) {
      batch.update(doc(db, "walls", wallId, "sections", u.sectionId), {
        visibility: u.visibility,
        updatedAt: now,
      });
    }
    await batch.commit();
  },

  async reorderSections(wallId, orderedSectionIds) {
    const db = requireDb();
    const batch = writeBatch(db);
    const now = Date.now();
    orderedSectionIds.forEach((sectionId, idx) => {
      batch.update(doc(db, "walls", wallId, "sections", sectionId), {
        order: idx,
        updatedAt: now,
      });
    });
    await batch.commit();
  },

  subscribePosts(wallId, cb) {
    const db = requireDb();
    const q = query(collection(db, "walls", wallId, "posts"), orderBy("createdAt", "desc"));
    return onSnapshot(
      q,
      (snap) => {
        cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, "id">) })));
      },
      (err) => {
        console.error("subscribePosts error:", err);
      }
    );
  },

  async createPost(input: CreatePostInput) {
    const db = requireDb();
    const now = Date.now();
    const postId = generateId("post");
    const data: Omit<Post, "id"> = {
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
    await setDoc(
      doc(db, "walls", input.wallId, "posts", postId),
      stripUndefined(data as unknown as Record<string, unknown>)
    );

    // Auto +10 points for student post
    if (input.authorRole === "student") {
      try {
        const pRef = doc(db, "walls", input.wallId, "participants", input.authorUid);
        const snap = await getDoc(pRef);
        if (snap.exists()) {
          await updateDoc(pRef, {
            nickname: input.authorName,
            lastActiveAt: now,
            score: increment(POINTS_PER_POST),
            postCount: increment(1),
          });
        } else {
          await setDoc(pRef, {
            nickname: input.authorName,
            joinedAt: now,
            lastActiveAt: now,
            score: 0,
            postCount: 0,
            danmakuCount: 0,
            bonusPoints: 0,
          });
          await updateDoc(pRef, {
            lastActiveAt: now,
            score: increment(POINTS_PER_POST),
            postCount: increment(1),
          });
        }
      } catch {
        // Non-blocking: post already succeeded
      }
    }

    return { id: postId, ...data };
  },

  async updatePost(wallId, postId, patch: UpdatePostInput) {
    const db = requireDb();
    await updateDoc(doc(db, "walls", wallId, "posts", postId), {
      ...stripUndefined(patch as unknown as Record<string, unknown>),
      updatedAt: Date.now(),
    });
  },

  async deletePost(wallId, postId) {
    const db = requireDb();
    await deleteDoc(doc(db, "walls", wallId, "posts", postId));
  },

  async reorderPostsInSection(wallId, orderedPostIds) {
    const db = requireDb();
    const batch = writeBatch(db);
    const now = Date.now();
    orderedPostIds.forEach((postId, idx) => {
      batch.update(doc(db, "walls", wallId, "posts", postId), {
        order: idx,
        updatedAt: now,
      });
    });
    await batch.commit();
  },

  subscribeComments(wallId, postId, cb) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "posts", postId, "comments"),
      orderBy("createdAt", "asc")
    );
    return onSnapshot(
      q,
      (snap) => {
        cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comment, "id">) })));
      },
      (err) => {
        console.error("subscribeComments error:", err);
      }
    );
  },

  async getAllCommentsForWall(wallId, postIds) {
    const db = requireDb();
    const result: Record<string, Comment[]> = {};
    await Promise.all(
      postIds.map(async (postId) => {
        const q = query(
          collection(db, "walls", wallId, "posts", postId, "comments"),
          orderBy("createdAt", "asc")
        );
        const snap = await getDocs(q);
        result[postId] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Comment, "id">),
        }));
      })
    );
    return result;
  },

  async addComment(wallId, postId, input) {
    const db = requireDb();
    const now = Date.now();
    const batch = writeBatch(db);
    const commentRef = doc(
      collection(db, "walls", wallId, "posts", postId, "comments")
    );
    batch.set(
      commentRef,
      stripUndefined({
        postId,
        authorUid: input.authorUid,
        authorName: input.authorName,
        authorRole: input.authorRole,
        text: input.text,
        attachment: input.attachment,
        createdAt: now,
      } as Record<string, unknown>)
    );
    batch.update(doc(db, "walls", wallId, "posts", postId), {
      commentCount: increment(1),
    });
    await batch.commit();

    // Auto +10 points for student comment
    if (input.authorRole === "student") {
      try {
        const pRef = doc(db, "walls", wallId, "participants", input.authorUid);
        const snap = await getDoc(pRef);
        if (snap.exists()) {
          await updateDoc(pRef, {
            nickname: input.authorName,
            lastActiveAt: now,
            score: increment(POINTS_PER_COMMENT),
            commentCount: increment(1),
          });
        } else {
          await setDoc(pRef, {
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
          });
        }
      } catch {
        // Non-fatal: comment already saved
      }
    }
  },

  async deleteComment(wallId, postId, commentId) {
    const db = requireDb();
    const batch = writeBatch(db);
    batch.delete(
      doc(db, "walls", wallId, "posts", postId, "comments", commentId)
    );
    batch.update(doc(db, "walls", wallId, "posts", postId), {
      commentCount: increment(-1),
    });
    await batch.commit();
  },

  subscribeReactions(wallId, postId, cb) {
    const db = requireDb();
    return onSnapshot(
      collection(db, "walls", wallId, "posts", postId, "reactions"),
      (snap) => {
        cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Reaction, "uid">) })));
      },
      (err) => {
        console.error("subscribeReactions error:", err);
      }
    );
  },

  async toggleReaction(wallId, postId, uid, emoji = "❤️", options) {
    const db = requireDb();
    const refDoc = doc(db, "walls", wallId, "posts", postId, "reactions", uid);
    const postRef = doc(db, "walls", wallId, "posts", postId);
    const now = Date.now();

    const { finalLiked, changed } = await runTransaction(db, async (tx) => {
      const existing = await tx.get(refDoc);
      const alreadyLiked = existing.exists();
      const targetLiked =
        typeof options?.desiredLiked === "boolean"
          ? options.desiredLiked
          : !alreadyLiked;

      if (targetLiked === alreadyLiked) {
        return { finalLiked: alreadyLiked, changed: false };
      }

      if (targetLiked) {
        tx.set(refDoc, { emoji, createdAt: now });
        tx.update(postRef, { likeCount: increment(1) });
      } else {
        tx.delete(refDoc);
        tx.update(postRef, { likeCount: increment(-1) });
      }
      return { finalLiked: targetLiked, changed: true };
    });

    if (changed && options?.awardPoints) {
      try {
        const pRef = doc(db, "walls", wallId, "participants", uid);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(pRef);
          if (snap.exists()) {
            const cur = snap.data() as Participant;
            const nextScore = Math.max(
              0,
              (cur.score || 0) + (finalLiked ? POINTS_PER_LIKE : -POINTS_PER_LIKE)
            );
            const nextLikes = Math.max(
              0,
              (cur.likeCount || 0) + (finalLiked ? 1 : -1)
            );
            tx.update(pRef, {
              lastActiveAt: now,
              score: nextScore,
              likeCount: nextLikes,
            });
          } else if (finalLiked) {
            tx.set(pRef, {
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
            });
          }
        });
      } catch {
        // Non-fatal
      }
    }

    return finalLiked;
  },

  subscribePollVotes(wallId, postId, cb) {
    const db = requireDb();
    return onSnapshot(
      collection(db, "walls", wallId, "posts", postId, "pollVotes"),
      (snap) => {
        cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<PollVote, "uid">) })));
      },
      (err) => {
        console.error("subscribePollVotes error:", err);
      }
    );
  },

  async getAllPollVotesForWall(wallId, postIds) {
    const db = requireDb();
    const result: Record<string, PollVote[]> = {};
    await Promise.all(
      postIds.map(async (postId) => {
        const snap = await getDocs(
          collection(db, "walls", wallId, "posts", postId, "pollVotes")
        );
        result[postId] = snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as Omit<PollVote, "uid">),
        }));
      })
    );
    return result;
  },

  async castPollVote(wallId, postId, uid, voterName, optionIds) {
    const db = requireDb();
    await setDoc(doc(db, "walls", wallId, "posts", postId, "pollVotes", uid), {
      optionIds,
      voterName,
      updatedAt: Date.now(),
    });
  },

  subscribeParticipants(wallId, cb) {
    const db = requireDb();
    return onSnapshot(
      collection(db, "walls", wallId, "participants"),
      (snap) => {
        cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Participant, "uid">) })));
      },
      (err) => {
        console.error("subscribeParticipants error:", err);
      }
    );
  },

  subscribeParticipant(wallId, uid, cb) {
    const db = requireDb();
    return onSnapshot(
      doc(db, "walls", wallId, "participants", uid),
      (snap) => {
        if (!snap.exists()) {
          cb(null);
        } else {
          cb({ uid: snap.id, ...(snap.data() as Omit<Participant, "uid">) });
        }
      },
      (err) => {
        console.error("subscribeParticipant error:", err);
      }
    );
  },

  async registerParticipant(wallId, uid, nickname) {
    const db = requireDb();
    const now = Date.now();
    const pRef = doc(db, "walls", wallId, "participants", uid);
    const snap = await getDoc(pRef);
    if (snap.exists()) {
      await updateDoc(pRef, { nickname, lastActiveAt: now });
    } else {
      await setDoc(pRef, {
        nickname,
        joinedAt: now,
        lastActiveAt: now,
        score: 0,
        postCount: 0,
        danmakuCount: 0,
        bonusPoints: 0,
      });
    }
  },

  async awardBonusPoints(wallId, uid, deltaPoints) {
    const db = requireDb();
    const pRef = doc(db, "walls", wallId, "participants", uid);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(pRef);
      if (!snap.exists()) return;
      const cur = snap.data() as Omit<Participant, "uid">;
      const curBonus = typeof cur.bonusPoints === "number" ? cur.bonusPoints : 0;
      const curScore = typeof cur.score === "number" ? cur.score : 0;
      const nextBonus = Math.max(0, curBonus + deltaPoints);
      const nextScore = Math.max(0, curScore + deltaPoints);
      tx.update(pRef, {
        bonusPoints: nextBonus,
        score: nextScore,
        lastActiveAt: Date.now(),
      });
    });
  },

  async claimBuzzer(wallId, buzzerId, uid, nickname) {
    const db = requireDb();
    const wallRef = doc(db, "walls", wallId);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(wallRef);
      if (!snap.exists()) return { won: false };
      const data = snap.data() as Omit<Wall, "id">;
      const b = data.buzzer;
      if (!b || b.id !== buzzerId) return { won: false };
      if (b.status !== "open") {
        return {
          won: b.winnerUid === uid,
          winnerName: b.winnerName || undefined,
          elapsedMs: b.elapsedMs ?? undefined,
        };
      }
      const now = Math.max(b.startedAt, Date.now());
      const elapsedMs = Math.max(0, Math.min(3600000, now - b.startedAt));
      tx.update(wallRef, {
        buzzer: {
          ...b,
          status: "claimed",
          winnerUid: uid,
          winnerName: nickname,
          claimedAt: now,
          elapsedMs,
        },
        updatedAt: now,
      });
      return { won: true, winnerName: nickname, elapsedMs };
    });
  },

  async uploadMedia(wallId, authorUid, file, fileName) {
    const contentType = file.type || "application/octet-stream";
    const authHeaders = await getAuthHeaders();

    // Step 1: Request upload strategy (Supabase free signed URL or local dev storage)
    const signRes = await fetch("/api/upload/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({
        wallId,
        authorUid,
        fileName,
        contentType,
        fileSize: file.size,
      }),
    });
    const signData = (await signRes.json()) as {
      mode?: "supabase-signed" | "local";
      signedUploadUrl?: string;
      publicUrl?: string;
      error?: string;
    };

    if (!signRes.ok) {
      throw new Error(signData.error || "無法初始化檔案上傳");
    }

    if (signData.mode === "supabase-signed" && signData.signedUploadUrl && signData.publicUrl) {
      let directOk = false;
      try {
        const uploadRes = await fetch(signData.signedUploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": contentType,
            "x-upsert": "true",
          },
          body: file,
        });
        directOk = uploadRes.ok;
      } catch {
        directOk = false;
      }

      if (directOk) {
        return {
          url: signData.publicUrl,
          fileName,
          mimeType: contentType,
          fileSize: file.size,
        };
      }

      // Automatic same-origin fallback for files <= 4MB (bulletproof against mobile CORS/network quirks)
      if (file.size <= 4 * 1024 * 1024) {
        const proxyForm = new FormData();
        proxyForm.append("file", file, fileName);
        proxyForm.append("wallId", wallId);
        proxyForm.append("authorUid", authorUid);
        proxyForm.append("fileName", fileName);
        const proxyRes = await fetch("/api/upload/proxy", {
          method: "POST",
          headers: authHeaders,
          body: proxyForm,
        });
        const proxyData = (await proxyRes.json()) as {
          url?: string;
          error?: string;
        };
        if (proxyRes.ok && proxyData.url) {
          return {
            url: proxyData.url,
            fileName,
            mimeType: contentType,
            fileSize: file.size,
          };
        }
        throw new Error(proxyData.error || "上傳至雲端空間失敗，請稍後再試");
      }

      throw new Error("上傳至免費 Supabase 雲端空間失敗，請確認網路後再試");
    }

    // Local development storage (works immediately on localhost without Firebase Blaze)
    const form = new FormData();
    form.append("file", file, fileName);
    form.append("wallId", wallId);
    form.append("fileName", fileName);
    const localRes = await fetch("/api/upload/local", {
      method: "POST",
      headers: authHeaders,
      body: form,
    });
    const localData = (await localRes.json()) as {
      url?: string;
      error?: string;
    };
    if (!localRes.ok || !localData.url) {
      throw new Error(localData.error || "檔案儲存失敗");
    }
    return {
      url: localData.url,
      fileName,
      mimeType: contentType,
      fileSize: file.size,
    };
  },

  subscribeActivities(wallId, cb) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "activities"),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      q,
      (snap) => {
        cb(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LiveActivity, "id">),
          }))
        );
      },
      (err) => {
        console.error("subscribeActivities error:", err);
      }
    );
  },

  async createActivity(wallId, input) {
    const db = requireDb();
    const now = Date.now();
    const actId = generateId("act");
    const activity: LiveActivity = {
      id: actId,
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
    const { id: _id, ...payload } = activity;
    const batch = writeBatch(db);
    batch.set(
      doc(db, "walls", wallId, "activities", actId),
      stripUndefined(payload as unknown as Record<string, unknown>)
    );
    batch.update(doc(db, "walls", wallId), {
      activeActivityId: actId,
      updatedAt: now,
    });
    await batch.commit();
    return activity;
  },

  async updateActivity(wallId, activityId, patch) {
    const db = requireDb();
    const now = Date.now();
    const batch = writeBatch(db);
    batch.update(
      doc(db, "walls", wallId, "activities", activityId),
      stripUndefined({ ...patch, updatedAt: now } as Record<string, unknown>)
    );
    if (patch.status === "closed") {
      batch.update(doc(db, "walls", wallId), {
        activeActivityId: null,
        updatedAt: now,
      });
    } else if (patch.status === "active") {
      batch.update(doc(db, "walls", wallId), {
        activeActivityId: activityId,
        updatedAt: now,
      });
    }
    await batch.commit();
  },

  async deleteActivity(wallId, activityId) {
    const db = requireDb();
    const resSnap = await getDocs(
      collection(db, "walls", wallId, "activities", activityId, "responses")
    );
    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> =
      resSnap.docs.map((d) => (b) => b.delete(d.ref));
    ops.push((b) => b.delete(doc(db, "walls", wallId, "activities", activityId)));
    await commitOpsInChunks(db, ops);
  },

  subscribeActivityResponses(wallId, activityId, cb) {
    const db = requireDb();
    return onSnapshot(
      collection(db, "walls", wallId, "activities", activityId, "responses"),
      (snap) => {
        cb(
          snap.docs.map((d) => ({
            uid: d.id,
            ...(d.data() as Omit<LiveActivityResponse, "uid">),
          }))
        );
      },
      (err) => {
        console.error("subscribeActivityResponses error:", err);
      }
    );
  },

  async getMyActivityResponse(wallId, activityId, uid) {
    const db = requireDb();
    const snap = await getDoc(
      doc(db, "walls", wallId, "activities", activityId, "responses", uid)
    );
    if (!snap.exists()) return null;
    return { uid: snap.id, ...(snap.data() as Omit<LiveActivityResponse, "uid">) };
  },

  async getAllActivityResponsesForWall(wallId, activityIds) {
    const db = requireDb();
    const result: Record<string, LiveActivityResponse[]> = {};
    await Promise.all(
      activityIds.map(async (activityId) => {
        const snap = await getDocs(
          collection(db, "walls", wallId, "activities", activityId, "responses")
        );
        result[activityId] = snap.docs.map((d) => ({
          uid: d.id,
          ...(d.data() as Omit<LiveActivityResponse, "uid">),
        }));
      })
    );
    return result;
  },

  async submitActivityResponse(wallId, activityId, response, options) {
    const db = requireDb();
    const { uid, ...rest } = response;
    const now = Date.now();
    const respRef = doc(db, "walls", wallId, "activities", activityId, "responses", uid);
    const pRef = doc(db, "walls", wallId, "participants", uid);
    const shouldAward = options?.awardPoints !== false;

    const targetPoints = shouldAward
      ? response.isCorrect === true
        ? POINTS_PER_CHOICE_CORRECT
        : POINTS_PER_ACTIVITY
      : 0;

    let delta = 0;
    let isFirstResponse = true;

    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(respRef);
      const prevAwarded = existingSnap.exists()
        ? (existingSnap.data() as Partial<LiveActivityResponse>).awardedPoints || 0
        : 0;
      isFirstResponse = !existingSnap.exists();
      delta = shouldAward ? targetPoints - prevAwarded : 0;

      tx.set(
        respRef,
        stripUndefined({
          ...rest,
          awardedPoints: shouldAward ? targetPoints : undefined,
          updatedAt: now,
        } as Record<string, unknown>)
      );
    });

    if (shouldAward && (delta !== 0 || isFirstResponse)) {
      try {
        await runTransaction(db, async (tx) => {
          const pSnap = await tx.get(pRef);
          if (pSnap.exists()) {
            const cur = pSnap.data() as Participant;
            tx.update(pRef, {
              nickname: response.authorName || cur.nickname,
              lastActiveAt: now,
              score: Math.max(0, (cur.score || 0) + delta),
              activityCount: (cur.activityCount || 0) + (isFirstResponse ? 1 : 0),
              activityPoints: Math.max(0, (cur.activityPoints || 0) + delta),
            });
          } else {
            tx.set(pRef, {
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
            });
          }
        });
      } catch {
        // Non-fatal: response already saved
      }
    }
  },

  async gradeActivityResponse(wallId, activityId, uid, isCorrect) {
    const db = requireDb();
    const now = Date.now();
    const respRef = doc(db, "walls", wallId, "activities", activityId, "responses", uid);
    const pRef = doc(db, "walls", wallId, "participants", uid);

    await runTransaction(db, async (tx) => {
      const respSnap = await tx.get(respRef);
      if (!respSnap.exists()) return;
      const respData = respSnap.data() as Omit<LiveActivityResponse, "uid">;
      const prevAwarded =
        typeof respData.awardedPoints === "number"
          ? respData.awardedPoints
          : POINTS_PER_ACTIVITY;
      const targetPoints =
        isCorrect === true ? POINTS_PER_CHOICE_CORRECT : POINTS_PER_ACTIVITY;
      const delta = targetPoints - prevAwarded;

      const pSnap = await tx.get(pRef);

      tx.update(respRef, {
        isCorrect: isCorrect === null ? deleteField() : isCorrect,
        awardedPoints: targetPoints,
        updatedAt: now,
      });

      if (delta !== 0 && pSnap.exists()) {
        const cur = pSnap.data() as Omit<Participant, "uid">;
        tx.update(pRef, {
          score: Math.max(0, (cur.score || 0) + delta),
          activityPoints: Math.max(0, (cur.activityPoints || 0) + delta),
          lastActiveAt: now,
        });
      }
    });
  },

  subscribeQuestionBank(wallId, cb) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "questionBank"),
      orderBy("order", "asc")
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<QuestionBankItem, "id">),
          }))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);
        cb(list);
      },
      () => {
        // Non-instructors or undeployed rules fallback silently to empty list
        cb([]);
      }
    );
  },

  async createQuestionBankItem(wallId, input) {
    const db = requireDb();
    const now = Date.now();
    const itemId = generateId("qb");
    const item: QuestionBankItem = {
      id: itemId,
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
      order: typeof input.order === "number" ? input.order : now,
      launchedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    const { id: _id, ...payload } = item;
    await setDoc(
      doc(db, "walls", wallId, "questionBank", itemId),
      stripUndefined(payload as unknown as Record<string, unknown>)
    );
    return item;
  },

  async updateQuestionBankItem(wallId, itemId, patch) {
    const db = requireDb();
    const now = Date.now();
    const updates: Record<string, unknown> = { updatedAt: now };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      if (v === null) {
        updates[k] = deleteField();
      } else {
        updates[k] = stripUndefinedValue(v);
      }
    }
    await updateDoc(doc(db, "walls", wallId, "questionBank", itemId), updates);
  },

  async deleteQuestionBankItem(wallId, itemId) {
    const db = requireDb();
    await deleteDoc(doc(db, "walls", wallId, "questionBank", itemId));
  },

  async reorderQuestionBank(wallId, orderedItemIds) {
    const db = requireDb();
    const now = Date.now();
    const batch = writeBatch(db);
    orderedItemIds.forEach((id, idx) => {
      batch.update(doc(db, "walls", wallId, "questionBank", id), {
        order: idx,
        updatedAt: now,
      });
    });
    await batch.commit();
  },

  subscribeDanmaku(wallId, cb, limitCount = 60) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "danmaku"),
      orderBy("createdAt", "desc"),
      limit(limitCount)
    );
    return onSnapshot(
      q,
      (snap) => {
        cb(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DanmakuMessage, "id">),
          }))
        );
      },
      (err) => {
        console.error("subscribeDanmaku error:", err);
      }
    );
  },

  async getAllDanmakuForWall(wallId) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "danmaku"),
      orderBy("createdAt", "asc"),
      limit(1000)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DanmakuMessage, "id">),
    }));
  },

  async sendDanmaku(wallId, input) {
    const db = requireDb();
    const now = Date.now();
    const id = generateId("dm");
    const msg: DanmakuMessage = {
      id,
      wallId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      isAnonymous: input.isAnonymous,
      text: input.text.trim().slice(0, 120),
      color: input.color,
      pinned: false,
      answered: false,
      createdAt: now,
    };
    const { id: _id, ...payload } = msg;
    await setDoc(doc(db, "walls", wallId, "danmaku", id), payload);

    // Auto +10 points for participant danmaku
    if (input.awardPoints !== false) {
      try {
        const pRef = doc(db, "walls", wallId, "participants", input.authorUid);
        const snap = await getDoc(pRef);
        if (snap.exists()) {
          await updateDoc(pRef, {
            nickname: input.authorName,
            lastActiveAt: now,
            score: increment(POINTS_PER_DANMAKU),
            danmakuCount: increment(1),
          });
        } else {
          await setDoc(pRef, {
            nickname: input.authorName,
            joinedAt: now,
            lastActiveAt: now,
            score: 0,
            postCount: 0,
            danmakuCount: 0,
            bonusPoints: 0,
          });
          await updateDoc(pRef, {
            lastActiveAt: now,
            score: increment(POINTS_PER_DANMAKU),
            danmakuCount: increment(1),
          });
        }
      } catch {
        // Non-blocking
      }
    }

    return msg;
  },

  async updateDanmaku(wallId, msgId, patch) {
    const db = requireDb();
    await updateDoc(
      doc(db, "walls", wallId, "danmaku", msgId),
      stripUndefined(patch as Record<string, unknown>)
    );
  },

  async deleteDanmaku(wallId, msgId) {
    const db = requireDb();
    await deleteDoc(doc(db, "walls", wallId, "danmaku", msgId));
  },

  subscribeTakeaway(wallId, kind, cb) {
    const db = requireDb();
    return onSnapshot(
      doc(db, "walls", wallId, "takeaways", kind),
      (snap) => {
        if (!snap.exists()) cb(null);
        else cb(snap.data() as TakeawayDoc);
      },
      (err) => {
        console.error("subscribeTakeaway error:", err);
      }
    );
  },

  async saveTakeawayDraft(wallId, takeawayDoc) {
    const db = requireDb();
    await setDoc(
      doc(db, "walls", wallId, "takeaways", "draft"),
      stripUndefined({ ...takeawayDoc, status: "draft", updatedAt: Date.now() })
    );
    await updateDoc(doc(db, "walls", wallId), {
      takeawayStatus: "draft",
      updatedAt: Date.now(),
    });
  },

  async publishTakeaway(wallId, takeawayDoc) {
    const db = requireDb();
    const now = Date.now();
    const published: TakeawayDoc = {
      ...takeawayDoc,
      status: "published",
      publishedAt: now,
      updatedAt: now,
    };
    const batch = writeBatch(db);
    batch.set(
      doc(db, "walls", wallId, "takeaways", "published"),
      stripUndefined(published as unknown as Record<string, unknown>)
    );
    // Keep takeaways/draft untouched so private instructorMarkdown is never wiped on publish
    batch.update(doc(db, "walls", wallId), {
      takeawayStatus: "published",
      status: "dismissed",
      updatedAt: now,
    });
    await batch.commit();
  },

  async setWallStatus(wallId, status: WallStatus) {
    const db = requireDb();
    await updateDoc(doc(db, "walls", wallId), {
      status,
      updatedAt: Date.now(),
    });
  },
};
