import { NextRequest, NextResponse } from "next/server";

export interface WebSearchResult {
  title: string;
  url: string;
  description: string;
}

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, "")
    .trim();
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ results: [] });

  const results: WebSearchResult[] = [];
  const seen = new Set<string>();

  // Optional: Google Custom Search API if configured
  const gKey = process.env.GOOGLE_SEARCH_API_KEY?.trim();
  const gCx = process.env.GOOGLE_SEARCH_CX?.trim();
  if (gKey && gCx) {
    try {
      const r = await fetch(
        `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
          gKey
        )}&cx=${encodeURIComponent(gCx)}&q=${encodeURIComponent(q)}&num=8`
      );
      if (r.ok) {
        const d = (await r.json()) as {
          items?: Array<{ title?: string; link?: string; snippet?: string }>;
        };
        for (const item of d.items || []) {
          if (!item.link || seen.has(item.link)) continue;
          seen.add(item.link);
          results.push({
            title: item.title || item.link,
            url: item.link,
            description: item.snippet || "",
          });
        }
        if (results.length > 0) return NextResponse.json({ results });
      }
    } catch {
      // fall through
    }
  }

  // Zero-key parallel live search: Bing RSS + Chinese Wikipedia OpenSearch
  const [bingRes, wikiRes] = await Promise.allSettled([
    fetch(
      `https://www.bing.com/search?format=rss&setlang=zh-Hant&q=${encodeURIComponent(
        q
      )}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
        },
      }
    ).then((r) => (r.ok ? r.text() : "")),
    fetch(
      `https://zh.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
        q
      )}&limit=5&format=json`,
      { headers: { "User-Agent": "WallplusClassroomApp/1.0" } }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  if (bingRes.status === "fulfilled" && bingRes.value) {
    const matches = [
      ...bingRes.value.matchAll(
        /<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>[\s\S]*?<description>([\s\S]*?)<\/description>/g
      ),
    ];
    for (const m of matches) {
      const title = decodeXml(m[1] || "");
      const url = decodeXml(m[2] || "");
      const description = decodeXml(m[3] || "");
      if (!url || !url.startsWith("http") || seen.has(url)) continue;
      seen.add(url);
      results.push({ title: title || url, url, description });
    }
  }

  if (wikiRes.status === "fulfilled" && Array.isArray(wikiRes.value)) {
    const titles = (wikiRes.value[1] || []) as string[];
    const descs = (wikiRes.value[2] || []) as string[];
    const urls = (wikiRes.value[3] || []) as string[];
    for (let i = 0; i < titles.length; i++) {
      const url = urls[i];
      if (!url || seen.has(url)) continue;
      seen.add(url);
      results.push({
        title: `${titles[i]} - 維基百科`,
        url,
        description: descs[i] || "維基百科條目",
      });
    }
  }

  return NextResponse.json({ results: results.slice(0, 10) });
}
