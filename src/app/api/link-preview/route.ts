import { NextRequest, NextResponse } from "next/server";

function extractMeta(html: string, property: string): string | undefined {
  const regexes = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, "i"),
  ];
  for (const re of regexes) {
    const m = html.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

function extractTitle(html: string): string | undefined {
  const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return m?.[1]?.trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string };
    const rawUrl = body.url?.trim();
    if (!rawUrl) {
      return NextResponse.json({ error: "缺少網址" }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return NextResponse.json({ error: "僅支援 http/https 網址" }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "網址格式不正確" }, { status: 400 });
    }

    // Basic SSRF protection: reject private/loopback hostnames
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host === "0.0.0.0" ||
      host.endsWith(".local")
    ) {
      return NextResponse.json({
        url: parsed.toString(),
        title: parsed.hostname,
        description: parsed.toString(),
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; WallplusPreviewBot/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "follow",
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("text/html")) {
        return NextResponse.json({
          url: parsed.toString(),
          title: parsed.pathname.split("/").pop() || parsed.hostname,
          description: parsed.hostname,
        });
      }

      const html = (await res.text()).slice(0, 60_000);
      const title =
        extractMeta(html, "og:title") ||
        extractMeta(html, "twitter:title") ||
        extractTitle(html) ||
        parsed.hostname;
      const description =
        extractMeta(html, "og:description") ||
        extractMeta(html, "description") ||
        "";
      let image =
        extractMeta(html, "og:image") ||
        extractMeta(html, "twitter:image");

      if (image && !/^https?:\/\//i.test(image)) {
        try {
          image = new URL(image, parsed.origin).toString();
        } catch {
          image = undefined;
        }
      }

      return NextResponse.json({
        url: parsed.toString(),
        title,
        description,
        thumbnailUrl: image,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return NextResponse.json(
      { error: "無法讀取該網頁預覽，仍可直接以連結卡片張貼" },
      { status: 200 }
    );
  }
}
