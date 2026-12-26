"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Monitor,
  RotateCcw,
  Smartphone,
  Square,
  Upload,
} from "lucide-react";
import { MAX_RECORDING_SECONDS, MAX_UPLOAD_BYTES } from "@/types/wallplus";
import { formatDuration, formatFileSize } from "@/lib/utils";

interface ScreenRecorderProps {
  onRecorded: (blob: Blob, fileName: string, durationSec: number) => void;
  onCancel: () => void;
}

export function ScreenRecorder({ onRecorded, onCancel }: ScreenRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [supportsDisplayMedia, setSupportsDisplayMedia] = useState(true);
  const [includeMic, setIncludeMic] = useState(true);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedName, setRecordedName] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const supported =
      typeof navigator !== "undefined" &&
      Boolean(
        navigator.mediaDevices &&
          typeof navigator.mediaDevices.getDisplayMedia === "function"
      );
    setSupportsDisplayMedia(supported);
  }, []);

  const stopAllStreams = () => {
    streamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streamsRef.current = [];
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (recording && elapsed >= MAX_RECORDING_SECONDS) {
      stopRecording();
    }
  }, [recording, elapsed]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.ondataavailable = null;
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopAllStreams();
    };
  }, []);

  const startRecording = async () => {
    setError("");
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 24 },
        audio: true,
      });
      streamsRef.current = [displayStream];

      const tracks: MediaStreamTrack[] = [...displayStream.getTracks()];

      if (includeMic) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamsRef.current.push(micStream);
          tracks.push(...micStream.getAudioTracks());
        } catch {
          // continue without mic if user denied mic
        }
      }

      const combined = new MediaStream(tracks);
      if (videoRef.current) {
        videoRef.current.srcObject = displayStream;
      }

      chunksRef.current = [];
      setElapsed(0);

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";

      const recorder = new MediaRecorder(combined, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 1_500_000,
      });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "video/webm",
        });
        setRecordedBlob(blob);
        setRecordedName(`screen_${Date.now()}.webm`);
        setPreviewUrl(URL.createObjectURL(blob));
        stopAllStreams();
      };

      displayStream.getVideoTracks()[0]?.addEventListener("ended", () => {
        stopRecording();
      });

      recorderRef.current = recorder;
      recorder.start(500);
      setRecording(true);
    } catch {
      setError("已取消螢幕分享。若使用手機或平板，請改用下方按鈕上傳手機內建螢幕錄影檔。");
    }
  };

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(
        `影片檔案太大（${formatFileSize(file.size)}），上限為 ${formatFileSize(
          MAX_UPLOAD_BYTES
        )}，建議錄製 3 分鐘以內。`
      );
      return;
    }
    setError("");
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setRecordedBlob(file);
    setRecordedName(file.name || `screen_${Date.now()}.mp4`);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setRecordedBlob(null);
    setRecordedName("");
    setElapsed(0);
  };

  const remaining = Math.max(0, MAX_RECORDING_SECONDS - elapsed);

  return (
    <div className="space-y-3">
      <input
        ref={uploadInputRef}
        type="file"
        accept="video/*"
        onChange={handleVideoFileUpload}
        className="hidden"
      />

      <div className="relative flex min-h-[220px] max-h-[50dvh] items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
        {previewUrl ? (
          <video
            src={previewUrl}
            controls
            playsInline
            className="max-h-[50dvh] w-full object-contain"
          />
        ) : recording ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-h-[50dvh] w-full object-contain"
          />
        ) : !supportsDisplayMedia ? (
          <div className="flex flex-col items-center justify-center p-6 text-center text-slate-200">
            <Smartphone className="h-10 w-10 text-sky-400" />
            <p className="mt-3 text-sm font-bold text-white">
              手機／平板瀏覽器不支援網頁直接錄製螢幕
            </p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-300">
              iOS Safari 與 Android Chrome 因系統安全限制，僅電腦版瀏覽器支援網頁螢幕錄影。請先用手機內建「控制中心 → 螢幕錄影」錄好（3 分鐘內），再點下方按鈕直接上傳！
            </p>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="mt-4 flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-sky-400"
            >
              <Upload className="h-4 w-4" />
              從手機相簿上傳螢幕錄影檔
            </button>
            {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-center text-slate-300">
            <Monitor className="h-10 w-10 text-sky-400" />
            <p className="mt-3 text-sm font-medium">
              錄製你的電腦螢幕畫面、視窗或瀏覽器分頁
            </p>
            <p className="mt-1 text-xs text-slate-400">
              單次上限 3 分鐘，完成後自動上傳至貼文卡片
            </p>
            {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
          </div>
        )}

        {recording && (
          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1 text-xs font-bold text-white shadow">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            螢幕錄製中 {formatDuration(elapsed)} / 03:00（剩餘 {formatDuration(remaining)}）
          </div>
        )}
      </div>

      {supportsDisplayMedia && !recording && !recordedBlob && (
        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={includeMic}
            onChange={(e) => setIncludeMic(e.target.checked)}
            className="h-3.5 w-3.5 accent-indigo-600"
          />
          同時錄製麥克風旁白聲音
        </label>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopRecording();
            stopAllStreams();
            onCancel();
          }}
          className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          返回選單
        </button>

        {!recordedBlob ? (
          recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              停止螢幕錄製
            </button>
          ) : supportsDisplayMedia ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                上傳錄影檔
              </button>
              <button
                type="button"
                onClick={startRecording}
                className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
              >
                <Monitor className="h-4 w-4" />
                選擇畫面並開始錄製
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              <Upload className="h-4 w-4" />
              選擇螢幕錄影檔
            </button>
          )
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重選／重錄
            </button>
            <button
              type="button"
              onClick={() =>
                onRecorded(
                  recordedBlob,
                  recordedName || `screen_${Date.now()}.webm`,
                  elapsed
                )
              }
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Check className="h-4 w-4" />
              附上螢幕錄影
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
