import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

interface FirestoreDoc {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function str(v?: FirestoreValue): string {
  return v?.stringValue ?? "";
}

function num(v?: FirestoreValue): number {
  if (typeof v?.doubleValue === "number") return v.doubleValue;
  if (typeof v?.integerValue === "string") return Number(v.integerValue) || 0;
  return 0;
}

function bool(v?: FirestoreValue): boolean {
  return Boolean(v?.booleanValue);
}

export async function GET(req: NextRequest) {
  const wallId = req.nextUrl.searchParams.get("wallId")?.trim();
  if (!wallId || !/^[a-zA-Z0-9_-]{3,80}$/.test(wallId)) {
    return NextResponse.json({ error: "無效的課堂代碼" }, { status: 400 });
  }

  const projectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "").trim();
  if (!projectId) {
    return NextResponse.json({ error: "Firestore 未設定" }, { status: 500 });
  }

  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents`;

  try {
    const [wallRes, queryRes] = await Promise.all([
      fetch(`${baseDocUrl}/walls/${encodeURIComponent(wallId)}`, {
        cache: "no-store",
      }),
      fetch(
        `${baseDocUrl}/walls/${encodeURIComponent(wallId)}:runQuery`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: "danmaku" }],
              orderBy: [
                { field: { fieldPath: "createdAt" }, direction: "DESCENDING" },
              ],
              limit: 30,
            },
          }),
        }
      ),
    ]);

    if (!wallRes.ok) {
      return NextResponse.json({ error: "找不到此課堂代碼" }, { status: 404 });
    }

    const wallDoc = (await wallRes.json()) as FirestoreDoc;
    const wallTitle = str(wallDoc.fields?.title) || `Wallplus (${wallId})`;
    const shortUrl = str(wallDoc.fields?.shortUrl);
    const origin = req.nextUrl.origin;
    const joinUrl = shortUrl || `${origin}/wall/${wallId}`;

    const danmaku: Array<{
      id: string;
      author: string;
      text: string;
      color: string;
      pinned: boolean;
      answered: boolean;
      createdAt: number;
    }> = [];

    if (queryRes.ok) {
      const rows = (await queryRes.json()) as Array<{
        document?: FirestoreDoc;
      }>;
      for (const row of rows) {
        const d = row.document;
        if (!d?.fields || !d.name) continue;
        const id = d.name.split("/").pop() || "";
        const isAnon = bool(d.fields.isAnonymous);
        danmaku.push({
          id,
          author: isAnon ? "匿名" : str(d.fields.authorName) || "學員",
          text: str(d.fields.text),
          color: str(d.fields.color) || "#ffffff",
          pinned: bool(d.fields.pinned),
          answered: bool(d.fields.answered),
          createdAt: num(d.fields.createdAt),
        });
      }
    }

    return NextResponse.json(
      {
        wallId,
        title: wallTitle,
        joinUrl,
        danmaku,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "讀取失敗" },
      { status: 500 }
    );
  }
}
