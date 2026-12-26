import { randomUUID } from "node:crypto";
import path from "node:path";

const ALLOWED_EXTENSIONS: Record<string, string[]> = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".webp": ["image/webp"],
  ".gif": ["image/gif"],
  ".mp4": ["video/mp4"],
  ".webm": ["video/webm", "audio/webm"],
  ".mov": ["video/quicktime"],
  ".mp3": ["audio/mpeg", "audio/mp3"],
  ".m4a": ["audio/mp4", "audio/x-m4a"],
  ".ogg": ["audio/ogg"],
  ".wav": ["audio/wav", "audio/x-wav", "audio/wave"],
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword", "application/octet-stream"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "application/octet-stream",
  ],
  ".xls": ["application/vnd.ms-excel", "application/octet-stream"],
  ".xlsx": [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
    "application/octet-stream",
  ],
  ".ppt": ["application/vnd.ms-powerpoint", "application/octet-stream"],
  ".pptx": [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/octet-stream",
  ],
  ".txt": ["text/plain", "application/octet-stream"],
  ".csv": ["text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"],
  ".md": ["text/markdown", "text/plain", "application/octet-stream"],
  ".zip": ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
};

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".xhtml",
  ".xml",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".php",
  ".exe",
  ".msi",
  ".bat",
  ".cmd",
  ".ps1",
  ".sh",
  ".dll",
]);

const DEFAULT_MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".md": "text/markdown",
  ".zip": "application/zip",
};

export function sanitizeIdSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "general";
}

export function isValidWallId(wallId: string): boolean {
  return /^[a-zA-Z0-9_-]{2,80}$/.test(wallId);
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

export function buildSafeObjectFileName(ext: string): string {
  const safeExt = ext.toLowerCase();
  return `${Date.now()}_${randomUUID().slice(0, 8)}${safeExt}`;
}

function startsWithBytes(data: Uint8Array, prefix: number[]): boolean {
  if (data.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (data[i] !== prefix[i]) return false;
  }
  return true;
}

export function validateUploadFile(
  fileName: string,
  contentType: string,
  magicBytes?: Uint8Array
): { ok: true; ext: string; normalizedMime: string } | { ok: false; error: string } {
  const baseName = path.basename(fileName || "").trim();
  const ext = path.extname(baseName).toLowerCase();

  if (!ext || BLOCKED_EXTENSIONS.has(ext) || !(ext in ALLOWED_EXTENSIONS)) {
    return {
      ok: false,
      error: "不支援此檔案格式（禁止上傳 HTML、SVG、腳本或執行檔）",
    };
  }

  const normalizedInputMime = (contentType || "").split(";")[0].trim().toLowerCase();
  if (
    normalizedInputMime === "image/svg+xml" ||
    normalizedInputMime === "text/html" ||
    normalizedInputMime === "application/xhtml+xml" ||
    normalizedInputMime === "application/javascript" ||
    normalizedInputMime === "text/javascript"
  ) {
    return {
      ok: false,
      error: "不允許上傳 HTML、SVG 或腳本檔案",
    };
  }

  const allowedMimes = ALLOWED_EXTENSIONS[ext];
  if (
    normalizedInputMime &&
    normalizedInputMime !== "application/octet-stream" &&
    !allowedMimes.includes(normalizedInputMime)
  ) {
    return {
      ok: false,
      error: `檔案副檔名 (${ext}) 與 MIME 類型 (${normalizedInputMime}) 不符`,
    };
  }

  const normalizedMime =
    normalizedInputMime && allowedMimes.includes(normalizedInputMime)
      ? normalizedInputMime
      : DEFAULT_MIME_BY_EXT[ext];

  if (magicBytes && magicBytes.length > 0) {
    const headText = Buffer.from(magicBytes.slice(0, 256))
      .toString("utf8")
      .toLowerCase();
    if (
      ext !== ".txt" &&
      ext !== ".md" &&
      ext !== ".csv" &&
      (headText.includes("<html") ||
        headText.includes("<!doctype html") ||
        headText.includes("<svg") ||
        headText.includes("<script"))
    ) {
      return { ok: false, error: "偵測到不安全的 HTML/SVG 檔案內容" };
    }

    if (ext === ".png" && !startsWithBytes(magicBytes, [0x89, 0x50, 0x4e, 0x47])) {
      return { ok: false, error: "PNG 檔案標頭驗證失敗" };
    }
    if ((ext === ".jpg" || ext === ".jpeg") && !startsWithBytes(magicBytes, [0xff, 0xd8, 0xff])) {
      return { ok: false, error: "JPEG 檔案標頭驗證失敗" };
    }
    if (ext === ".gif" && !startsWithBytes(magicBytes, [0x47, 0x49, 0x46, 0x38])) {
      return { ok: false, error: "GIF 檔案標頭驗證失敗" };
    }
    if (ext === ".webp") {
      const riff = startsWithBytes(magicBytes, [0x52, 0x49, 0x46, 0x46]);
      const webp =
        magicBytes.length >= 12 &&
        magicBytes[8] === 0x57 &&
        magicBytes[9] === 0x45 &&
        magicBytes[10] === 0x42 &&
        magicBytes[11] === 0x50;
      if (!riff || !webp) {
        return { ok: false, error: "WEBP 檔案標頭驗證失敗" };
      }
    }
    if (ext === ".pdf" && !startsWithBytes(magicBytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      return { ok: false, error: "PDF 檔案標頭驗證失敗" };
    }
    if (
      (ext === ".zip" || ext === ".docx" || ext === ".xlsx" || ext === ".pptx") &&
      !startsWithBytes(magicBytes, [0x50, 0x4b, 0x03, 0x04]) &&
      !startsWithBytes(magicBytes, [0x50, 0x4b, 0x05, 0x06]) &&
      !startsWithBytes(magicBytes, [0x50, 0x4b, 0x07, 0x08])
    ) {
      return { ok: false, error: "Office/ZIP 檔案標頭驗證失敗" };
    }
  }

  return { ok: true, ext, normalizedMime };
}
