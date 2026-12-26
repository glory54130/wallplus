"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Mic, RotateCcw, Square } from "lucide-react";
import { MAX_RECORDING_SECONDS } from "@/types/wallplus";
import { formatDuration } from "@/lib/utils";

interface AudioRecorderProps {
  onRecorded: (blob: Blob, fileName: string, durationSec: number) => void;
  onCancel: () => void;
}

export function AudioRecorder({ onRecorded, onCancel }: AudioRecorderProps) {
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");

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
    const t = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(t);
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
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startRecording = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      setElapsed(0);

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      recorderRef.current = recorder;
      recorder.start(300);
      setRecording(true);
    } catch {
      setError("無法存取麥克風，請允許瀏覽器使用麥克風權限。");
    }
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setRecordedBlob(null);
    setElapsed(0);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center justify-center rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-indigo-50 p-6">
        {error ? (
          <p className="text-sm text-rose-600">{error}</p>
        ) : previewUrl ? (
          <div className="w-full space-y-2 text-center">
            <p className="text-xs font-semibold text-slate-600">
              錄音完成（長度 {formatDuration(elapsed)}）
            </p>
            <audio src={previewUrl} controls className="w-full" />
          </div>
        ) : (
          <>
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-full transition ${
                recording
                  ? "bg-rose-500 text-white shadow-lg shadow-rose-500/40 animate-pulse"
                  : "bg-sky-500 text-white shadow-md"
              }`}
            >
              <Mic className="h-7 w-7" />
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-800">
              {formatDuration(elapsed)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {recording
                ? "錄音中...（最長 3 分鐘）"
                : "點擊下方按鈕開始錄製語音心得"}
            </p>
          </>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopRecording();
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
              停止錄音
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              <Mic className="h-4 w-4" />
              開始錄音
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
              重錄
            </button>
            <button
              type="button"
              onClick={() =>
                onRecorded(recordedBlob, `audio_${Date.now()}.webm`, elapsed)
              }
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
            >
              <Check className="h-4 w-4" />
              附上這段錄音
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
