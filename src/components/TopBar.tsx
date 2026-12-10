import React from "react";

export type ActiveView = "workbench" | "pipeline";

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onToggleMobileHistory: () => void;
  historyCount: number;
  onNewVerification: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  onToggleMobileHistory,
  historyCount,
  onNewVerification,
}: TopBarProps) {
  return (
    <header className="border-b border-slate-800/90 bg-[#090D16]/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onChangeView("workbench")}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
        >
          Veritas AI
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => onChangeView("workbench")}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === "workbench"
                ? "text-slate-100 border-indigo-500"
                : "text-slate-400 border-transparent hover:text-slate-200"
            }`}
          >
            Workbench
          </button>
          <button
            type="button"
            onClick={() => onChangeView("pipeline")}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === "pipeline"
                ? "text-slate-100 border-indigo-500"
                : "text-slate-400 border-transparent hover:text-slate-200"
            }`}
          >
            Methodology
          </button>
          <button
            type="button"
            onClick={onToggleMobileHistory}
            className="lg:hidden whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-400 hover:text-slate-200 transition-colors cursor-pointer tabular-nums"
          >
            Cases ({historyCount})
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewVerification}
            className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            New Verification
          </button>
        </div>
      </div>
    </header>
  );
}
