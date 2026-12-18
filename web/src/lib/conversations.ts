import "server-only";
import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { adminDb } from "./firebaseAdmin";

// 会話の保存（サーバー専用）。画面からは、必ずAPI経由で使う。
// conversations/{会話ID}            ：会話ごとの情報（日時・引き継ぎの有無）
// conversations/{会話ID}/messages/* ：発言ごとの本文と日時

export type Role = "customer" | "ai" | "operator";

export type StoredMessage = {
  id: string;
  role: Role;
  text: string;
  createdAt: string; // ISO形式の日時
};

export const MAX_TEXT_LENGTH = 1000; // 1回の発言の上限（文字）
export const MAX_MESSAGES = 200; // 1会話の発言数の上限

const ID_PATTERN = /^[A-Za-z0-9]{20}$/;
export const isValidConversationId = (id: string) => ID_PATTERN.test(id);

const conversationsRef = () => adminDb().collection("conversations");

export async function createConversation(): Promise<string> {
  const ref = conversationsRef().doc();
  await ref.set({
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    handedOff: false, // 人への引き継ぎの有無
    handedOffAt: null,
    messageCount: 0,
  });
  return ref.id;
}

export type AddResult =
  | { ok: true; message: StoredMessage }
  | { ok: false; reason: "not_found" | "empty" | "too_long" | "limit" };

export async function addMessage(
  conversationId: string,
  role: Role,
  rawText: string,
): Promise<AddResult> {
  const text = rawText.trim();
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > MAX_TEXT_LENGTH) return { ok: false, reason: "too_long" };

  const convRef = conversationsRef().doc(conversationId);
  const msgRef = convRef.collection("messages").doc();
  const db = adminDb();

  // 会話の確認・件数の確認・保存を、1回の処理（トランザクション）でまとめて行う
  const reason = await db.runTransaction(async (tx) => {
    const conv = await tx.get(convRef);
    if (!conv.exists) return "not_found" as const;
    if ((conv.get("messageCount") ?? 0) >= MAX_MESSAGES) return "limit" as const;
    tx.set(msgRef, { role, text, createdAt: FieldValue.serverTimestamp() });
    tx.update(convRef, {
      updatedAt: FieldValue.serverTimestamp(),
      messageCount: FieldValue.increment(1),
    });
    return null;
  });
  if (reason) return { ok: false, reason };

  const saved = await msgRef.get();
  return { ok: true, message: toMessage(saved.id, saved.data()!) };
}

// 人への引き継ぎを記録する（作業11以降で使う）
export async function markHandedOff(conversationId: string): Promise<boolean> {
  const ref = conversationsRef().doc(conversationId);
  const snap = await ref.get();
  if (!snap.exists) return false;
  if (!snap.get("handedOff")) {
    await ref.update({
      handedOff: true,
      handedOffAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
  return true;
}

export async function listMessages(
  conversationId: string,
  afterIso?: string,
): Promise<StoredMessage[] | null> {
  const convRef = conversationsRef().doc(conversationId);
  if (!(await convRef.get()).exists) return null;

  let query = convRef.collection("messages").orderBy("createdAt", "asc");
  if (afterIso) query = query.startAfter(new Date(afterIso));
  const snap = await query.limit(MAX_MESSAGES).get();
  return snap.docs.map((d) => toMessage(d.id, d.data()));
}

function toMessage(id: string, data: FirebaseFirestore.DocumentData): StoredMessage {
  const ts = data.createdAt as Timestamp | null;
  return {
    id,
    role: data.role as Role,
    text: data.text as string,
    createdAt: (ts ? ts.toDate() : new Date()).toISOString(),
  };
}
