"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
} from "lucide-react";

interface CameraCaptureProps {
  busy?: boolean;
  onCaptured: (blob: Blob, fileName: string, publishImmediately?: boolean) => void;
  onCancel: () => void;
}

/** Compress image to crisp max-1600px JPEG so mobile uploads are fast & reliable */
async function compressImageBlob(source: Blob): Promise<Blob> {
  const imgUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return source;
    ctx.drawImage(img, 0, 0, w, h);

    const out = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85)
    );
    return out || source;
  } catch {
    return source;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function CameraCapture({
  busy = false,
  onCaptured,
  onCancel,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    let active = true;
    async function startCamera() {
      setError("");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setError("無法存取網頁相機，請點下方「呼叫手機原生相機」拍照，或確認瀏覽器相機權限。");
      }
    }
    if (!capturedBlob) {
      startCamera();
    }
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facingMode, capturedBlob]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setCapturedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        streamRef.current?.getTracks().forEach((t) => t.stop());
      },
      "image/jpeg",
      0.86
    );
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const compressed = await compressImageBlob(file);
    setCapturedBlob(compressed);
    setPreviewUrl(URL.createObjectURL(compressed));
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setCapturedBlob(null);
  };

  return (
    <div className="space-y-3">
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeCameraFile}
        className="hidden"
      />

      {/* True WYSIWYG container: portrait phone shows portrait, landscape shows landscape (zero forced 16:9 crop!) */}
      <div className="relative flex min-h-[240px] max-h-[54dvh] items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
        {error && !previewUrl ? (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-rose-300">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
            >
              <Smartphone className="h-4 w-4" />
              呼叫手機原生相機拍照
            </button>
          </div>
        ) : previewUrl ? (
          <img
            src={previewUrl}
            alt="拍攝預覽"
            className="max-h-[54dvh] w-full object-contain"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-h-[54dvh] w-full object-contain"
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          返回選單
        </button>

        {!capturedBlob ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="使用手機系統內建相機拍照（支援自動對焦與閃光燈）"
            >
              <Smartphone className="h-3.5 w-3.5" />
              原生相機
            </button>
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === "user" ? "environment" : "user"))
              }
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              翻轉鏡頭
            </button>
            <button
              type="button"
              onClick={handleCapture}
              disabled={Boolean(error)}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              拍照
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleRetake}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重拍
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onCaptured(capturedBlob, `photo_${Date.now()}.jpg`, false)
              }
              className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              附上並加文字
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onCaptured(capturedBlob, `photo_${Date.now()}.jpg`, true)
              }
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  上傳發佈中...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  直接貼到牆上
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
