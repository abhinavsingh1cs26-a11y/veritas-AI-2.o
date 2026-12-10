import React, { useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Bot,
  HelpCircle,
  ExternalLink,
  Copy,
  Check,
  Download,
  CheckCircle2,
  XCircle,
  MinusCircle,
} from "lucide-react";
import type { ForensicAnalysisResult, NliLabel, VerdictType } from "../types/forensics";

function getVerdictBannerStyle(verdict: VerdictType) {
  switch (verdict) {
    case "FAKE: AI-GENERATED":
      return {
        container: "bg-purple-950/35 border-purple-500/50 text-purple-100",
        labelColor: "text-purple-300",
        Icon: Bot,
      };
    case "FAKE":
      return {
        container: "bg-red-950/35 border-red-500/50 text-red-100",
        labelColor: "text-red-300",
        Icon: ShieldAlert,
      };
    case "MISLEADING":
      return {
        container: "bg-amber-950/35 border-amber-500/50 text-amber-100",
        labelColor: "text-amber-300",
        Icon: AlertTriangle,
      };
    case "REAL":
      return {
        container: "bg-emerald-950/35 border-emerald-500/50 text-emerald-100",
        labelColor: "text-emerald-300",
        Icon: ShieldCheck,
      };
    default:
      return {
        container: "bg-slate-800/50 border-slate-600/60 text-slate-100",
        labelColor: "text-slate-300",
        Icon: HelpCircle,
      };
  }
}

function getNliMeta(label: NliLabel) {
  switch (label) {
    case "ENTAILMENT":
      return {
        textClass: "text-emerald-300",
        Icon: CheckCircle2,
      };
    case "CONTRADICTION":
      return {
        textClass: "text-red-300",
        Icon: XCircle,
      };
    default:
      return {
        textClass: "text-slate-300",
        Icon: MinusCircle,
      };
  }
}

interface ForensicResultsDashboardProps {
  result: ForensicAnalysisResult;
}

