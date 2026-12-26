import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, verifyFirebaseIdToken } from "@/lib/server-auth";

export const runtime = "nodejs";

const MAX_HTML_BYTES = 128 * 1024;
const MAX_REDIRECTS = 3;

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

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local + cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version === 6) {
    if (ip === "::1" || ip === "::" || ip === "0:0:0:0:0:0:0:1" || ip === "0:0:0:0:0:0:0:0") {
      return true;
    }
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // fc00::/7 ULA
    if (/^fe[89ab]/i.test(ip)) return true; // fe80::/10 link-local
    if (ip.startsWith("::ffff:")) {
      const mapped = ip.slice(7);
      if (isIP(mapped) === 4) return isBlockedIpv4(mapped);
      return true;
    }
    return false;
  }
  return true;
}

async function isSafeRemoteUrl(url: URL): Promise<boolean> {
  if (!["http:", "https:"].includes(url.protocol)) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return false;
  }

  if (isIP(host) !== 0) {
    return !isBlockedIp(host);
  }

  try {
    const records = await lookup(host, { all: true });
    if (records.length === 0) return false;
    return records.every((rec) => !isBlockedIp(rec.address));
  } catch {
    return false;
  }
}

async function readLimitedBody(res: Response, limitBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < limitBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remain = limitBytes - total;
      const slice = value.byteLength > remain ? value.slice(0, remain) : value;
      chunks.push(slice);
      total += slice.byteLength;
      if (total >= limitBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(req: NextRequest) {
  try {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      return NextResponse.json({ error: "請先登入" }, { status: 401 });
    }
    if (!checkRateLimit(`preview:${user.uid}`, 30, 60_000)) {
      return NextResponse.json({ error: "請求過於頻繁，請稍候再試" }, { status: 429 });
    }

    const body = (await req.json()) as { url?: string };
    const rawUrl = body.url?.trim();
    if (!rawUrl || rawUrl.length > 2048) {
      return NextResponse.json({ error: "缺少網址或網址過長" }, { status: 400 });
    }

    let currentUrl: URL;
    try {
      currentUrl = new URL(rawUrl);
      if (!["http:", "https:"].includes(currentUrl.protocol)) {
        return NextResponse.json({ error: "僅支援 http/https 網址" }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: "網址格式不正確" }, { status: 400 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      let res: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const safe = await isSafeRemoteUrl(currentUrl);
        if (!safe) {
          return NextResponse.json({
            url: currentUrl.toString(),
            title: currentUrl.hostname,
            description: currentUrl.toString(),
          });
        }

        res = await fetch(currentUrl.toString(), {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; WallplusPreviewBot/1.0)",
            Accept: "text/html,application/xhtml+xml",
          },
          redirect: "manual",
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location");
          if (!location) break;
          try {
            currentUrl = new URL(location, currentUrl.toString());
          } catch {
            break;
          }
          if (hop === MAX_REDIRECTS) {
            return NextResponse.json({
              url: currentUrl.toString(),
              title: currentUrl.hostname,
              description: currentUrl.toString(),
            });
          }
          continue;
        }
        break;
      }

      if (!res) {
        return NextResponse.json({ error: "無法讀取該網頁預覽" }, { status: 200 });
      }

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("text/html")) {
        return NextResponse.json({
          url: currentUrl.toString(),
          title: currentUrl.pathname.split("/").pop() || currentUrl.hostname,
          description: currentUrl.hostname,
        });
      }

      const html = await readLimitedBody(res, MAX_HTML_BYTES);
      const title =
        extractMeta(html, "og:title") ||
        extractMeta(html, "twitter:title") ||
        extractTitle(html) ||
        currentUrl.hostname;
      const description =
        extractMeta(html, "og:description") ||
        extractMeta(html, "description") ||
        "";
      let image =
        extractMeta(html, "og:image") ||
        extractMeta(html, "twitter:image");

      if (image && !/^https?:\/\//i.test(image)) {
        try {
          image = new URL(image, currentUrl.origin).toString();
        } catch {
          image = undefined;
        }
      }

      return NextResponse.json({
        url: currentUrl.toString(),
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
