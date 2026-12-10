import React, { useRef, useState } from "react";
import { Upload, CheckCircle2, Loader2, Circle, X, AlertCircle } from "lucide-react";
import type { InputMode } from "../types/forensics";

export const PIPELINE_STEPS = [
  "Stage 1: Media & Input Ingestion",
  "Stage 2: Synthetic & Deepfake Forensics",
  "Stage 3: OCR / ASR & Claim Extraction",
  "Stage 4: Grounded Web & Fact-Check Retrieval",
  "Stage 5 & 6: Semantic NLI Scoring & Verdict Calibration",
];

interface ForensicInputPanelProps {
  inputType: InputMode;
  onChangeInputType: (mode: InputMode) => void;
  textContent: string;
  onChangeTextContent: (value: string) => void;
  videoUrl: string;
  onChangeVideoUrl: (value: string) => void;
  imageFile: File | null;
  imagePreview: string;
  onSelectImageFile: (file: File | null) => void;
  loading: boolean;
  activeStep: number;
  error: string;
  onClearError: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onReset: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ForensicInputPanel({
  inputType,
  onChangeInputType,
  textContent,
  onChangeTextContent,
  videoUrl,
  onChangeVideoUrl,
  imageFile,
  imagePreview,
  onSelectImageFile,
  loading,
  activeStep,
  error,
  onClearError,
  onSubmit,
  onReset,
}: ForensicInputPanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (file: File | null) => {
    setPreviewFailed(false);
    onSelectImageFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer?.files?.[0] || null;
    if (dropped) {
      handleFileChange(dropped);
    }
  };

  const hasContent =
    (inputType === "text" && textContent.trim().length > 0) ||
    (inputType === "image" && imageFile !== null) ||
    (inputType === "video_url" && videoUrl.trim().length > 0);

  return (
    <form
      onSubmit={onSubmit}
      className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-5"
    >
      {/* Panel Header + Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#090D16] rounded-lg border border-slate-800/90">
          {(
            [
              { id: "text", label: "Text / Article" },
              { id: "image", label: "Image Upload" },
              { id: "video_url", label: "Video URL" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onChangeInputType(tab.id);
                onClearError();
              }}
              className={`px-4 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputType === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-400 tabular-nums">
          {inputType === "text" && (
            <span>
              {textContent.trim().length} / 25,000 characters · min. 10 required
            </span>
          )}
          {inputType === "image" && <span>JPEG, PNG, WebP · max 50 MB</span>}
          {inputType === "video_url" && <span>Direct video or public link</span>}
        </div>
      </div>

      {/* Mode 1: Text / Article */}
      {inputType === "text" && (
        <div className="space-y-2">
          <label htmlFor="forensic-text-input" className="sr-only">
            Claim or article text to verify
          </label>
          <textarea
            id="forensic-text-input"
            rows={5}
            value={textContent}
            onChange={(e) => {
              onChangeTextContent(e.target.value);
              if (error) onClearError();
            }}
            placeholder="Paste a news claim, social media post, or article excerpt to verify..."
            className="w-full bg-[#090D16] border border-slate-700/80 rounded-lg p-4 text-sm text-slate-100 placeholder-slate-500 leading-relaxed focus:outline-none focus:border-indigo-500 transition-colors"
          />
        </div>
      )}

      {/* Mode 2: Image Upload */}
      {inputType === "image" && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
            isDragging
              ? "border-indigo-500 bg-indigo-950/20"
              : "border-slate-700/80 bg-[#090D16] hover:border-slate-600"
          }`}
        >
          {!imageFile ? (
            <div className="space-y-3 py-2">
              <div className="mx-auto w-10 h-10 rounded-lg bg-slate-800/80 flex items-center justify-center text-slate-300">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="forensic-image-input"
                  className="inline-block px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  Choose Image File
                </label>
                <input
                  id="forensic-image-input"
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                  className="sr-only"
                />
                <p className="text-xs text-slate-400">
                  Or drag and drop a JPEG, PNG, or WebP file (up to 50 MB)
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              {imagePreview && !previewFailed ? (
                <img
                  src={imagePreview}
                  alt={`Forensic target preview for ${imageFile.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="max-h-64 rounded-lg border border-slate-800 object-contain"
                />
              ) : (
                <div className="w-full max-w-sm h-40 rounded-lg border border-slate-800 bg-slate-900/70 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Upload className="w-5 h-5" />
                  <span className="text-xs">{imageFile.name}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400 tabular-nums">
                <span className="text-slate-200 font-medium truncate max-w-xs">
                  {imageFile.name}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatBytes(imageFile.size)}</span>
                <span aria-hidden="true">·</span>
                <span>{imageFile.type || "image/jpeg"}</span>
                <button
                  type="button"
                  onClick={() => {
                    handleFileChange(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="inline-flex items-center gap-1 ml-2 text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Video URL */}
      {inputType === "video_url" && (
        <div className="space-y-2">
          <label htmlFor="forensic-video-url" className="sr-only">
            Video URL to verify
          </label>
          <input
            id="forensic-video-url"
            type="url"
            value={videoUrl}
            onChange={(e) => {
              onChangeVideoUrl(e.target.value);
              if (error) onClearError();
            }}
            placeholder="https://www.youtube.com/watch?v=... or direct MP4 URL"
            className="w-full bg-[#090D16] border border-slate-700/80 rounded-lg p-3.5 text-sm text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-indigo-500 transition-colors"
          />
          <p className="text-xs text-slate-400">
            Investigates video claims, spoken transcripts, and related fact-checks via live web grounding.
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg font-medium text-sm text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          {loading ? "Verifying..." : "Verify Authenticity"}
        </button>

        {hasContent && !loading && (
          <button
            type="button"
            onClick={onReset}
            className="px-4 py-2.5 bg-transparent hover:bg-slate-800/60 border border-slate-700/80 rounded-lg font-medium text-sm text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* Live Pipeline Stepper */}
      {loading && (
        <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
          <p className="text-xs font-semibold text-indigo-300">
            Running 6-Stage Forensic Pipeline
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PIPELINE_STEPS.map((step, idx) => {
              const isDone = idx < activeStep;
              const isCurrent = idx === activeStep;
              return (
                <div key={step} className="flex items-center gap-2 text-xs">
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  )}
                  <span className={idx <= activeStep ? "text-slate-200" : "text-slate-500"}>
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-200 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );
}
