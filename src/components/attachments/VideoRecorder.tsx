"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Circle, RotateCcw, Square } from "lucide-react";
import { MAX_RECORDING_SECONDS } from "@/types/wallplus";
import { formatDuration } from "@/lib/utils";

interface VideoRecorderProps {
  onRecorded: (blob: Blob, fileName: string, durationSec: number) => void;
  onCancel: () => void;
}

export function VideoRecorder({ onRecorded, onCancel }: VideoRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [error, setError] = useState<string>("");

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    let active = true;
    async function init() {
      setError("");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true,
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
        setError("無法啟用攝影機與麥克風，請確認瀏覽器權限設定。");
      }
    }
    if (!recordedBlob) init();
    return () => {
      active = false;
      stopTracks();
    };
  }, [recordedBlob]);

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
      stopTracks();
    };
  }, []);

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

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    setElapsed(0);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm")
      ? "video/webm"
      : "";
    const recorder = new MediaRecorder(streamRef.current, {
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
      setPreviewUrl(URL.createObjectURL(blob));
      stopTracks();
    };
    recorderRef.current = recorder;
    recorder.start(500);
    setRecording(true);
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setRecordedBlob(null);
    setElapsed(0);
  };

  const remaining = Math.max(0, MAX_RECORDING_SECONDS - elapsed);

  return (
    <div className="space-y-3">
      <div className="relative flex min-h-[220px] max-h-[50dvh] items-center justify-center overflow-hidden rounded-2xl bg-slate-950">
        {error ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-rose-300">
            {error}
          </div>
        ) : previewUrl ? (
          <video src={previewUrl} controls className="max-h-[50dvh] w-full object-contain" />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-h-[50dvh] w-full object-contain"
          />
        )}

        {recording && (
          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-rose-600/90 px-3 py-1 text-xs font-bold text-white shadow">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            REC {formatDuration(elapsed)} / 03:00（剩餘 {formatDuration(remaining)}）
          </div>
        )}
      </div>

      {/* 3-minute progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full bg-rose-500 transition-all"
          style={{ width: `${Math.min(100, (elapsed / MAX_RECORDING_SECONDS) * 100)}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-500">
        為確保百人課堂流暢載入，單次錄影上限為 <strong>3 分鐘</strong>，時間到將自動結束並保存。
      </p>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopRecording();
            stopTracks();
            onCancel();
          }}
          className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          返回工具選單
        </button>

        {!recordedBlob ? (
          recording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              停止錄影
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              disabled={Boolean(error)}
              className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              <Circle className="h-3.5 w-3.5 fill-current" />
              開始錄影（最長 3 分鐘）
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
              重新錄製
            </button>
            <button
              type="button"
              onClick={() =>
                onRecorded(recordedBlob, `video_${Date.now()}.webm`, elapsed)
              }
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Check className="h-4 w-4" />
              附上這段影片
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
