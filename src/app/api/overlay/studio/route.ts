import { NextRequest, NextResponse } from "next/server";
import { computeActivitySummary } from "@/lib/live-analytics";
import type {
  LiveActivity,
  LiveActivityResponse,
  LiveActivityType,
  QuestionBankItem,
} from "@/types/wallplus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================================
// Firestore REST Value <-> JS JSON Helpers
// ============================================================================

interface FsValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  stringValue?: string;
  arrayValue?: { values?: FsValue[] };
  mapValue?: { fields?: Record<string, FsValue> };
}

interface FsDoc {
  name?: string;
  fields?: Record<string, FsValue>;
}

function fromFsValue(v: FsValue | undefined): unknown {
  if (!v) return undefined;
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) return v.stringValue ?? "";
  if ("arrayValue" in v) {
    return (v.arrayValue?.values || []).map((item) => fromFsValue(item));
  }
  if ("mapValue" in v) {
    return fromFsFields(v.mapValue?.fields);
  }
  return undefined;
}

function fromFsFields(fields?: Record<string, FsValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

function toFsValue(v: unknown): FsValue {
  if (v === null) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") {
    if (Number.isInteger(v) && Math.abs(v) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(v) };
    }
    return { doubleValue: v };
  }
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) {
    return {
      arrayValue: {
        values: v.filter((x) => x !== undefined).map((x) => toFsValue(x)),
      },
    };
  }
  if (typeof v === "object") {
    return { mapValue: { fields: toFsFields(v as Record<string, unknown>) } };
  }
  return { nullValue: null };
}

function toFsFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFsValue(v);
    }
  }
  return fields;
}

function docIdFromName(name?: string): string {
  if (!name) return "";
  const parts = name.split("/");
  return parts[parts.length - 1] || "";
}

function getBaseDocUrl(): string {
  const projectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim();
  if (!projectId) throw new Error("Firestore 尚未設定");
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents`;
}

function authHeaders(idToken?: string | null): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (idToken) h.Authorization = `Bearer ${idToken}`;
  return h;
}

function extractBearer(req: NextRequest): string | null {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim() || null;
  }
  return null;
}

const ALLOWED_ACTIVITY_TYPES: ReadonlySet<LiveActivityType> = new Set([
  "poll",
  "choice",
  "short_answer",
  "rating",
  "hotspot",
  "handwriting",
  "ordering",
  "drag_drop",
]);

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function fsGetDoc(
  path: string,
  idToken?: string | null
): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${getBaseDocUrl()}/${path}`, {
    headers: authHeaders(idToken),
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errText = await res.text();
    console.error("Firestore GET failed:", res.status, errText.slice(0, 400));
    throw new Error(`資料庫讀取失敗 (${res.status})`);
  }
  const doc = (await res.json()) as FsDoc;
  return { id: docIdFromName(doc.name), ...fromFsFields(doc.fields) };
}

async function fsListCollection(
  path: string,
  idToken?: string | null,
  pageSize = 1000,
  maxDocs = 2000
): Promise<Array<Record<string, unknown>>> {
  const results: Array<Record<string, unknown>> = [];
  let pageToken = "";
  const effectivePageSize = Math.min(Math.max(1, pageSize), 1000);

  while (results.length < maxDocs) {
    const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "";
    const res = await fetch(
      `${getBaseDocUrl()}/${path}?pageSize=${effectivePageSize}${tokenParam}`,
      {
        headers: authHeaders(idToken),
        cache: "no-store",
      }
    );
    if (!res.ok) break;
    const data = (await res.json()) as {
      documents?: FsDoc[];
      nextPageToken?: string;
    };
    for (const d of data.documents || []) {
      results.push({
        id: docIdFromName(d.name),
        ...fromFsFields(d.fields),
      });
    }
    if (!data.nextPageToken || (data.documents || []).length === 0) break;
    pageToken = data.nextPageToken;
  }
  return results.slice(0, maxDocs);
}

/**
 * Uses Firestore server-side COUNT(*) aggregation (1 read per 1,000 docs instead of N reads!).
 */
