import type { AttachmentType, PostAttachment } from "@/types/wallplus";
import { getAuthHeaders } from "@/lib/client-auth-header";
import {
  extractGoogleDriveFileId,
  extractYouTubeId,
  isLikelyGifUrl,
  isLikelyImageUrl,
  normalizeUrl,
} from "@/lib/utils";

export const ACCEPTED_FORMATS_SUMMARY =
  "圖片／截圖（Ctrl+V 貼上或拖曳）、多圖相簿、影片（MP4/WebM/MOV）、音訊（MP3/WAV/M4A）、PDF／Office 文件、網頁連結、YouTube、Google Drive、Google 地圖／經緯度定位、Wallplus 牆面連結";

export interface DetectedLocation {
  lat: number;
  lng: number;
  placeName: string;
  url: string;
}

/**
 * Detect coordinates ("25.0330, 121.5654") or Google Maps / Apple Maps / OpenStreetMap URLs
 */
export function extractLocationFromInput(raw: string): DetectedLocation | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Raw lat, lng coordinates (e.g. "25.0330, 121.5654" or "25.033,121.565")
  const coordOnly = trimmed.match(
    /^(-?\d{1,2}(?:\.\d+)?)\s*[,，\s]\s*(-?\d{1,3}(?:\.\d+)?)$/
  );
  if (coordOnly) {
    const lat = Number(coordOnly[1]);
    const lng = Number(coordOnly[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return {
        lat,
        lng,
        placeName: `定位座標 (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        url: `https://www.google.com/maps?q=${lat},${lng}`,
      };
    }
  }

  // 2. Map URLs (Google Maps, Apple Maps, OpenStreetMap)
  const normalized = normalizeUrl(trimmed);
  if (!normalized) return null;

  try {
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase();
    const path = u.pathname;
    const isGoogleMaps =
      host.includes("maps.google.") ||
      host === "maps.app.goo.gl" ||
      host === "goo.gl" && path.startsWith("/maps") ||
      (host.includes("google.") && path.startsWith("/maps"));
    const isAppleMaps = host === "maps.apple.com";
    const isOsm = host.includes("openstreetmap.org");

    if (!isGoogleMaps && !isAppleMaps && !isOsm) return null;

    // Extract @lat,lng from Google Maps path
    const atMatch = normalized.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    // Extract !3dLAT!4dLNG from Google Maps data param
    const bangMatch = normalized.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    // Extract ?q=lat,lng or ?ll=lat,lng or ?query=lat,lng
    const qParam = u.searchParams.get("q") || u.searchParams.get("ll") || u.searchParams.get("query") || "";
    const qCoordMatch = qParam.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    // Extract #map=zoom/lat/lng from OpenStreetMap
    const osmMatch = u.hash.match(/map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/);

    const coords = bangMatch || atMatch || qCoordMatch || osmMatch;
    const lat = coords ? Number(coords[1]) : 0;
    const lng = coords ? Number(coords[2]) : 0;

    // Extract readable place name from /maps/place/<NAME>/
    let placeName = "地圖定位";
    const placeMatch = path.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch?.[1]) {
      try {
        placeName = decodeURIComponent(placeMatch[1]).replace(/\+/g, " ");
      } catch {
        placeName = placeMatch[1];
      }
    } else if (qParam && !qCoordMatch) {
      placeName = qParam;
    } else if (coords) {
      placeName = `地圖定位 (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    }

    return {
      lat,
      lng,
      placeName,
      url: normalized,
    };
  } catch {
    return null;
  }
}

/**
 * Detect Wallplus wall links (e.g. https://wallplus.vercel.app/wall/WPXXXX or /w/WPXXXX)
 */
export function extractWallplusLink(raw: string): { wallId: string; url: string } | null {
  const normalized = normalizeUrl(raw);
  if (!normalized) return null;
  try {
    const u = new URL(normalized);
    const currentHost =
      typeof window !== "undefined" ? window.location.hostname : "";
    const isWallplusHost =
      u.hostname.includes("wallplus") ||
      (currentHost && u.hostname === currentHost);
    if (!isWallplusHost) return null;
    const match = u.pathname.match(/^\/(?:wall|w)\/([a-zA-Z0-9_-]+)/);
    if (!match?.[1]) return null;
    return { wallId: match[1], url: normalized };
  } catch {
    return null;
  }
}

export function isLikelyVideoUrl(rawUrl: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogv)(\?.*)?$/i.test(rawUrl.trim());
}

export function isLikelyAudioUrl(rawUrl: string): boolean {
  return /\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(rawUrl.trim());
}

/**
 * Find the first explicit http(s) URL inside a block of text
 */
export function extractFirstUrlFromText(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (!match) return null;
  // Strip trailing Chinese/English punctuation
  return match[0].replace(/[.,;:!?。，；：！？)）\]】]+$/, "");
}

/**
 * Determine the best AttachmentType for a single uploaded File based on MIME type / extension
 */
export function detectAttachmentTypeForFile(file: File): AttachmentType {
  const mime = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();

  if (mime.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv)$/.test(name)) {
    return "video";
  }
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac)$/.test(name)) {
    return "audio";
  }
  if (mime === "image/gif" || name.endsWith(".gif")) {
    return "gif";
  }
  return "upload";
}

/**
 * Auto-detect a URL or coordinate string and build a rich PostAttachment.
 * Returns null if the input is plain text (not a URL or coordinates).
 */
export async function resolveSmartInputToAttachment(
  raw: string
): Promise<PostAttachment | null> {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Location (coordinates or Google/Apple/OSM maps link)
  const loc = extractLocationFromInput(trimmed);
  if (loc) {
    return {
      type: "location",
      url: loc.url,
      lat: loc.lat,
      lng: loc.lng,
      placeName: loc.placeName,
      title: loc.placeName,
    };
  }

  // Must be a valid URL from here on
  const normalized = normalizeUrl(trimmed);
  if (!normalized) return null;

  // 2. Wallplus wall link
  const wp = extractWallplusLink(normalized);
  if (wp) {
    return {
      type: "wallplus",
      url: wp.url,
      linkedWallId: wp.wallId,
      linkedWallTitle: `Wallplus 互動牆 (${wp.wallId})`,
      title: `Wallplus 互動牆 (${wp.wallId})`,
    };
  }

  // 3. YouTube
  const ytId = extractYouTubeId(normalized);
  if (ytId) {
    return {
      type: "youtube",
      url: normalized,
      youtubeId: ytId,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      title: "YouTube 影片",
    };
  }

  // 4. Google Drive / Docs / Slides / Sheets
  const driveId = extractGoogleDriveFileId(normalized);
  if (driveId) {
    return {
      type: "gdrive",
      url: normalized,
      gdriveFileId: driveId,
      title: "Google Drive 檔案",
    };
  }

  // 5. Direct Video URL
  if (isLikelyVideoUrl(normalized)) {
    return {
      type: "video",
      url: normalized,
      title: "影片連結",
    };
  }

  // 6. Direct Audio URL
  if (isLikelyAudioUrl(normalized)) {
    return {
      type: "audio",
      url: normalized,
      title: "音訊連結",
    };
  }

  // 7. GIF URL
  if (isLikelyGifUrl(normalized)) {
    return {
      type: "gif",
      url: normalized,
      title: "GIF 動圖",
    };
  }

  // 8. Direct Image URL
  if (isLikelyImageUrl(normalized)) {
    return {
      type: "image_search",
      url: normalized,
      title: "網路圖片",
    };
  }

  // 9. Standard Webpage Link (fetch OpenGraph preview metadata)
  try {
    const authHeaders = await getAuthHeaders();
    const res = await fetch("/api/link-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({ url: normalized }),
    });
    if (res.ok) {
      const meta = (await res.json()) as {
        title?: string;
        description?: string;
        thumbnailUrl?: string;
      };
      return {
        type: "link",
        url: normalized,
        title: meta.title || normalized,
        description: meta.description,
        thumbnailUrl: meta.thumbnailUrl,
      };
    }
  } catch {
    // fallback below
  }

  return {
    type: "link",
    url: normalized,
    title: normalized,
  };
}

export function getAttachmentTypeLabel(att: PostAttachment): string {
  switch (att.type) {
    case "youtube":
      return "YouTube 影片";
    case "gdrive":
      return "Google Drive";
    case "location":
      return "地圖定位";
    case "wallplus":
      return "Wallplus 牆面";
    case "album":
      return `多圖相簿 (${att.urls?.length || 0})`;
    case "video":
      return "影片";
    case "screen":
      return "螢幕錄製";
    case "audio":
      return "音訊";
    case "camera":
      return "相機拍照";
    case "draw":
      return "手繪塗鴉";
    case "gif":
      return "GIF 動圖";
    case "image_search":
      return "圖片";
    case "link":
    case "web_search":
      return "網頁連結";
    case "upload":
      if (att.mimeType?.startsWith("image/")) return "圖片／截圖";
      if (att.mimeType?.startsWith("video/")) return "影片檔案";
      if (att.mimeType?.startsWith("audio/")) return "音訊檔案";
      return "檔案附件";
    default:
      return att.type;
  }
}
