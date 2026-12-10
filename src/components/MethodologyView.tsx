import React from "react";
import { ArrowLeft } from "lucide-react";

const METHODOLOGY_STAGES = [
  {
    title: "01. Media & Input Ingestion",
    description:
      "Validates and normalizes submitted news text, high-resolution images (JPEG, PNG, WebP up to 50 MB), or public video links before routing through the multimodal forensic pipeline.",
  },
  {
    title: "02. Synthetic & Deepfake Forensics",
    description:
      "Inspects image frames and visual media for diffusion artifacts, anatomical inconsistencies, lighting mismatches, and face-swap signatures to calibrate deepfake and AI-generation probabilities.",
  },
  {
    title: "03. OCR / ASR & Claim Extraction",
    description:
      "Extracts embedded on-screen text and spoken transcript context, then decomposes complex narratives into up to 5 atomic, objectively verifiable factual claims with tailored search queries.",
  },
  {
    title: "04. Grounded Evidence Retrieval",
    description:
      "Queries live Google Search grounding to gather authoritative news reporting, official agency records, scientific references, and published fact-checks with verifiable URLs.",
  },
  {
    title: "05. Semantic NLI Scoring",
    description:
      "Evaluates each retrieved evidence snippet against its corresponding factual claim using Natural Language Inference labels (ENTAILMENT, CONTRADICTION, or NEUTRAL) with confidence scores.",
  },
  {
    title: "06. Verdict Calibration",
    description:
      "Synthesizes synthetic media risk and cross-source NLI consensus into a final verdict (REAL, FAKE, MISLEADING, FAKE: AI-GENERATED, or UNVERIFIED) paired with an executive summary.",
  },
];

interface MethodologyViewProps {
  onBackToWorkbench: () => void;
}

export function MethodologyView({ onBackToWorkbench }: MethodologyViewProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            6-Stage Forensic Methodology
          </h1>
          <p className="text-sm text-slate-400">
            How Veritas AI evaluates authenticity across text, image, and video evidence.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToWorkbench}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Workbench</span>
        </button>
      </div>

      <div className="bg-[#111724] border border-slate-800/90 rounded-xl divide-y divide-slate-800/70">
        {METHODOLOGY_STAGES.map((stage) => (
          <div key={stage.title} className="p-6 space-y-2">
            <h2 className="text-base font-semibold text-slate-100">{stage.title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
              {stage.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
