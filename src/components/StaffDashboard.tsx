"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  LogOut,
  MessageSquare,
  RefreshCw,
  Wrench,
} from "lucide-react";
import type { StaffData } from "./staff/types";
import StaffLoginForm from "./staff/StaffLoginForm";
import HandoversTab from "./staff/HandoversTab";
import ConversationsTab from "./staff/ConversationsTab";
import BookingsRefundsTab from "./staff/BookingsRefundsTab";

export default function StaffDashboard() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [data, setData] = useState<StaffData | null>(null);
  const [tab, setTab] = useState<"handovers" | "conversations" | "bookings">(
    "handovers"
  );
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/staff");
    if (res.status === 401) {
      setAuthed(false);
      setData(null);
      return;
    }
    if (res.ok) {
      const json = (await res.json()) as StaffData;
      setAuthed(true);
      setData(json);
      if (!selectedConvId && json.conversations.length > 0) {
        setSelectedConvId(json.conversations[0].id);
      }
    }
  }, [selectedConvId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthed(false);
    setData(null);
  }

  if (authed === null) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading Staff View...
      </div>
    );
  }

  if (!authed) {
    return <StaffLoginForm onSuccess={loadData} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-sky-600 text-white flex items-center justify-center">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-semibold text-slate-900">
                Lena&apos;s Office Dashboard
              </h1>
              <p className="text-xs text-slate-500">
                Tidewell Appliance Repair • All Chats, Handovers &amp; Bookings
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <Link
              href="/"
              className="text-xs font-medium text-sky-700 px-2.5 py-1.5 rounded-md bg-sky-50 hover:bg-sky-100"
            >
              Customer Chat
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700 px-2.5 py-1.5 rounded-md border border-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto p-4 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs text-slate-500">Handovers</p>
            <p className="text-2xl font-semibold text-amber-600">
              {data?.handovers.length ?? 0}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs text-slate-500">Conversations</p>
            <p className="text-2xl font-semibold text-slate-900">
              {data?.conversations.length ?? 0}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs text-slate-500">Bookings Created</p>
            <p className="text-2xl font-semibold text-emerald-600">
              {data?.bookings.length ?? 0}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs text-slate-500">Refund Requests</p>
            <p className="text-2xl font-semibold text-sky-600">
              {data?.refunds.length ?? 0}
            </p>
          </div>
        </div>

        <div className="flex gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setTab("handovers")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
              tab === "handovers"
                ? "bg-amber-100 text-amber-900"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            Handovers ({data?.handovers.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("conversations")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
              tab === "conversations"
                ? "bg-sky-100 text-sky-900"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            All Conversations ({data?.conversations.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("bookings")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
              tab === "bookings"
                ? "bg-emerald-100 text-emerald-900"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            Bookings &amp; Refunds (
            {(data?.bookings.length ?? 0) + (data?.refunds.length ?? 0)})
          </button>
        </div>

        {tab === "handovers" && (
          <HandoversTab
            handovers={data?.handovers ?? []}
            onViewTranscript={(convId) => {
              setSelectedConvId(convId);
              setTab("conversations");
            }}
          />
        )}

        {tab === "conversations" && (
          <ConversationsTab
            conversations={data?.conversations ?? []}
            selectedConvId={selectedConvId}
            onSelect={setSelectedConvId}
          />
        )}

        {tab === "bookings" && (
          <BookingsRefundsTab
            bookings={data?.bookings ?? []}
            refunds={data?.refunds ?? []}
          />
        )}
      </main>
    </div>
  );
}
