import { NextRequest, NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/types/wallplus";
import {
  checkRateLimit,
  verifyFirebaseIdToken,
  verifyWallAccess,
} from "@/lib/server-auth";
import {
  buildSafeObjectFileName,
  isProductionRuntime,
  isValidWallId,
  sanitizeIdSegment,
  validateUploadFile,
} from "@/lib/upload-security";

export const runtime = "nodejs";

const BUCKET_NAME = "wallplus-uploads";

async function ensureSupabaseBucket(supabaseUrl: string, serviceKey: string) {
  const res = await fetch(`${supabaseUrl}/storage/v1/bucket/${BUCKET_NAME}`, {
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
    },
  });
  if (res.ok) return;

  await fetch(`${supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: BUCKET_NAME,
      name: BUCKET_NAME,
      public: true,
      file_size_limit: MAX_UPLOAD_BYTES,
    }),
  });
}

export async function POST(req: NextRequest) {
  try {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      return NextResponse.json({ error: "請先登入後再上傳檔案" }, { status: 401 });
    }
    if (!checkRateLimit(`upload:${user.uid}`, 30, 60_000)) {
      return NextResponse.json(
        { error: "上傳過於頻繁，請稍候再試" },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      wallId?: string;
      fileName?: string;
      contentType?: string;
      fileSize?: number;
    };

    const wallId = String(body.wallId || "").trim();
    const fileName = String(body.fileName || "").trim();
    const contentType = String(body.contentType || "").trim();

    if (!wallId || !fileName) {
      return NextResponse.json({ error: "缺少上傳參數" }, { status: 400 });
    }

    if (!isValidWallId(wallId)) {
      return NextResponse.json({ error: "課程牆 ID 格式不正確" }, { status: 400 });
    }

    const wallAccess = await verifyWallAccess(wallId, user);
    if (!wallAccess.ok) {
      return NextResponse.json(
        { error: "無權上傳至該課程牆（課堂可能已結束或不存在）" },
        { status: 403 }
      );
    }

    if (typeof body.fileSize === "number" && body.fileSize > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "單檔大小上限為 50MB" },
        { status: 413 }
      );
    }

    const validation = validateUploadFile(fileName, contentType);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (supabaseUrl && serviceKey) {
      await ensureSupabaseBucket(supabaseUrl, serviceKey);

      const safeWall = sanitizeIdSegment(wallId);
      const safeUid = sanitizeIdSegment(user.uid);
      const safeName = buildSafeObjectFileName(validation.ext);
      const objectPath = `${safeWall}/${safeUid}/${safeName}`;

      const signRes = await fetch(
        `${supabaseUrl}/storage/v1/object/upload/sign/${BUCKET_NAME}/${objectPath}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        }
      );

      if (!signRes.ok) {
        const detail = await signRes.text();
        console.error("Supabase sign failed:", signRes.status, detail);
        return NextResponse.json(
          { error: "雲端儲存簽發上傳連結失敗，請稍後再試" },
          { status: 500 }
        );
      }

      const signData = (await signRes.json()) as { url?: string; token?: string };
      const signedUploadUrl = signData.url?.startsWith("http")
        ? signData.url
        : `${supabaseUrl}/storage/v1${signData.url}`;
      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`;

      return NextResponse.json({
        mode: "supabase-signed",
        signedUploadUrl,
        publicUrl,
        contentType: validation.normalizedMime,
      });
    }

    if (isProductionRuntime()) {
      return NextResponse.json(
        {
          error:
            "雲端環境尚未設定免費 Supabase Storage（請於 Vercel 環境變數填入 SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY）。",
        },
        { status: 503 }
      );
    }

    // Local development only: use local public/uploads storage
    return NextResponse.json({ mode: "local" });
  } catch (err) {
    console.error("Upload sign error:", err);
    return NextResponse.json(
      { error: "無法準備上傳通道，請稍後再試" },
      { status: 500 }
    );
  }
}
