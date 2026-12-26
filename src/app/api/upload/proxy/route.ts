import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  verifyFirebaseIdToken,
  verifyWallAccess,
} from "@/lib/server-auth";
import {
  buildSafeObjectFileName,
  isValidWallId,
  sanitizeIdSegment,
  validateUploadFile,
} from "@/lib/upload-security";

export const runtime = "nodejs";

const BUCKET_NAME = "wallplus-uploads";
const MAX_PROXY_BYTES = 4 * 1024 * 1024; // 4 MB (safe under Vercel 4.5MB limit)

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

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: "尚未設定 Supabase Storage" },
        { status: 503 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const wallId = String(formData.get("wallId") || "").trim();
    const fileName = String(formData.get("fileName") || "photo.jpg").trim();

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "未收到上傳檔案" }, { status: 400 });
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

    if (file.size > MAX_PROXY_BYTES) {
      return NextResponse.json(
        { error: "代理上傳上限為 4MB" },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const validation = validateUploadFile(fileName, file.type || "", bytes);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const safeWall = sanitizeIdSegment(wallId);
    const safeUid = sanitizeIdSegment(user.uid);
    const safeName = buildSafeObjectFileName(validation.ext);
    const objectPath = `${safeWall}/${safeUid}/${safeName}`;

    const uploadRes = await fetch(
      `${supabaseUrl}/storage/v1/object/${BUCKET_NAME}/${objectPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          "Content-Type": validation.normalizedMime,
          "x-upsert": "true",
        },
        body: Buffer.from(bytes),
      }
    );

    if (!uploadRes.ok) {
      const detail = await uploadRes.text();
      console.error("Supabase proxy upload failed:", uploadRes.status, detail);
      return NextResponse.json(
        { error: "雲端儲存寫入失敗，請稍後再試" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      url: `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`,
      fileName,
      mimeType: validation.normalizedMime,
      fileSize: file.size,
    });
  } catch (err) {
    console.error("Upload proxy error:", err);
    return NextResponse.json(
      { error: "代理上傳失敗，請稍後再試" },
      { status: 500 }
    );
  }
}
