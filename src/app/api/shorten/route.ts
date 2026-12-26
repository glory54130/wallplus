import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, verifyFirebaseIdToken } from "@/lib/server-auth";

export const runtime = "nodejs";

interface ShortenRequest {
  url?: string;
  customAlias?: string;
}

export async function POST(req: NextRequest) {
  try {
    const user = await verifyFirebaseIdToken(req);
    if (!user) {
      return NextResponse.json({ error: "請先登入講師帳號" }, { status: 401 });
    }
    if (!user.isInstructor) {
      return NextResponse.json({ error: "僅授權講師可使用縮網址服務" }, { status: 403 });
    }
    if (!checkRateLimit(`shorten:${user.uid}`, 15, 60_000)) {
      return NextResponse.json({ error: "操作過於頻繁，請稍候再試" }, { status: 429 });
    }

    const body = (await req.json()) as ShortenRequest;
    const rawUrl = (body.url || "").trim();
    const customAlias = (body.customAlias || "").trim();

    if (!rawUrl || !/^https?:\/\/.+/i.test(rawUrl) || rawUrl.length > 512) {
      return NextResponse.json(
        { error: "請提供有效的 http:// 或 https:// 網址" },
        { status: 400 }
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json({ error: "網址格式不正確" }, { status: 400 });
    }

    if (/^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(parsed.hostname)) {
      return NextResponse.json(
        { error: "本機或區網網址無法使用外部縮網址服務，請於正式站使用" },
        { status: 400 }
      );
    }

    const reqHost = (req.headers.get("host") || req.nextUrl.host || "").toLowerCase();
    if (reqHost && parsed.host.toLowerCase() !== reqHost) {
      return NextResponse.json(
        { error: "縮網址服務僅支援縮短本網站的課程牆連結" },
        { status: 403 }
      );
    }

    if (customAlias && !/^[a-zA-Z0-9_]{5,30}$/.test(customAlias)) {
      return NextResponse.json(
        { error: "自訂短代碼需為 5～30 碼英文字母、數字或底線（例如 ai1201）" },
        { status: 400 }
      );
    }

    // Provider 1: is.gd (free, zero API key, very short ~20 chars, supports custom alias!)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const params = new URLSearchParams({
          format: "json",
          url: rawUrl,
        });
        if (customAlias) {
          params.set("shorturl", customAlias);
        }
        const res = await fetch(`https://is.gd/create.php?${params.toString()}`, {
          headers: { "User-Agent": "Wallplus/1.0" },
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          shorturl?: string;
          errormessage?: string;
          errorcode?: number;
        };
        if (res.ok && data.shorturl) {
          return NextResponse.json({
            shortUrl: data.shorturl,
            provider: "is.gd",
          });
        }
        if (customAlias && data.errormessage) {
          return NextResponse.json(
            { error: `自訂短代碼「${customAlias}」無法使用（可能已被占用），請換一個試試` },
            { status: 409 }
          );
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // fall through to backup provider
    }

    // Provider 2: TinyURL fallback (free, zero API key)
    if (!customAlias) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res2 = await fetch(
            `https://tinyurl.com/api-create.php?url=${encodeURIComponent(rawUrl)}`,
            {
              headers: { "User-Agent": "Wallplus/1.0" },
              cache: "no-store",
              signal: controller.signal,
            }
          );
          const text2 = (await res2.text()).trim();
          if (res2.ok && /^https?:\/\/tinyurl\.com\//i.test(text2)) {
            return NextResponse.json({
              shortUrl: text2,
              provider: "tinyurl.com",
            });
          }
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // ignore
      }
    }

    return NextResponse.json(
      { error: "目前縮網址服務暫時忙碌，請稍後再試" },
      { status: 502 }
    );
  } catch (err) {
    console.error("Shorten URL error:", err);
    return NextResponse.json(
      { error: "縮網址失敗，請稍後再試" },
      { status: 500 }
    );
  }
}
