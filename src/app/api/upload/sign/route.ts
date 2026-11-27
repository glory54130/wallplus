import { NextRequest, NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/types/wallplus";

const BUCKET_NAME = "wallplus-uploads";

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "file";
}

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
    const body = (await req.json()) as {
      wallId?: string;
      authorUid?: string;
      fileName?: string;
      contentType?: string;
      fileSize?: number;
    };

    if (!body.wallId || !body.fileName) {
      return NextResponse.json({ error: "缺少上傳參數" }, { status: 400 });
    }

    if (body.fileSize && body.fileSize > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "單檔大小上限為 50MB" },
        { status: 413 }
      );
    }

    const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (supabaseUrl && serviceKey) {
      await ensureSupabaseBucket(supabaseUrl, serviceKey);

      const safeWall = sanitizeSegment(body.wallId);
      const safeUid = sanitizeSegment(body.authorUid || "anon");
      const safeName = `${Date.now()}_${sanitizeSegment(body.fileName)}`;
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
        return NextResponse.json(
          { error: `Supabase Storage 簽發失敗：${detail}` },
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
      });
    }

    // On Vercel/serverless production without Supabase configured, tell admin clearly
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        {
          error:
            "雲端環境尚未設定免費 Supabase Storage（請於 Vercel 環境變數填入 SUPABASE_URL 與 SUPABASE_SERVICE_ROLE_KEY）。",
        },
        { status: 503 }
      );
    }

    // On local machine, use local public/uploads storage immediately (zero setup!)
    return NextResponse.json({ mode: "local" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "無法準備上傳通道" },
      { status: 500 }
    );
  }
}
