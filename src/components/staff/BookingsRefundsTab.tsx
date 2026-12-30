"use client";

import type { BookingItem, RefundItem } from "./types";

interface BookingsRefundsTabProps {
  bookings: BookingItem[];
  refunds: RefundItem[];
}

export default function BookingsRefundsTab({
  bookings,
  refunds,
}: BookingsRefundsTabProps) {
  return (
    <div className="space-y-6">
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-medium text-sm text-slate-900">
          Bookings Created by Assistant
        </div>
        {bookings.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No bookings yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">Ref</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Area (Zone)</th>
                  <th className="p-3">Appliance</th>
                  <th className="p-3">Technician</th>
                  <th className="p-3">Date &amp; Window</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="p-3 font-medium text-slate-900">
                      {b.bookingRef}
                    </td>
                    <td className="p-3">
                      {b.customerName}
                      <div className="text-slate-500">{b.phone}</div>
                    </td>
                    <td className="p-3">
                      {b.neighbourhood} (Zone {b.zone})
                    </td>
                    <td className="p-3">
                      {b.brand} {b.appliance}
                      <div className="text-slate-500">{b.issue}</div>
                    </td>
                    <td className="p-3">{b.technician || "Unassigned"}</td>
                    <td className="p-3">
                      {b.scheduledDate} • {b.timeWindow}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-medium text-sm text-slate-900">
          Refund Requests
        </div>
        {refunds.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No refund requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">Order ID</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-medium text-slate-900">
                      {r.orderId}
                    </td>
                    <td className="p-3">${(r.amountCents / 100).toFixed(2)}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium ${
                          r.status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
