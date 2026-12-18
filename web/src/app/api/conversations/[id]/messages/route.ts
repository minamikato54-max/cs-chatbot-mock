import { NextResponse, type NextRequest } from "next/server";
import {
  addMessage,
  isValidConversationId,
  listMessages,
  MAX_TEXT_LENGTH,
} from "@/lib/conversations";

const bad = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

// お客様の発言を保存する（役割は必ず「お客様」。AI・担当者の発言は別の処理で保存する）
export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/conversations/[id]/messages">,
) {
  const { id } = await ctx.params;
  if (!isValidConversationId(id)) return bad("会話が見つかりません", 404);

  const body = await request.json().catch(() => null);
  if (!body || typeof body.text !== "string") return bad("本文を送ってください", 400);

  try {
    const result = await addMessage(id, "customer", body.text);
    if (result.ok) return NextResponse.json({ message: result.message }, { status: 201 });
    switch (result.reason) {
      case "not_found":
        return bad("会話が見つかりません", 404);
      case "empty":
        return bad("本文を入力してください", 400);
      case "too_long":
        return bad(`${MAX_TEXT_LENGTH}文字までにしてください`, 400);
      case "limit":
        return bad("この会話は上限に達しました。新しい会話を始めてください", 429);
    }
  } catch {
    return bad("保存できませんでした", 500);
  }
}

// 会話の発言を読む。?after=日時 を付けると、それ以降の新しい発言だけ返す
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/conversations/[id]/messages">,
) {
  const { id } = await ctx.params;
  if (!isValidConversationId(id)) return bad("会話が見つかりません", 404);

  const after = request.nextUrl.searchParams.get("after") ?? undefined;
  if (after && Number.isNaN(Date.parse(after))) return bad("日時の形式が正しくありません", 400);

  try {
    const messages = await listMessages(id, after);
    if (!messages) return bad("会話が見つかりません", 404);
    return NextResponse.json({ messages });
  } catch {
    return bad("読み込めませんでした", 500);
  }
}
