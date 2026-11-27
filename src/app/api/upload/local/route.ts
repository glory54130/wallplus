import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { MAX_UPLOAD_BYTES } from "@/types/wallplus";

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

export async function POST(req: NextRequest) {
  try {
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        { error: "線上環境不支援本機硬碟儲存，請改用 Supabase Storage。" },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const wallId = String(formData.get("wallId") || "general");
    const fileName = String(formData.get("fileName") || "upload.bin");

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "未收到上傳檔案" }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "單檔大小上限為 50MB" },
        { status: 413 }
      );
    }

    const safeWall = sanitizeSegment(wallId);
    const safeName = `${Date.now()}_${sanitizeSegment(fileName)}`;
    const targetDir = path.join(process.cwd(), "public", "uploads", safeWall);
    await mkdir(targetDir, { recursive: true });

    const arrayBuffer = await file.arrayBuffer();
    const fullPath = path.join(targetDir, safeName);
    await writeFile(fullPath, Buffer.from(arrayBuffer));

    return NextResponse.json({
      url: `/uploads/${safeWall}/${safeName}`,
      fileName,
      mimeType: file.type || "application/octet-stream",
      fileSize: file.size,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "本機儲存失敗" },
      { status: 500 }
    );
  }
}
