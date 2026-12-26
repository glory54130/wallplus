import { createVerify } from "node:crypto";
import type { NextRequest } from "next/server";
import { isFirebaseConfigured } from "@/lib/firebase";

export interface VerifiedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  isInstructor: boolean;
  idToken: string;
  isLocalDemo: boolean;
}

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const mod = padded.length % 4;
  const suffix = mod === 2 ? "==" : mod === 3 ? "=" : mod === 1 ? "===" : "";
  return Buffer.from(padded + suffix, "base64");
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 3600;
  if (!Number.isFinite(parsed) || parsed <= 0) return 3600;
  return Math.min(parsed, 86400);
}

async function fetchGooglePublicCerts(
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`無法取得 Google 公開憑證 (HTTP ${res.status})`);
    }
    const data = (await res.json()) as Record<string, string>;
    const maxAgeSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
    cachedCerts = data;
    cachedCertsExpiresAt = now + maxAgeSec * 1000;
    return data;
  } finally {
    clearTimeout(timer);
  }
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

export async function verifyFirebaseIdToken(
  req: NextRequest
): Promise<VerifiedUser | null> {
  if (!isFirebaseConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      return {
        uid: "local-demo",
        email: process.env.NEXT_PUBLIC_ADMIN_EMAIL?.trim() || "demo@local",
        emailVerified: true,
        isInstructor: true,
        idToken: "",
        isLocalDemo: true,
      };
    }
    return null;
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const idToken = match[1].trim();
  if (!idToken) return null;

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return null;

  const parts = idToken.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(
      base64UrlDecode(parts[0]).toString("utf8")
    ) as JwtHeader;
    if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
      return null;
    }

    let certs = await fetchGooglePublicCerts(false);
    let cert = certs[header.kid];
    if (!cert) {
      certs = await fetchGooglePublicCerts(true);
      cert = certs[header.kid];
    }
    if (!cert) return null;

    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signature = base64UrlDecode(parts[2]);
    if (!verifier.verify(cert, signature)) {
      return null;
    }

    const payload = JSON.parse(
      base64UrlDecode(parts[1]).toString("utf8")
    ) as FirebaseJwtPayload;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
      return null;
    }
    if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
      return null;
    }
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
      return null;
    }
    if (
      typeof payload.auth_time === "number" &&
      payload.auth_time > nowSec + 300
    ) {
      return null;
    }

    const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL?.trim().toLowerCase();
    const email = typeof payload.email === "string" ? payload.email : undefined;
    const emailVerified = payload.email_verified === true;
    const isInstructor = Boolean(
      adminEmail &&
        email &&
        email.toLowerCase() === adminEmail &&
        emailVerified
    );

    return {
      uid: payload.sub,
      email,
      emailVerified,
      isInstructor,
      idToken,
      isLocalDemo: false,
    };
  } catch {
    return null;
  }
}

export async function verifyWallAccess(
  wallId: string,
  user: VerifiedUser
): Promise<{ ok: boolean; status?: string }> {
  if (user.isLocalDemo) {
    return { ok: true, status: "active" };
  }
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId || !wallId || !/^[a-zA-Z0-9_-]{2,80}$/.test(wallId)) {
    return { ok: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/walls/${encodeURIComponent(wallId)}`,
      {
        headers: {
          Authorization: `Bearer ${user.idToken}`,
        },
        signal: controller.signal,
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return { ok: false };
    }
    const data = (await res.json()) as {
      fields?: { status?: { stringValue?: string } };
    };
    const status = data.fields?.status?.stringValue;
    if (user.isInstructor) {
      return { ok: true, status };
    }
    return { ok: status === "active", status };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 2000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) {
        rateLimitStore.delete(k);
      }
    }
  }

  const existing = rateLimitStore.get(key);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}
