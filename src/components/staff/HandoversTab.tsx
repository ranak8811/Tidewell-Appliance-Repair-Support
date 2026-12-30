"use client";

import type { HandoverItem } from "./types";

interface HandoversTabProps {
  handovers: HandoverItem[];
  onViewTranscript: (conversationId: string) => void;
}

export default function HandoversTab({
  handovers,
  onViewTranscript,
}: HandoversTabProps) {
  if (handovers.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        No conversations handed over yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {handovers.map((h) => (
        <div
          key={h.id}
          className="bg-white rounded-xl border border-amber-200 p-4 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                {h.category}
              </span>
              <span className="font-medium text-sm text-slate-900">
                {h.customerName || "Unknown customer"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onViewTranscript(h.conversationId)}
              className="text-xs text-sky-700 hover:underline"
            >
              View full transcript →
            </button>
          </div>
          <p className="text-sm font-medium text-slate-800">
            Reason: {h.reason}
          </p>
          <p className="text-xs text-slate-600">{h.summary}</p>
        </div>
      ))}
    </div>
  );
}