export function ForensicResultsDashboard({ result }: ForensicResultsDashboardProps) {
  const [nliFilter, setNliFilter] = useState<"ALL" | NliLabel>("ALL");
  const [copied, setCopied] = useState(false);

  const verdictStyle = getVerdictBannerStyle(result.verdict);
  const VerdictIcon = verdictStyle.Icon;

  const counts = {
    ALL: result.evidence_comparisons.length,
    ENTAILMENT: result.evidence_comparisons.filter((c) => c.nli_label === "ENTAILMENT").length,
    CONTRADICTION: result.evidence_comparisons.filter((c) => c.nli_label === "CONTRADICTION").length,
    NEUTRAL: result.evidence_comparisons.filter((c) => c.nli_label === "NEUTRAL").length,
  };

  const filteredComparisons = result.evidence_comparisons.filter((c) =>
    nliFilter === "ALL" ? true : c.nli_label === nliFilter
  );

  const handleCopySummary = async () => {
    const summaryText = `Veritas AI Verdict: ${result.verdict} (${(result.confidence_score * 100).toFixed(0)}% confidence)\n\n${result.executive_summary}`;
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe context
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `veritas-report-${result.request_id.slice(0, 8)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Final Verdict Banner (hairline border, no thick left accent border) */}
      <section className={`border rounded-xl p-6 space-y-4 ${verdictStyle.container}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium opacity-80">
              <span>Final Verdict</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{result.input_type.replace("_", " ")} analysis</span>
            </div>
            <div className="flex items-center gap-2.5">
              <VerdictIcon className={`w-6 h-6 shrink-0 ${verdictStyle.labelColor}`} />
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                {result.verdict}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-right">
              <span className="text-xs opacity-75 block">Confidence</span>
              <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums">
                {(result.confidence_score * 100).toFixed(0)}%
              </p>
            </div>
            <div className="text-right border-l border-white/15 pl-6">
              <span className="text-xs opacity-75 block">Duration</span>
              <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums">
                {(result.processing_time_ms / 1000).toFixed(2)}s
              </p>
            </div>
          </div>
        </div>

        <p className="text-sm sm:text-[15px] leading-relaxed opacity-95">
          {result.executive_summary}
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/25 hover:bg-black/40 border border-white/15 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy Summary"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/25 hover:bg-black/40 border border-white/15 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </section>

      {/* Pipeline Notices & Guardrails */}
      {result.warnings.length > 0 && (
        <section className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-amber-300">
            Pipeline Notices &amp; Guardrails
          </h3>
          <ul className="list-disc list-inside text-xs text-amber-200 space-y-1.5 leading-relaxed">
            {result.warnings.map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Stage 2: Synthetic & Deepfake Forensics */}
      {result.ai_detection && (
        <section className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/70">
            <h3 className="text-base font-semibold text-slate-100">
              Stage 2: Synthetic &amp; Deepfake Forensics
            </h3>
            <span className="text-xs text-slate-400">
              {result.ai_detection.provider}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-slate-300 font-medium">Face-Swap Deepfake Probability</span>
                <span className="font-mono font-semibold text-slate-100 tabular-nums">
                  {(result.ai_detection.deepfake_score * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-500"
                  style={{
                    width: `${Math.min(100, result.ai_detection.deepfake_score * 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-baseline text-xs">
                <span className="text-slate-300 font-medium">Fully AI-Generated Probability</span>
                <span className="font-mono font-semibold text-slate-100 tabular-nums">
                  {(result.ai_detection.genai_score * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 transition-all duration-500"
                  style={{
                    width: `${Math.min(100, result.ai_detection.genai_score * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed pt-3 border-t border-slate-800/70">
            {result.ai_detection.details}
          </p>
        </section>
      )}

      {/* Stage 3: Extracted Content & Verifiable Claims */}
      {(result.extracted_text || result.asr_transcript || result.claims.length > 0) && (
        <section className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="pb-3 border-b border-slate-800/70">
            <h3 className="text-base font-semibold text-slate-100">
              Stage 3: Extracted Content &amp; Verifiable Claims
            </h3>
          </div>

          {result.asr_transcript && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-indigo-300 block">
                Spoken ASR Transcript
              </span>
              <p className="text-sm text-slate-300 leading-relaxed">
                {result.asr_transcript}
              </p>
            </div>
          )}

          {result.extracted_text && (
            <div className={result.asr_transcript ? "pt-4 border-t border-slate-800/70 space-y-1.5" : "space-y-1.5"}>
              <span className="text-xs font-medium text-indigo-300 block">
                OCR / Submitted Content
              </span>
              <p className="text-sm text-slate-300 leading-relaxed">
                {result.extracted_text}
              </p>
            </div>
          )}

          {result.claims.length > 0 && (
            <div className="pt-4 border-t border-slate-800/70 space-y-3">
              <span className="text-xs font-medium text-slate-400 block">
                Decomposed Factual Claims ({result.claims.length})
              </span>
              <div className="divide-y divide-slate-800/70">
                {result.claims.map((claim) => (
                  <div
                    key={claim.claim_id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between items-start gap-3"
                  >
                    <div className="space-y-1 flex-1 min-w-[220px]">
                      <p className="text-sm text-slate-200 leading-relaxed">
                        <span className="font-mono text-indigo-400 mr-2">[{claim.claim_id}]</span>
                        {claim.statement}
                      </p>
                      <p className="text-xs text-slate-400">
                        Search Query:{" "}
                        <span className="font-mono text-slate-300">{claim.search_query}</span>
                      </p>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">
                      Source: {claim.modality_source}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Stage 4 & 5: Semantic NLI Source Comparisons */}
      {result.evidence_comparisons.length > 0 && (
        <section className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-800/70">
            <h3 className="text-base font-semibold text-slate-100">
              Stage 4 &amp; 5: Semantic NLI Source Comparisons
            </h3>

            {/* Interactive Segmented Filter Control */}
            <div className="flex flex-wrap gap-1 p-1 bg-[#090D16] rounded-lg border border-slate-800/90">
              {(["ALL", "ENTAILMENT", "CONTRADICTION", "NEUTRAL"] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => setNliFilter(filterKey)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    nliFilter === filterKey
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {filterKey} ({counts[filterKey]})
                </button>
              ))}
            </div>
          </div>

          {filteredComparisons.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No evidence comparisons match the selected filter ({nliFilter}).
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {filteredComparisons.map((comp, idx) => {
                const nliMeta = getNliMeta(comp.nli_label);
                const NliIcon = nliMeta.Icon;

                return (
                  <article key={`${comp.claim_id}-${idx}`} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono text-indigo-400">Claim {comp.claim_id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{comp.source_type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">{comp.source_publisher}</span>
                        {comp.published_date && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{comp.published_date}</span>
                          </>
                        )}
                      </div>

                      <div
                        className={`inline-flex items-center gap-1.5 text-xs font-medium font-mono tabular-nums ${nliMeta.textClass}`}
                      >
                        <NliIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {comp.nli_label} · {(comp.nli_confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>

                    <a
                      href={comp.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-300 hover:text-indigo-200 hover:underline"
                    >
                      <span>{comp.source_title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {comp.snippet}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Verified Evidence Citations */}
      {result.citations.length > 0 && (
        <section className="bg-[#111724] border border-slate-800/90 rounded-xl p-6 space-y-3">
          <div className="pb-3 border-b border-slate-800/70">
            <h3 className="text-base font-semibold text-slate-100">
              Verified Evidence Citations ({result.citations.length})
            </h3>
          </div>
          <ol className="list-decimal list-inside space-y-2 text-xs font-mono text-indigo-300">
            {result.citations.map((url, idx) => (
              <li key={idx} className="truncate">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  {url}
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
