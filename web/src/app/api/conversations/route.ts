import { NextResponse } from "next/server";
import { createConversation } from "@/lib/conversations";

// 新しい会話を始める
export async function POST() {
  try {
    const conversationId = await createConversation();
    return NextResponse.json({ conversationId }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "会話を始められませんでした" }, { status: 500 });
  }
}
