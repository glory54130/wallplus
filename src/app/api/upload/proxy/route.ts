import { NextRequest, NextResponse } from "next/server";

const BUCKET_NAME = "wallplus-uploads";
const MAX_PROXY_BYTES = 4 * 1024 * 1024; // 4 MB (safe under Vercel 4.5MB limit)

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

export async function POST(req: NextRequest) {
  try {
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
    const wallId = String(formData.get("wallId") || "general");
    const authorUid = String(formData.get("authorUid") || "anon");
    const fileName = String(formData.get("fileName") || "photo.jpg");

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "未收到上傳檔案" }, { status: 400 });
    }

    if (file.size > MAX_PROXY_BYTES) {
      return NextResponse.json(
        { error: "代理上傳上限為 4MB" },
        { status: 413 }
      );
    }

    const safeWall = sanitizeSegment(wallId);
    const safeUid = sanitizeSegment(authorUid);
    const safeName = `${Date.now()}_${sanitizeSegment(fileName)}`;
    const objectPath = `${safeWall}/${safeUid}/${safeName}`;
    const contentType = file.type || "application/octet-stream";

    const arrayBuffer = await file.arrayBuffer();
    const uploadRes = await fetch(
      `${supabaseUrl}/storage/v1/object/${BUCKET_NAME}/${objectPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          "Content-Type": contentType,
          "x-upsert": "true",
        },
        body: Buffer.from(arrayBuffer),
      }
    );

    if (!uploadRes.ok) {
      const detail = await uploadRes.text();
      return NextResponse.json(
        { error: `雲端儲存寫入失敗：${detail}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      url: `${supabaseUrl}/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`,
      fileName,
      mimeType: contentType,
      fileSize: file.size,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "代理上傳失敗" },
      { status: 500 }
    );
  }
}
