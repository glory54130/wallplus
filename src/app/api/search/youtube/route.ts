import { NextRequest, NextResponse } from "next/server";

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnailUrl: string;
  url: string;
}

function collectVideoRenderers(
  node: unknown,
  out: YouTubeSearchResult[],
  seen: Set<string>
) {
  if (!node || typeof node !== "object" || out.length >= 12) return;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out, seen);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === "object") {
    const vr = obj.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === "string" ? vr.videoId : "";
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const titleObj = vr.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const title =
        titleObj?.runs?.map((r) => r.text || "").join("") ||
        titleObj?.simpleText ||
        "YouTube 影片";
      const ownerObj = vr.ownerText as { runs?: Array<{ text?: string }> } | undefined;
      const channel = ownerObj?.runs?.[0]?.text || "";
      const lenObj = vr.lengthText as { simpleText?: string } | undefined;
      const duration = lenObj?.simpleText || "";
      out.push({
        videoId,
        title,
        channel,
        duration,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
    }
    return;
  }
  for (const val of Object.values(obj)) {
    if (out.length >= 12) break;
    collectVideoRenderers(val, out, seen);
  }
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  // Optional: Official YouTube Data API v3 when YOUTUBE_API_KEY is configured
  const ytKey = process.env.YOUTUBE_API_KEY?.trim();
  if (ytKey) {
    try {
      const apiRes = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12&q=${encodeURIComponent(
          q
        )}&key=${encodeURIComponent(ytKey)}`
      );
      if (apiRes.ok) {
        const data = (await apiRes.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              channelTitle?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
          }>;
        };
        const results: YouTubeSearchResult[] = (data.items || [])
          .filter((item) => item.id?.videoId)
          .map((item) => {
            const id = item.id!.videoId!;
            return {
              videoId: id,
              title: item.snippet?.title || "YouTube 影片",
              channel: item.snippet?.channelTitle || "",
              duration: "",
              thumbnailUrl:
                item.snippet?.thumbnails?.medium?.url ||
                item.snippet?.thumbnails?.high?.url ||
                `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              url: `https://www.youtube.com/watch?v=${id}`,
            };
          });
        return NextResponse.json({ results });
      }
    } catch {
      // fall through to no-key parser
    }
  }

  // Zero-key live YouTube search
  try {
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
        },
      }
    );
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
    if (!match?.[1]) {
      return NextResponse.json({ results: [] });
    }
    const parsed = JSON.parse(match[1]) as unknown;
    const results: YouTubeSearchResult[] = [];
    collectVideoRenderers(parsed, results, new Set<string>());
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
