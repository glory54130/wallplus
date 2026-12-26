import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, verifyFirebaseIdToken } from "@/lib/server-auth";

export const runtime = "nodejs";

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
}

export async function GET(req: NextRequest) {
  const user = await verifyFirebaseIdToken(req);
  if (!user) {
    return NextResponse.json({ error: "請先登入" }, { status: 401 });
  }
  if (!checkRateLimit(`places:${user.uid}`, 30, 60_000)) {
    return NextResponse.json({ error: "查詢過於頻繁，請稍候再試" }, { status: 429 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }
  if (q.length > 120) {
    return NextResponse.json({ error: "搜尋關鍵字過長" }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const endpoint = `https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=zh-TW,en&q=${encodeURIComponent(q)}`;
    const res = await fetch(endpoint, {
      headers: {
        "User-Agent": "WallplusClassroomApp/1.0",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }
    const items = (await res.json()) as NominatimItem[];
    const results = items.map((item) => ({
      placeName: item.name || item.display_name.split(",")[0] || q,
      address: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    }));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  } finally {
    clearTimeout(timer);
  }
}