async function fsCountCollection(
  parentPath: string,
  collectionId: string,
  idToken?: string | null
): Promise<number> {
  try {
    const res = await fetch(`${getBaseDocUrl()}/${parentPath}:runAggregationQuery`, {
      method: "POST",
      headers: authHeaders(idToken),
      cache: "no-store",
      body: JSON.stringify({
        structuredAggregationQuery: {
          structuredQuery: {
            from: [{ collectionId }],
          },
          aggregations: [{ alias: "total", count: {} }],
        },
      }),
    });
    if (!res.ok) return 0;
    const rows = (await res.json()) as Array<{
      result?: { aggregateFields?: { total?: { integerValue?: string } } };
    }>;
    const val = rows?.[0]?.result?.aggregateFields?.total?.integerValue;
    return val ? Number(val) || 0 : 0;
  } catch {
    return 0;
  }
}

async function fsQueryRecentDanmaku(
  encWall: string,
  idToken?: string | null,
  limitCount = 25
): Promise<Array<Record<string, unknown>>> {
  try {
    const res = await fetch(`${getBaseDocUrl()}/walls/${encWall}:runQuery`, {
      method: "POST",
      headers: authHeaders(idToken),
      cache: "no-store",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "danmaku" }],
          orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: FsDoc }>;
    const out: Array<Record<string, unknown>> = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      out.push({
        id: docIdFromName(row.document.name),
        ...fromFsFields(row.document.fields),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fsPatchDoc(
  path: string,
  fields: Record<string, unknown>,
  idToken: string
): Promise<void> {
  const keys = Object.keys(fields).filter((k) => fields[k] !== undefined);
  const mask = keys
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join("&");
  const res = await fetch(`${getBaseDocUrl()}/${path}?${mask}`, {
    method: "PATCH",
    headers: authHeaders(idToken),
    body: JSON.stringify({ fields: toFsFields(fields) }),
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error("Firestore PATCH failed:", res.status, detail.slice(0, 400));
    throw new Error(`資料庫更新失敗 (${res.status})`);
  }
}

async function fsCreateDoc(
  collectionPath: string,
  docId: string,
  fields: Record<string, unknown>,
  idToken: string
): Promise<void> {
  const res = await fetch(
    `${getBaseDocUrl()}/${collectionPath}?documentId=${encodeURIComponent(docId)}`,
    {
      method: "POST",
      headers: authHeaders(idToken),
      body: JSON.stringify({ fields: toFsFields(fields) }),
    }
  );
  if (!res.ok) {
    const detail = await res.text();
    console.error("Firestore CREATE failed:", res.status, detail.slice(0, 400));
    throw new Error(`資料庫建立失敗 (${res.status})`);
  }
}

async function closeActiveActivityIfAny(
  wallId: string,
  activeActivityId: string | null | undefined,
  idToken: string
) {
  if (!activeActivityId) return;
  try {
    const act = (await fsGetDoc(
      `walls/${encodeURIComponent(wallId)}/activities/${encodeURIComponent(activeActivityId)}`,
      idToken
    )) as unknown as LiveActivity | null;
    if (!act || act.status === "closed") return;
    const rawResps = await fsListCollection(
      `walls/${encodeURIComponent(wallId)}/activities/${encodeURIComponent(activeActivityId)}/responses`,
      idToken,
      1000
    );
    const resps = rawResps.map((r) => ({
      ...(r as unknown as LiveActivityResponse),
      uid: String(r.id || ""),
    }));
    const summary = computeActivitySummary(act, resps);
    const now = Date.now();
    await fsPatchDoc(
      `walls/${encodeURIComponent(wallId)}/activities/${encodeURIComponent(activeActivityId)}`,
      { status: "closed", summary, closedAt: now, updatedAt: now },
      idToken
    );
  } catch {
    // non-fatal
  }
}

// ============================================================================
// GET /api/overlay/studio?wallId=...
// ============================================================================

export async function GET(req: NextRequest) {
  const wallId = req.nextUrl.searchParams.get("wallId")?.trim();
  if (!wallId || !/^[a-zA-Z0-9_-]{3,80}$/.test(wallId)) {
    return NextResponse.json({ error: "無效的課堂代碼" }, { status: 400 });
  }
  const idToken = extractBearer(req);
  const encWall = encodeURIComponent(wallId);

  try {
    const wall = await fsGetDoc(`walls/${encWall}`, idToken);
    if (!wall) {
      return NextResponse.json({ error: "找不到此課堂代碼" }, { status: 404 });
    }

    const origin = req.nextUrl.origin;
    const shortUrl = typeof wall.shortUrl === "string" ? wall.shortUrl : "";
    const joinUrl = shortUrl || `${origin}/wall/${wallId}`;

    const includeBank = req.nextUrl.searchParams.get("includeBank") !== "0";

    const [danmakuRaw, participantCount, bankRaw] = await Promise.all([
      fsQueryRecentDanmaku(encWall, idToken, 25),
      fsCountCollection(`walls/${encWall}`, "participants", idToken),
      idToken && includeBank
        ? fsListCollection(`walls/${encWall}/questionBank`, idToken, 200)
        : Promise.resolve(null),
    ]);

    const danmaku = danmakuRaw
      .map((d) => ({
        id: String(d.id || ""),
        author: d.isAnonymous ? "匿名" : String(d.authorName || "學員"),
        text: String(d.text || ""),
        color: String(d.color || "#ffffff"),
        pinned: Boolean(d.pinned),
        answered: Boolean(d.answered),
        createdAt: Number(d.createdAt || 0),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);

    const questionBank =
      bankRaw === null
        ? undefined
        : bankRaw
            .map((b) => {
              const item = b as unknown as QuestionBankItem;
              return {
                id: String(item.id || ""),
                type: item.type,
                title: item.title || "",
                prompt: item.prompt || "",
                screenshotUrl: item.screenshotUrl || "",
                allowMultiple: Boolean(item.allowMultiple),
                hasCorrectOrder: Boolean(item.hasCorrectOrder),
                optionCount: Array.isArray(item.options) ? item.options.length : 0,
                zoneCount: item.dragDropConfig?.zones?.length || 0,
                launchedCount: Number(item.launchedCount || 0),
                order: Number(item.order ?? 0),
                createdAt: Number(item.createdAt || 0),
              };
            })
            .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);

    let activeActivity: {
      id: string;
      type: string;
      title: string;
      status: string;
      responseCount: number;
    } | null = null;

    const activeId =
      typeof wall.activeActivityId === "string" && wall.activeActivityId
        ? wall.activeActivityId
        : null;

    if (activeId) {
      const actDoc = await fsGetDoc(
        `walls/${encWall}/activities/${encodeURIComponent(activeId)}`,
        idToken
      );
      if (actDoc && actDoc.status !== "closed") {
        let respCount = Number(
          (actDoc.summary as { responseCount?: number } | undefined)?.responseCount || 0
        );
        if (idToken) {
          respCount = await fsCountCollection(
            `walls/${encWall}/activities/${encodeURIComponent(activeId)}`,
            "responses",
            idToken
          );
        }
        activeActivity = {
          id: activeId,
          type: String(actDoc.type || ""),
          title: String(actDoc.title || ""),
          status: String(actDoc.status || "active"),
          responseCount: respCount,
        };
      }
    }

    return NextResponse.json(
      {
        wallId,
        title: String(wall.title || `Wallplus (${wallId})`),
        joinUrl,
        authenticated: Boolean(idToken),
        buzzer: wall.buzzer || null,
        activeDraw: wall.activeDraw || null,
        activeActivity,
        participantCount,
        ...(questionBank !== undefined ? { questionBank } : {}),
        danmaku,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "讀取控台狀態失敗" },
      { status: 500 }
    );
  }
}

// ============================================================================
// POST /api/overlay/studio  (Instructor Authenticated Actions)
// ============================================================================

export async function POST(req: NextRequest) {
  const idToken = extractBearer(req);
  if (!idToken) {
    return NextResponse.json(
      { error: "尚未配對講師身分，請先從網頁版複製「桌面小幫手連線碼」貼入" },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const wallId = String(body.wallId || "").trim();
    const action = String(body.action || "").trim();

    if (!wallId || !/^[a-zA-Z0-9_-]{3,80}$/.test(wallId)) {
      return NextResponse.json({ error: "無效的課堂代碼" }, { status: 400 });
    }

    const encWall = encodeURIComponent(wallId);
    const now = Date.now();

    if (action === "launch_bank") {
      const bankItemId = String(body.bankItemId || "").trim();
      if (!bankItemId) {
        return NextResponse.json({ error: "缺少題庫項目 ID" }, { status: 400 });
      }
      const wall = await fsGetDoc(`walls/${encWall}`, idToken);
      const bankItem = (await fsGetDoc(
        `walls/${encWall}/questionBank/${encodeURIComponent(bankItemId)}`,
        idToken
      )) as unknown as QuestionBankItem | null;
      if (!bankItem) {
        return NextResponse.json({ error: "找不到該題庫題目" }, { status: 404 });
      }

      await closeActiveActivityIfAny(
        wallId,
        typeof wall?.activeActivityId === "string" ? wall.activeActivityId : null,
        idToken
      );

      const actId = genId("act");
      const actPayload: Record<string, unknown> = {
        wallId,
        type: bankItem.type,
        title: bankItem.title || "即時互動題",
        status: "active",
        createdAt: now,
        updatedAt: now,
      };
      if (bankItem.prompt) actPayload.prompt = bankItem.prompt;
      if (bankItem.screenshotUrl) actPayload.screenshotUrl = bankItem.screenshotUrl;
      if (bankItem.options) actPayload.options = bankItem.options;
      if (typeof bankItem.allowMultiple === "boolean")
        actPayload.allowMultiple = bankItem.allowMultiple;
      if (bankItem.correctOptions) actPayload.correctOptions = bankItem.correctOptions;
      if (bankItem.ratingMax) actPayload.ratingMax = bankItem.ratingMax;
      if (typeof bankItem.hasCorrectOrder === "boolean")
        actPayload.hasCorrectOrder = bankItem.hasCorrectOrder;
      if (bankItem.dragDropConfig) actPayload.dragDropConfig = bankItem.dragDropConfig;

      await fsCreateDoc(`walls/${encWall}/activities`, actId, actPayload, idToken);
      await fsPatchDoc(
        `walls/${encWall}`,
        { activeActivityId: actId, updatedAt: now },
        idToken
      );
      await fsPatchDoc(
        `walls/${encWall}/questionBank/${encodeURIComponent(bankItemId)}`,
        {
          launchedCount: Number(bankItem.launchedCount || 0) + 1,
          lastLaunchedAt: now,
          updatedAt: now,
        },
        idToken
      );

      return NextResponse.json({ ok: true, activityId: actId });
    }

    if (action === "launch_quick") {
      const rawType = String(body.type || "poll") as LiveActivityType;
      if (!ALLOWED_ACTIVITY_TYPES.has(rawType)) {
        return NextResponse.json({ error: "不支援的題型" }, { status: 400 });
      }
      const type = rawType;
      const title = String(body.title || "").trim() || "即時截圖互動";
      const prompt = String(body.prompt || "").trim();
      const screenshotUrl = String(body.screenshotUrl || "").trim();
      const options = Array.isArray(body.options)
        ? body.options.map((o) => String(o)).filter(Boolean)
        : undefined;
      const allowMultiple =
        typeof body.allowMultiple === "boolean" ? body.allowMultiple : undefined;
      const correctOptions = Array.isArray(body.correctOptions)
        ? body.correctOptions.map((o) => String(o)).filter(Boolean)
        : undefined;
      const ratingMax = body.ratingMax === 10 ? 10 : body.ratingMax === 5 ? 5 : undefined;

      const wall = await fsGetDoc(`walls/${encWall}`, idToken);
      await closeActiveActivityIfAny(
        wallId,
        typeof wall?.activeActivityId === "string" ? wall.activeActivityId : null,
        idToken
      );

      const actId = genId("act");
      const actPayload: Record<string, unknown> = {
        wallId,
        type,
        title,
        status: "active",
        createdAt: now,
        updatedAt: now,
      };
      if (prompt) actPayload.prompt = prompt;
      if (screenshotUrl) actPayload.screenshotUrl = screenshotUrl;
      if (options && options.length > 0) actPayload.options = options;
      if (typeof allowMultiple === "boolean") actPayload.allowMultiple = allowMultiple;
      if (correctOptions && correctOptions.length > 0)
        actPayload.correctOptions = correctOptions;
      if (ratingMax) actPayload.ratingMax = ratingMax;

      await fsCreateDoc(`walls/${encWall}/activities`, actId, actPayload, idToken);
      await fsPatchDoc(
        `walls/${encWall}`,
        { activeActivityId: actId, updatedAt: now },
        idToken
      );

      return NextResponse.json({ ok: true, activityId: actId });
    }

    if (action === "reveal_activity" || action === "close_activity") {
      const activityId = String(body.activityId || "").trim();
      if (!activityId) {
        return NextResponse.json({ error: "缺少題目 ID" }, { status: 400 });
      }
      const act = (await fsGetDoc(
        `walls/${encWall}/activities/${encodeURIComponent(activityId)}`,
        idToken
      )) as unknown as LiveActivity | null;
      if (!act) {
        return NextResponse.json({ error: "找不到該互動題" }, { status: 404 });
      }
      const rawResps = await fsListCollection(
        `walls/${encWall}/activities/${encodeURIComponent(activityId)}/responses`,
        idToken,
        1000
      );
      const resps = rawResps.map((r) => ({
        ...(r as unknown as LiveActivityResponse),
        uid: String(r.id || ""),
      }));
      const summary = computeActivitySummary(act, resps);

      if (action === "reveal_activity") {
        await fsPatchDoc(
          `walls/${encWall}/activities/${encodeURIComponent(activityId)}`,
          { status: "revealed", summary, updatedAt: now },
          idToken
        );
      } else {
        await fsPatchDoc(
          `walls/${encWall}/activities/${encodeURIComponent(activityId)}`,
          { status: "closed", summary, closedAt: now, updatedAt: now },
          idToken
        );
        await fsPatchDoc(
          `walls/${encWall}`,
          { activeActivityId: null, updatedAt: now },
          idToken
        );
      }
      return NextResponse.json({ ok: true, responseCount: resps.length });
    }

    if (action === "draw_winner") {
      const exclude = new Set(
        Array.isArray(body.excludeUids) ? body.excludeUids.map(String) : []
      );
      const round = Math.max(1, Number(body.round || 1));
      const participants = await fsListCollection(
        `walls/${encWall}/participants`,
        idToken,
        1000
      );
      const pool = participants.filter((p) => !exclude.has(String(p.id || "")));
      if (pool.length === 0) {
        return NextResponse.json(
          { error: "目前沒有可抽籤的學員（請確認學員已加入或取消排除）" },
          { status: 400 }
        );
      }
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const activeDraw = {
        winnerUid: String(picked.id || ""),
        winnerName: String(picked.nickname || "學員").slice(0, 40),
        drawnAt: now,
        round,
      };
      await fsPatchDoc(
        `walls/${encWall}`,
        { activeDraw, updatedAt: now },
        idToken
      );
      return NextResponse.json({ ok: true, activeDraw });
    }

    if (action === "clear_draw") {
      await fsPatchDoc(
        `walls/${encWall}`,
        { activeDraw: null, updatedAt: now },
        idToken
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "start_buzzer") {
      const prompt = String(body.prompt || "").trim().slice(0, 200);
      const buzzer: Record<string, unknown> = {
        id: genId("bz"),
        status: "open",
        startedAt: now,
      };
      if (prompt) buzzer.prompt = prompt;
      await fsPatchDoc(
        `walls/${encWall}`,
        { buzzer, updatedAt: now },
        idToken
      );
      return NextResponse.json({ ok: true, buzzer });
    }

    if (action === "close_buzzer") {
      await fsPatchDoc(
        `walls/${encWall}`,
        { buzzer: null, updatedAt: now },
        idToken
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "award_bonus") {
      const uid = String(body.uid || "").trim();
      const rawDelta = Number(body.deltaPoints);
      if (
        !uid ||
        !Number.isInteger(rawDelta) ||
        rawDelta === 0 ||
        rawDelta < -1000 ||
        rawDelta > 1000
      ) {
        return NextResponse.json(
          { error: "加分參數無效（須為 -1000 到 1000 之間的非零整數）" },
          { status: 400 }
        );
      }
      const delta = rawDelta;
      const p = await fsGetDoc(
        `walls/${encWall}/participants/${encodeURIComponent(uid)}`,
        idToken
      );
      if (!p) {
        return NextResponse.json({ error: "找不到該學員" }, { status: 404 });
      }
      const nextBonus = Math.max(0, Number(p.bonusPoints || 0) + delta);
      const nextScore = Math.max(0, Number(p.score || 0) + delta);
      await fsPatchDoc(
        `walls/${encWall}/participants/${encodeURIComponent(uid)}`,
        { bonusPoints: nextBonus, score: nextScore, lastActiveAt: now },
        idToken
      );
      return NextResponse.json({ ok: true, score: nextScore });
    }

    return NextResponse.json({ error: `不支援的操作：${action}` }, { status: 400 });
  } catch (err) {
    console.error("Overlay studio action error:", err);
    return NextResponse.json(
      { error: "操作失敗，請稍後再試" },
      { status: 500 }
    );
  }
}
