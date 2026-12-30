"use client";

import ReactMarkdown from "react-markdown";
import type { ConversationItem } from "./types";

interface ConversationsTabProps {
  conversations: ConversationItem[];
  selectedConvId: string | null;
  onSelect: (id: string) => void;
}

export default function ConversationsTab({
  conversations,
  selectedConvId,
  onSelect,
}: ConversationsTabProps) {
  const selectedConv =
    conversations.find((c) => c.id === selectedConvId) ?? null;

  return (
    <div className="grid md:grid-cols-3 gap-4">
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
        {conversations.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No conversations yet.</p>
        ) : (
          conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelect(c.id)}
              className={`w-full text-left p-3 hover:bg-slate-50 transition-colors ${
                selectedConvId === c.id ? "bg-sky-50" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-900 truncate">
                  {c.customerName || `Chat ${c.id.slice(0, 8)}`}
                </span>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                    c.status === "handed_over"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {c.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {c.messages[c.messages.length - 1]?.content || "Empty"}
              </p>
            </button>
          ))
        )}
      </div>

      <div className="md:col-span-2 bg-white rounded-xl border border-slate-200 p-4 max-h-[600px] overflow-y-auto space-y-3">
        {!selectedConv ? (
          <p className="text-sm text-slate-500">
            Select a conversation to view its transcript.
          </p>
        ) : (
          selectedConv.messages.map((m) => (
            <div
              key={m.id}
              className={`p-3 rounded-lg text-sm ${
                m.role === "user"
                  ? "bg-sky-50 text-slate-900 border border-sky-100 whitespace-pre-wrap"
                  : "bg-slate-50 text-slate-800 border border-slate-200 space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold"
              }`}
            >
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                {m.role}
              </span>
              {m.role === "user" ? (
                m.content
              ) : (
                <ReactMarkdown>{m.content}</ReactMarkdown>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
