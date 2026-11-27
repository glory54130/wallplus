import { NextRequest, NextResponse } from "next/server";

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  try {
    const endpoint = `https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=zh-TW,en&q=${encodeURIComponent(q)}`;
    const res = await fetch(endpoint, {
      headers: {
        "User-Agent": "WallplusClassroomApp/1.0",
      },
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
  }
}
