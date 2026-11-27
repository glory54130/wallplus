import { NextRequest, NextResponse } from "next/server";

export interface GifSearchResult {
  url: string;
  thumbnailUrl: string;
  title: string;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ results: [] });

  const results: GifSearchResult[] = [];
  const seen = new Set<string>();

  // Optional: Official Giphy API if GIPHY_API_KEY is configured
  const giphyKey = process.env.GIPHY_API_KEY?.trim();
  if (giphyKey) {
    try {
      const r = await fetch(
        `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(
          giphyKey
        )}&q=${encodeURIComponent(q)}&limit=12&rating=g`
      );
      if (r.ok) {
        const d = (await r.json()) as {
          data?: Array<{
            title?: string;
            images?: {
              fixed_width?: { url?: string };
              downsized?: { url?: string };
            };
          }>;
        };
        for (const item of d.data || []) {
          const url = item.images?.downsized?.url || item.images?.fixed_width?.url;
          const thumb = item.images?.fixed_width?.url || url;
          if (url && !seen.has(url)) {
            seen.add(url);
            results.push({
              url,
              thumbnailUrl: thumb || url,
              title: item.title || q,
            });
          }
        }
        if (results.length > 0) return NextResponse.json({ results });
      }
    } catch {
      // fall through
    }
  }

  // Zero-key parallel GIF search: Openverse (extension=gif) + Wikimedia Commons GIFs
  const [openverseRes, wikiRes] = await Promise.allSettled([
    fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
        q
      )}&extension=gif&page_size=10`,
      { headers: { "User-Agent": "WallplusClassroomApp/1.0" } }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(
        `${q} filetype:bitmap .gif`
      )}&prop=imageinfo&iiprop=url|mime|size&format=json`,
      { headers: { "User-Agent": "WallplusClassroomApp/1.0" } }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (openverseRes.status === "fulfilled" && openverseRes.value?.results) {
    for (const item of openverseRes.value.results as Array<{
      url?: string;
      thumbnail?: string;
      title?: string;
    }>) {
      const url = item.url;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      results.push({
        url,
        thumbnailUrl: url,
        title: item.title || q,
      });
    }
  }

  if (wikiRes.status === "fulfilled" && wikiRes.value?.query?.pages) {
    const pages = Object.values(wikiRes.value.query.pages) as Array<{
      title?: string;
      imageinfo?: Array<{ url?: string; mime?: string; size?: number }>;
    }>;
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      if (!info?.url || info.mime !== "image/gif") continue;
      if (info.size && info.size > 8 * 1024 * 1024) continue; // skip huge GIFs
      if (seen.has(info.url)) continue;
      seen.add(info.url);
      results.push({
        url: info.url,
        thumbnailUrl: info.url,
        title: (p.title || q).replace(/^File:/i, "").replace(/\.gif$/i, ""),
      });
    }
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}
