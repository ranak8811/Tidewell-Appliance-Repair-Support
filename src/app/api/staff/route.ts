import { NextResponse } from "next/server";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import {
  bookings,
  conversations,
  handovers,
  messages,
  refunds,
} from "@/db/schema";
import { isStaffAuthenticated } from "@/lib/auth";

export async function GET() {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [allConversations, allMessages, allHandovers, allBookings, allRefunds] =
    await Promise.all([
      db.select().from(conversations).orderBy(desc(conversations.updatedAt)),
      db.select().from(messages).orderBy(asc(messages.id)),
      db.select().from(handovers).orderBy(desc(handovers.createdAt)),
      db.select().from(bookings).orderBy(desc(bookings.createdAt)),
      db.select().from(refunds).orderBy(desc(refunds.createdAt)),
    ]);

  const messagesByConv = new Map<string, typeof allMessages>();
  for (const m of allMessages) {
    const list = messagesByConv.get(m.conversationId) ?? [];
    list.push(m);
    messagesByConv.set(m.conversationId, list);
  }

  const conversationsWithTranscript = allConversations.map((c) => ({
    ...c,
    messages: messagesByConv.get(c.id) ?? [],
  }));

  return NextResponse.json({
    conversations: conversationsWithTranscript,
    handovers: allHandovers,
    bookings: allBookings,
    refunds: allRefunds,
  });
}
