import React, { useEffect, useState } from "react";
import { TopBar, type ActiveView } from "./components/TopBar";
import { HistorySidebar, SAMPLE_CLAIMS } from "./components/HistorySidebar";
import { ForensicInputPanel, PIPELINE_STEPS } from "./components/ForensicInputPanel";
import { ForensicResultsDashboard } from "./components/ForensicResultsDashboard";
import { MethodologyView } from "./components/MethodologyView";
import type { ForensicAnalysisResult, InputMode, SavedCase } from "./types/forensics";

const STORAGE_KEY = "veritas_ai_saved_cases_v1";
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 50 * 1024 * 1024;

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.split(",")[1] || "";
      resolve({ base64, mimeType: file.type || "image/jpeg" });
    };
    reader.onerror = () => reject(new Error("Failed to read selected image file."));
    reader.readAsDataURL(file);
  });
}

function loadSavedCases(): SavedCase[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedCase[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("workbench");
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  const [inputType, setInputType] = useState<InputMode>("text");
  const [textContent, setTextContent] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ForensicAnalysisResult | null>(null);

  const [savedCases, setSavedCases] = useState<SavedCase[]>(loadSavedCases);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCases.slice(0, 25)));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedCases]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview("");
      return;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setImagePreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  useEffect(() => {
    if (!loading) {
      setActiveStep(0);
      return;
    }
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev < PIPELINE_STEPS.length - 1 ? prev + 1 : prev));
    }, 1500);
    return () => clearInterval(timer);
  }, [loading]);

  const handleSelectImageFile = (file: File | null) => {
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError("Unsupported image format. Please upload a JPEG, PNG, or WebP file.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image file exceeds the 50 MB size limit.");
      return;
    }
    setError("");
    setImageFile(file);
  };

  const handleReset = () => {
    setTextContent("");
    setVideoUrl("");
    setImageFile(null);
    setError("");
    setResult(null);
    setActiveCaseId(null);
  };

  const handleNewVerification = () => {
    setActiveView("workbench");
    handleReset();
  };

  const handleLoadSample = (sampleText: string) => {
    setActiveView("workbench");
    setInputType("text");
    setTextContent(sampleText);
    setImageFile(null);
    setVideoUrl("");
    setError("");
    setResult(null);
    setActiveCaseId(null);
    setShowMobileHistory(false);
  };

  const handleSelectSavedCase = (saved: SavedCase) => {
    setActiveView("workbench");
    setInputType(saved.inputType);
    if (saved.inputType === "text") {
      setTextContent(saved.inputPreview);
      setVideoUrl("");
      setImageFile(null);
    } else if (saved.inputType === "video_url") {
      setVideoUrl(saved.inputPreview);
      setTextContent("");
      setImageFile(null);
    } else {
      setTextContent("");
      setVideoUrl("");
      setImageFile(null);
    }
    setError("");
    setResult(saved.result);
    setActiveCaseId(saved.id);
    setShowMobileHistory(false);
  };

  const handleDeleteSavedCase = (id: string) => {
    setSavedCases((prev) => prev.filter((item) => item.id !== id));
    if (activeCaseId === id) {
      setActiveCaseId(null);
    }
  };

  const handleClearHistory = () => {
    setSavedCases([]);
    setActiveCaseId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (inputType === "text" && textContent.trim().length < 10) {
      setError("Please provide at least 10 characters of text to verify.");
      return;
    }
    if (inputType === "image" && !imageFile) {
      setError("Please select or drop an image file before running verification.");
      return;
    }
    if (inputType === "video_url") {
      try {
        const parsed = new URL(videoUrl.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw new Error("Invalid protocol");
        }
      } catch {
        setError("Please enter a valid HTTP or HTTPS video URL.");
        return;
      }
    }

    setLoading(true);
    setResult(null);
    setActiveCaseId(null);

    try {
      const payload: Record<string, string> = { inputType };

      if (inputType === "text") {
        payload.textContent = textContent.trim();
      } else if (inputType === "video_url") {
        payload.videoUrl = videoUrl.trim();
      } else if (inputType === "image" && imageFile) {
        const { base64, mimeType } = await fileToBase64(imageFile);
        payload.imageBase64 = base64;
        payload.imageMimeType = mimeType;
        payload.imageName = imageFile.name;
      }

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const rawText = await response.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        throw new Error(
          `Server returned a non-JSON response (HTTP ${response.status}). Please try again.`
        );
      }

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : `Verification pipeline encountered an error (HTTP ${response.status}).`
        );
      }

      const analysisResult = data as unknown as ForensicAnalysisResult;
      setResult(analysisResult);

      const caseTitle =
        inputType === "text"
          ? textContent.trim().slice(0, 72)
          : inputType === "image"
          ? imageFile?.name || "Image Inspection"
          : videoUrl.trim().replace(/^https?:\/\//, "").slice(0, 72);

      const newCase: SavedCase = {
        id: analysisResult.request_id,
        title: caseTitle,
        createdAt: new Date().toISOString(),
        inputType,
        inputPreview:
          inputType === "text"
            ? textContent.trim()
            : inputType === "video_url"
            ? videoUrl.trim()
            : imageFile?.name || "Image",
        result: analysisResult,
      };

      setSavedCases((prev) => [newCase, ...prev].slice(0, 25));
      setActiveCaseId(newCase.id);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Verification pipeline encountered an unexpected error."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onToggleMobileHistory={() => setShowMobileHistory((prev) => !prev)}
        historyCount={savedCases.length}
        onNewVerification={handleNewVerification}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === "pipeline" ? (
          <MethodologyView onBackToWorkbench={() => setActiveView("workbench")} />
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-8">
            {/* Mobile collapsible history */}
            {showMobileHistory && (
              <div className="w-full lg:hidden">
                <HistorySidebar
                  cases={savedCases}
                  activeCaseId={activeCaseId}
                  onSelectCase={handleSelectSavedCase}
                  onDeleteCase={handleDeleteSavedCase}
                  onClearHistory={handleClearHistory}
                  onLoadSample={handleLoadSample}
                />
              </div>
            )}

            {/* Desktop Sidebar */}
            <div className="hidden lg:block">
              <HistorySidebar
                cases={savedCases}
                activeCaseId={activeCaseId}
                onSelectCase={handleSelectSavedCase}
                onDeleteCase={handleDeleteSavedCase}
                onClearHistory={handleClearHistory}
                onLoadSample={handleLoadSample}
              />
            </div>

            {/* Main Verification Viewport */}
            <div className="flex-1 min-w-0 w-full space-y-6">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 text-balance">
                  Multimodal Forensics &amp; Fact-Checking Workbench
                </h1>
                <p className="text-sm text-slate-400 max-w-2xl">
                  Submit a news claim, image, or video link to run deepfake forensics, claim extraction, grounded web retrieval, and semantic NLI verification.
                </p>
              </div>

              <ForensicInputPanel
                inputType={inputType}
                onChangeInputType={setInputType}
                textContent={textContent}
                onChangeTextContent={setTextContent}
                videoUrl={videoUrl}
                onChangeVideoUrl={setVideoUrl}
                imageFile={imageFile}
                imagePreview={imagePreview}
                onSelectImageFile={handleSelectImageFile}
                loading={loading}
                activeStep={activeStep}
                error={error}
                onClearError={() => setError("")}
                onSubmit={handleSubmit}
                onReset={handleReset}
              />

              {result ? (
                <ForensicResultsDashboard result={result} />
              ) : (
                !loading && (
                  <section className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-semibold text-slate-100">
                        Ready for Inspection
                      </h2>
                      <p className="text-sm text-slate-400 leading-relaxed max-w-2xl">
                        Results include a calibrated verdict, synthetic media risk scores (for images and video links), decomposed factual claims, and source-by-source Natural Language Inference ratings.
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-400 mr-1">Try a sample claim:</span>
                      {SAMPLE_CLAIMS.map((sample) => (
                        <button
                          key={sample.title}
                          type="button"
                          onClick={() => handleLoadSample(sample.text)}
                          className="px-3 py-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/70 text-xs text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {sample.title}
                        </button>
                      ))}
                    </div>
                  </section>
                )
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
