"use client";

// WhatsApp-like test chat. The agent writes as a customer and sees what the assistant answers.
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Sender } from "@/types";

type ChatMessage = { sender: Sender; body: string; created_at: string };

async function api<T>(init?: RequestInit): Promise<T> {
  const res = await fetch("/api/simulador", {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "Algo salió mal. Intenta de nuevo.");
  return json;
}

const fetchHistory = () => api<{ messages: ChatMessage[] }>().then((d) => d.messages);

export function TestChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetchHistory()
      .then((history) => active && setMessages(history))
      .catch((e: unknown) => active && setError(e instanceof Error ? e.message : "No pudimos cargar la conversación"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    const now = new Date().toISOString();
    setText("");
    setError(null);
    setBusy(true);
    setMessages((m) => [...m, { sender: "customer", body, created_at: now }]);
    try {
      const data = await api<{ replies: string[] }>({ method: "POST", body: JSON.stringify({ text: body }) });
      const at = new Date().toISOString();
      setMessages((m) => [...m, ...data.replies.map((r) => ({ sender: "bot" as const, body: r, created_at: at }))]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar");
      // Show what was really stored; if that also fails, keep what is on screen.
      await fetchHistory().then(setMessages, () => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await api({ method: "POST", body: JSON.stringify({ reset: true }) });
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo reiniciar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-neutral-200">
      <div className="flex items-center justify-between gap-3 bg-emerald-700 px-4 py-3 text-white">
        <span className="text-sm font-medium">Tu asistente</span>
        <button
          type="button"
          onClick={reset}
          disabled={busy || loading || messages.length === 0}
          className="rounded-lg px-2 py-1 text-xs text-emerald-50 hover:bg-emerald-600 disabled:opacity-50"
        >
          Empezar de nuevo
        </button>
      </div>

      <div ref={scrollRef} className="h-96 space-y-2 overflow-y-auto bg-[#efeae2] px-3 py-4" aria-live="polite">
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Cargando conversación...</p>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-500">Escribe &quot;Hola&quot; para empezar.</p>
        ) : (
          messages.map((m, i) => <Bubble key={i} message={m} />)
        )}
        {busy && !loading ? <Typing /> : null}
      </div>

      {error ? (
        <p role="alert" className="bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <form onSubmit={send} className="flex gap-2 border-t border-neutral-200 bg-white p-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe como si fueras tu cliente"
          aria-label="Mensaje"
          maxLength={2000}
          disabled={loading}
          className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-base outline-none focus:border-emerald-700"
        />
        <button
          type="submit"
          disabled={busy || loading || !text.trim()}
          className="rounded-xl bg-emerald-700 px-4 py-2 text-base font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          Enviar
        </button>
      </form>
    </div>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.sender === "customer";
  const time = new Date(message.created_at).toLocaleTimeString("es-MX", {
    timeZone: "America/Mexico_City",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm shadow-sm ${
          mine ? "bg-[#d9fdd3] text-neutral-900" : "bg-white text-neutral-900"
        }`}
      >
        {message.body}
        <span className="ml-2 align-bottom text-[10px] text-neutral-500">{time}</span>
      </div>
    </div>
  );
}

function Typing() {
  return (
    <div className="flex justify-start" role="status" aria-label="El asistente está escribiendo">
      <div className="flex gap-1 rounded-lg bg-white px-3 py-3 shadow-sm">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-2 w-2 animate-bounce rounded-full bg-neutral-400"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}
