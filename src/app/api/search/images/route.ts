import { NextRequest, NextResponse } from "next/server";

export interface ImageSearchResult {
  url: string;
  thumbnailUrl: string;
  title: string;
  source: string;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ results: [] });

  const results: ImageSearchResult[] = [];
  const seen = new Set<string>();

  // Optional: Unsplash API if UNSPLASH_ACCESS_KEY is configured
  const unsplashKey = process.env.UNSPLASH_ACCESS_KEY?.trim();
  if (unsplashKey) {
    try {
      const r = await fetch(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=12`,
        { headers: { Authorization: `Client-ID ${unsplashKey}` } }
      );
      if (r.ok) {
        const d = (await r.json()) as {
          results?: Array<{
            alt_description?: string;
            urls?: { regular?: string; small?: string };
          }>;
        };
        for (const item of d.results || []) {
          const url = item.urls?.regular || item.urls?.small;
          if (url && !seen.has(url)) {
            seen.add(url);
            results.push({
              url,
              thumbnailUrl: item.urls?.small || url,
              title: item.alt_description || q,
              source: "Unsplash",
            });
          }
        }
        if (results.length > 0) return NextResponse.json({ results });
      }
    } catch {
      // fall through
    }
  }

  // Zero-key parallel search: Openverse + Wikimedia Commons (supports both Chinese & English!)
  const [openverseRes, wikiRes] = await Promise.allSettled([
    fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=10`,
      { headers: { "User-Agent": "WallplusClassroomApp/1.0" } }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${encodeURIComponent(
        q
      )}&prop=imageinfo&iiprop=url|mime&iiurlwidth=480&format=json`,
      { headers: { "User-Agent": "WallplusClassroomApp/1.0" } }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (openverseRes.status === "fulfilled" && openverseRes.value?.results) {
    for (const item of openverseRes.value.results as Array<{
      url?: string;
      thumbnail?: string;
      title?: string;
    }>) {
      const url = item.url || item.thumbnail;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      results.push({
        url,
        thumbnailUrl: item.thumbnail || url,
        title: item.title || q,
        source: "Openverse",
      });
    }
  }

  if (wikiRes.status === "fulfilled" && wikiRes.value?.query?.pages) {
    const pages = Object.values(wikiRes.value.query.pages) as Array<{
      title?: string;
      imageinfo?: Array<{ url?: string; thumburl?: string; mime?: string }>;
    }>;
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      if (!info?.url || !info.mime?.startsWith("image/")) continue;
      if (info.mime === "image/tiff" || info.mime === "image/x-xcf") continue;
      const thumb = info.thumburl || info.url;
      if (seen.has(info.url)) continue;
      seen.add(info.url);
      results.push({
        url: thumb,
        thumbnailUrl: thumb,
        title: (p.title || q).replace(/^File:/i, "").replace(/\.[^.]+$/, ""),
        source: "Wikimedia",
      });
    }
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}
