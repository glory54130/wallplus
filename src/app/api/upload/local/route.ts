import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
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

export async function POST(req: NextRequest) {
  try {
    if (isProductionRuntime()) {
      return NextResponse.json(
        { error: "線上環境不支援本機硬碟儲存，請改用 Supabase Storage。" },
        { status: 403 }
      );
    }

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

    const formData = await req.formData();
    const file = formData.get("file");
    const wallId = String(formData.get("wallId") || "").trim();
    const fileName = String(formData.get("fileName") || "upload.bin").trim();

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

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "單檔大小上限為 50MB" },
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
    const safeName = buildSafeObjectFileName(validation.ext);
    const baseDir = path.resolve(process.cwd(), "public", "uploads");
    const targetDir = path.resolve(baseDir, safeWall);
    if (!targetDir.startsWith(baseDir + path.sep)) {
      return NextResponse.json({ error: "非法上傳路徑" }, { status: 400 });
    }

    await mkdir(targetDir, { recursive: true });
    const fullPath = path.resolve(targetDir, safeName);
    if (!fullPath.startsWith(targetDir + path.sep)) {
      return NextResponse.json({ error: "非法檔案名稱" }, { status: 400 });
    }
    await writeFile(fullPath, Buffer.from(bytes));

    return NextResponse.json({
      url: `/uploads/${safeWall}/${safeName}`,
      fileName,
      mimeType: validation.normalizedMime,
      fileSize: file.size,
    });
  } catch (err) {
    console.error("Local upload error:", err);
    return NextResponse.json(
      { error: "本機儲存失敗，請稍後再試" },
      { status: 500 }
    );
  }
}
