import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { checkRateLimit, getClientIp } from "@/lib/server-auth";

export const runtime = "nodejs";

function isAllowedQrTarget(rawUrl: string, reqHost: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (!["http:", "https:"].includes(parsed.protocol)) return false;

  const targetHost = parsed.host.toLowerCase();
  const targetHostname = parsed.hostname.toLowerCase();
  const currentHost = reqHost.toLowerCase();

  if (currentHost && targetHost === currentHost) return true;
  if (targetHostname === "is.gd" || targetHostname === "tinyurl.com") return true;
  if (
    process.env.NODE_ENV !== "production" &&
    (targetHostname === "localhost" || targetHostname === "127.0.0.1")
  ) {
    return true;
  }
  return false;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`qr:${ip}`, 60, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const url = req.nextUrl.searchParams.get("url")?.trim();
  if (!url || !/^https?:\/\//i.test(url) || url.length > 512) {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  const reqHost = req.headers.get("host") || req.nextUrl.host || "";
  if (!isAllowedQrTarget(url, reqHost)) {
    return NextResponse.json({ error: "URL domain not allowed" }, { status: 403 });
  }

  try {
    const pngBuffer = await QRCode.toBuffer(url, {
      type: "png",
      width: 320,
      margin: 1,
      errorCorrectionLevel: "H",
      color: { dark: "#0f172a", light: "#ffffff" },
    });

    return new NextResponse(new Uint8Array(pngBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "QR generation failed" }, { status: 500 });
  }
}
