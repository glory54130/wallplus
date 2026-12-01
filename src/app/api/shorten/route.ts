import { NextRequest, NextResponse } from "next/server";

interface ShortenRequest {
  url?: string;
  customAlias?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ShortenRequest;
    const rawUrl = (body.url || "").trim();
    const customAlias = (body.customAlias || "").trim();

    if (!rawUrl || !/^https?:\/\/.+/i.test(rawUrl)) {
      return NextResponse.json(
        { error: "請提供有效的 http:// 或 https:// 網址" },
        { status: 400 }
      );
    }

    if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(rawUrl)) {
      return NextResponse.json(
        { error: "本機或區網網址無法使用外部縮網址服務，請於正式站使用" },
        { status: 400 }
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
      // If user explicitly requested a custom alias and it's already taken, surface that clearly!
      if (customAlias && data.errormessage) {
        return NextResponse.json(
          { error: `自訂短代碼「${customAlias}」無法使用（可能已被占用），請換一個試試` },
          { status: 409 }
        );
      }
    } catch {
      // fall through to backup provider
    }

    // Provider 2: TinyURL fallback (free, zero API key)
    if (!customAlias) {
      try {
        const res2 = await fetch(
          `https://tinyurl.com/api-create.php?url=${encodeURIComponent(rawUrl)}`,
          {
            headers: { "User-Agent": "Wallplus/1.0" },
            cache: "no-store",
          }
        );
        const text2 = (await res2.text()).trim();
        if (res2.ok && /^https?:\/\/tinyurl\.com\//i.test(text2)) {
          return NextResponse.json({
            shortUrl: text2,
            provider: "tinyurl.com",
          });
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
    return NextResponse.json(
      {
        error:
          err instanceof Error ? `縮網址失敗：${err.message}` : "縮網址失敗",
      },
      { status: 500 }
    );
  }
}
