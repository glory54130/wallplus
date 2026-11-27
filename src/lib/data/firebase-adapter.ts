import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { generateId, generateWallCode } from "@/lib/utils";
import type {
  Comment,
  Participant,
  PollVote,
  Post,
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

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        out[k] = stripUndefined(v as Record<string, unknown>);
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

export const firebaseAdapter: WallAdapter = {
  subscribeWalls(cb) {
    const db = requireDb();
    const q = query(collection(db, "walls"), orderBy("createdAt", "desc"));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wall, "id">) })));
    });
  },

  subscribeWall(wallId, cb) {
    const db = requireDb();
    return onSnapshot(doc(db, "walls", wallId), (snap) => {
      if (!snap.exists()) {
        cb(null);
      } else {
        cb({ id: snap.id, ...(snap.data() as Omit<Wall, "id">) });
      }
    });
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

    const [secSnap, postSnap] = await Promise.all([
      getDocs(collection(db, "walls", oldWallId, "sections")),
      getDocs(collection(db, "walls", oldWallId, "posts")),
    ]);

    const batch = writeBatch(db);
    batch.set(
      doc(db, "walls", newWallId),
      stripUndefined({
        ...oldWall,
        updatedAt: now,
      } as unknown as Record<string, unknown>)
    );

    secSnap.docs.forEach((d) => {
      const sec = d.data() as Omit<Section, "id">;
      batch.set(
        doc(db, "walls", newWallId, "sections", d.id),
        stripUndefined({
          ...sec,
          wallId: newWallId,
          updatedAt: now,
        } as unknown as Record<string, unknown>)
      );
    });

    postSnap.docs.forEach((d) => {
      const p = d.data() as Omit<Post, "id">;
      batch.set(
        doc(db, "walls", newWallId, "posts", d.id),
        stripUndefined({
          ...p,
          wallId: newWallId,
          likeCount: 0,
          commentCount: 0,
          updatedAt: now,
        } as unknown as Record<string, unknown>)
      );
    });

    batch.delete(doc(db, "walls", oldWallId));
    await batch.commit();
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
            cmtBatch.set(cRef, {
              postId: newPostId,
              authorUid: comment.authorUid,
              authorName: comment.authorName,
              authorRole: comment.authorRole,
              text: comment.text,
              createdAt: comment.createdAt || now,
            });
          });
          await cmtBatch.commit();
        }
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
    return onSnapshot(q, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Section, "id">) }))
        .sort((a, b) => a.order - b.order);
      cb(list);
    });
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
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Post, "id">) })));
    });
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

  subscribeComments(wallId, postId, cb) {
    const db = requireDb();
    const q = query(
      collection(db, "walls", wallId, "posts", postId, "comments"),
      orderBy("createdAt", "asc")
    );
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comment, "id">) })));
    });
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
    batch.set(commentRef, {
      postId,
      authorUid: input.authorUid,
      authorName: input.authorName,
      authorRole: input.authorRole,
      text: input.text,
      createdAt: now,
    });
    batch.update(doc(db, "walls", wallId, "posts", postId), {
      commentCount: increment(1),
    });
    await batch.commit();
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
      }
    );
  },

  async toggleReaction(wallId, postId, uid, emoji = "❤️") {
    const db = requireDb();
    const refDoc = doc(db, "walls", wallId, "posts", postId, "reactions", uid);
    const postRef = doc(db, "walls", wallId, "posts", postId);
    const existing = await getDoc(refDoc);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(refDoc);
      batch.update(postRef, { likeCount: increment(-1) });
    } else {
      batch.set(refDoc, { emoji, createdAt: Date.now() });
      batch.update(postRef, { likeCount: increment(1) });
    }
    await batch.commit();
  },

  subscribePollVotes(wallId, postId, cb) {
    const db = requireDb();
    return onSnapshot(
      collection(db, "walls", wallId, "posts", postId, "pollVotes"),
      (snap) => {
        cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<PollVote, "uid">) })));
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
    return onSnapshot(collection(db, "walls", wallId, "participants"), (snap) => {
      cb(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Participant, "uid">) })));
    });
  },

  async registerParticipant(wallId, uid, nickname) {
    const db = requireDb();
    const now = Date.now();
    await setDoc(
      doc(db, "walls", wallId, "participants", uid),
      { nickname, joinedAt: now, lastActiveAt: now },
      { merge: true }
    );
  },

  async uploadMedia(wallId, authorUid, file, fileName) {
    const contentType = file.type || "application/octet-stream";

    // Step 1: Request upload strategy (Supabase free signed URL or local dev storage)
    const signRes = await fetch("/api/upload/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

  subscribeTakeaway(wallId, kind, cb) {
    const db = requireDb();
    return onSnapshot(doc(db, "walls", wallId, "takeaways", kind), (snap) => {
      if (!snap.exists()) cb(null);
      else cb(snap.data() as TakeawayDoc);
    });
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
    batch.set(
      doc(db, "walls", wallId, "takeaways", "draft"),
      stripUndefined({ ...published, status: "draft" } as unknown as Record<string, unknown>)
    );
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
