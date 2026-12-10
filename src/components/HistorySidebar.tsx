import React from "react";
import { Trash2, FileText, Image as ImageIcon, Video, ShieldCheck, ShieldAlert, AlertTriangle, Bot, HelpCircle } from "lucide-react";
import type { SavedCase, VerdictType } from "../types/forensics";

export const SAMPLE_CLAIMS: Array<{ title: string; text: string }> = [
  {
    title: "JWST & Mars Cities Claim",
    text: "NASA announced in 2024 that the James Webb Space Telescope detected definitive signs of alien cities on Mars.",
  },
  {
    title: "Eiffel Tower Thermal Expansion",
    text: "The Eiffel Tower grows by up to 15 centimeters during hot summer days due to thermal expansion of its iron.",
  },
  {
    title: "Great Wall Visibility from Orbit",
    text: "The Great Wall of China is the only man-made structure visible from the Moon with the naked human eye.",
  },
];

function getVerdictMeta(verdict: VerdictType) {
  switch (verdict) {
    case "REAL":
      return { color: "text-emerald-400", Icon: ShieldCheck };
    case "FAKE":
      return { color: "text-red-400", Icon: ShieldAlert };
    case "FAKE: AI-GENERATED":
      return { color: "text-purple-400", Icon: Bot };
    case "MISLEADING":
      return { color: "text-amber-400", Icon: AlertTriangle };
    default:
      return { color: "text-slate-400", Icon: HelpCircle };
  }
}

function getInputIcon(inputType: SavedCase["inputType"]) {
  if (inputType === "image") return ImageIcon;
  if (inputType === "video_url") return Video;
  return FileText;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface HistorySidebarProps {
  cases: SavedCase[];
  activeCaseId: string | null;
  onSelectCase: (savedCase: SavedCase) => void;
  onDeleteCase: (id: string) => void;
  onClearHistory: () => void;
  onLoadSample: (text: string) => void;
}

export function HistorySidebar({
  cases,
  activeCaseId,
  onSelectCase,
  onDeleteCase,
  onClearHistory,
  onLoadSample,
}: HistorySidebarProps) {
  return (
    <aside className="w-full lg:w-72 shrink-0 space-y-6">
      {/* Saved Cases Section */}
      <div className="bg-[#111724] border border-slate-800/90 rounded-xl p-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/70">
          <h2 className="text-sm font-semibold text-slate-100">
            Recent Verifications
          </h2>
          {cases.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {cases.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <p className="text-xs text-slate-400 leading-relaxed">
              Verified claims, uploaded images, and video investigations will appear here for quick review.
            </p>
            <button
              type="button"
              onClick={() => onLoadSample(SAMPLE_CLAIMS[0].text)}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
            >
              Load first sample claim
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-[380px] overflow-y-auto">
            {cases.map((item) => {
              const { color, Icon: VerdictIcon } = getVerdictMeta(item.result.verdict);
              const ModeIcon = getInputIcon(item.inputType);
              const isSelected = activeCaseId === item.id;

              return (
                <div
                  key={item.id}
                  className={`py-3 flex items-start justify-between gap-2 group transition-colors ${
                    isSelected ? "bg-indigo-950/25 -mx-2 px-2 rounded-lg" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCase(item)}
                    className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                  >
                    <p className="text-xs font-medium text-slate-200 truncate">
                      {item.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                      <ModeIcon className="w-3 h-3 shrink-0 text-slate-500" />
                      <span className={`inline-flex items-center gap-1 font-medium ${color}`}>
                        <VerdictIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[110px]">{item.result.verdict}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{(item.result.confidence_score * 100).toFixed(0)}%</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(item.createdAt)}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteCase(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-1 text-slate-500 hover:text-red-400 opacity-70 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Sample Claims */}
      <div className="bg-[#111724] border border-slate-800/90 rounded-xl p-4">
        <div className="pb-3 border-b border-slate-800/70">
          <h2 className="text-sm font-semibold text-slate-100">
            Sample Investigations
          </h2>
        </div>
        <div className="divide-y divide-slate-800/70">
          {SAMPLE_CLAIMS.map((sample) => (
            <button
              key={sample.title}
              type="button"
              onClick={() => onLoadSample(sample.text)}
              className="w-full py-3 text-left space-y-1 hover:bg-slate-800/30 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-indigo-300">
                {sample.title}
              </p>
              <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                {sample.text}
              </p>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
