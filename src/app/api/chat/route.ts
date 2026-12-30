import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { runAgentTurn } from "@/lib/agent/runner";

const ChatRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
});

export async function GET(req: NextRequest) {
  try {
    const conversationId = req.nextUrl.searchParams.get("conversationId");
    if (!conversationId) {
      return NextResponse.json({ messages: [], status: "active" });
    }
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    if (!conv) {
      return NextResponse.json({ messages: [], status: "active" });
    }
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.id));
    return NextResponse.json({
      conversationId: conv.id,
      status: conv.status,
      messages: rows.map((r) => ({
        id: r.id,
        role: r.role,
        content: r.content,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error("GET /api/chat error:", err);
    return NextResponse.json(
      { error: "Failed to load conversation" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    let conversationId = parsed.data.conversationId;
    let existingStatus: "active" | "handed_over" = "active";

    if (!conversationId) {
      const [created] = await db
        .insert(conversations)
        .values({ status: "active" })
        .returning();
      conversationId = created.id;
    } else {
      const [conv] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, conversationId));
      if (!conv) {
        const [created] = await db
          .insert(conversations)
          .values({ status: "active" })
          .returning();
        conversationId = created.id;
      } else {
        existingStatus = conv.status;
      }
    }

    await db.insert(messages).values({
      conversationId,
      role: "user",
      content: parsed.data.message,
    });

    const dbHistory = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.id));

    const history = dbHistory
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

    const agentResult = await runAgentTurn({
      history,
      conversationId,
    });

    await db.insert(messages).values({
      conversationId,
      role: "assistant",
      content: agentResult.reply,
    });

    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, conversationId));

    return NextResponse.json({
      conversationId,
      reply: agentResult.reply,
      handedOver: agentResult.handedOver || existingStatus === "handed_over",
      toolsUsed: agentResult.toolsUsed,
    });
  } catch (err) {
    console.error("POST /api/chat error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please call our office at (555) 010-0100." },
      { status: 500 }
    );
  }
}
