"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";

type Message = {
  id: string;
  role: "customer" | "ai" | "operator";
  text: string;
  createdAt: string;
};

const MAX_TEXT_LENGTH = 1000; // サーバー側の上限と同じ
const STORAGE_KEY = "cs-chatbot-conversation-id";

const ROLE_LABEL: Record<Message["role"], string> = {
  customer: "あなた",
  ai: "AIアシスタント",
  operator: "担当者",
};

export default function Home() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  // 前回の会話が残っていれば、続きから表示する
  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    fetch(`/api/conversations/${saved}/messages`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) {
          sessionStorage.removeItem(STORAGE_KEY);
          return;
        }
        setConversationId(saved);
        setMessages(data.messages);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      let id = conversationId;
      if (!id) {
        const res = await fetch("/api/conversations", { method: "POST" });
        if (!res.ok) throw new Error((await res.json()).error);
        id = (await res.json()).conversationId as string;
        sessionStorage.setItem(STORAGE_KEY, id);
        setConversationId(id);
      }
      const res = await fetch(`/api/conversations/${id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages((prev) => [...prev, data.message]);
      setText("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "送信できませんでした。もう一度お試しください");
    } finally {
      setSending(false);
    }
  }

  function startNew() {
    sessionStorage.removeItem(STORAGE_KEY);
    setConversationId(null);
    setMessages([]);
    setError("");
  }

  return (
    <div className={styles.page}>
      <main className={styles.chat}>
        <header className={styles.header}>
          <h1>お問い合わせチャット</h1>
          <button type="button" className={styles.linkButton} onClick={startNew}>
            新しい会話
          </button>
        </header>

        <p className={styles.notice}>
          ご注文内容の確認以外で、お名前・住所・電話番号・メールアドレス・カード番号などは入力しないでください。
        </p>

        <div className={styles.list} ref={listRef} aria-live="polite">
          {messages.length === 0 && (
            <p className={styles.empty}>ご質問をどうぞ。返品や商品についてお答えします。</p>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`${styles.message} ${styles[m.role]}`}>
              <span className={styles.who}>{ROLE_LABEL[m.role]}</span>
              <p>{m.text}</p>
            </div>
          ))}
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                send();
              }
            }}
            maxLength={MAX_TEXT_LENGTH}
            rows={3}
            placeholder="ご質問を入力してください"
            aria-label="ご質問"
          />
          <div className={styles.row}>
            <span className={styles.count}>
              {text.length} / {MAX_TEXT_LENGTH}
            </span>
            <button type="submit" disabled={sending || !text.trim()}>
              {sending ? "送信中…" : "送信"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
