"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import {
  Send,
  Wrench,
  PhoneCall,
  PlusCircle,
  ShieldAlert,
  Loader2,
} from "lucide-react";

interface ChatMessage {
  id?: number;
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "How much is a diagnostic visit?",
  "Do you service Pinecrest or Dunmore?",
  "I want to check my order status",
  "Book a washing machine repair",
];

const STORAGE_KEY = "tidewell_conversation_id";

export default function ChatInterface() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [handedOver, setHandedOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    fetch(`/api/chat?conversationId=${encodeURIComponent(saved)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.conversationId && Array.isArray(data.messages)) {
          setConversationId(data.conversationId);
          setMessages(data.messages);
          setHandedOver(data.status === "handed_over");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: conversationId ?? undefined,
          message: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send message");
      }
      if (data.conversationId) {
        setConversationId(data.conversationId);
        window.localStorage.setItem(STORAGE_KEY, data.conversationId);
      }
      if (data.handedOver) {
        setHandedOver(true);
      }
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function startNewChat() {
    window.localStorage.removeItem(STORAGE_KEY);
    setConversationId(null);
    setMessages([]);
    setHandedOver(false);
    setError(null);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-sky-600 text-white flex items-center justify-center">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-semibold text-slate-900 leading-tight">
                Tidewell Appliance Repair
              </h1>
              <p className="text-xs text-slate-500">
                Harlow Bay • Mon–Sat Support • Office: (555) 010-0100
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New Chat
            </button>
            <Link
              href="/staff"
              className="text-xs font-medium text-sky-700 hover:text-sky-900 px-2.5 py-1.5 rounded-md bg-sky-50 hover:bg-sky-100"
            >
              Staff View
            </Link>
          </div>
        </div>
      </header>

      {/* Main chat container */}
      <main className="flex-1 max-w-3xl w-full mx-auto flex flex-col p-4 overflow-hidden">
        <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="py-10 text-center space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-slate-900">
                    Hi! How can Tidewell help today?
                  </h2>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    Ask about pricing, service areas, your repair order status,
                    or book a technician visit.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="text-xs bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-slate-700 px-3 py-2 rounded-full border border-slate-200 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "bg-sky-600 text-white rounded-br-sm whitespace-pre-wrap"
                        : "bg-slate-100 text-slate-800 rounded-bl-sm space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_p]:leading-relaxed"
                    }`}
                  >
                    {m.role === "user" ? (
                      m.content
                    ) : (
                      <ReactMarkdown>{m.content}</ReactMarkdown>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-100 text-slate-500 rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking Tidewell records...
                </div>
              </div>
            )}

            {handedOver && !loading && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0 text-amber-600" />
                <div>
                  <strong>Handed over to Lena in our office.</strong> Our team
                  will reply within one business day. For urgent matters, please
                  call <span className="font-medium">(555) 010-0100</span>.
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="border-t border-slate-200 p-3 flex gap-2 bg-slate-50/60"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message..."
              disabled={loading}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-4 py-2 text-sm font-medium text-white transition-colors"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </div>

        <p className="mt-2 text-center text-[11px] text-slate-400 flex items-center justify-center gap-1">
          <PhoneCall className="h-3 w-3" />
          Need urgent help or smell gas? Leave the building and call 911 immediately.
        </p>
      </main>
    </div>
  );
}
