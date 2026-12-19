import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bot, MessageCircleQuestion, RotateCcw, SendHorizonal, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { api } from "../lib/api";
import type { ChatReply, ChatSource } from "../lib/types";
import Markdown from "./Markdown";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  messageId?: number;
  feedback?: boolean;
  error?: boolean;
}

const STORE = "tup.chat.v1";
const BOT_NAME = import.meta.env.VITE_CHATBOT_NAME || "TUPi";

const greeting: Msg = {
  id: "hello",
  role: "assistant",
  content: `Hi! I'm **${BOT_NAME}**, TUP's virtual help desk. Ask me about admission, enrollment, tuition, scholarships, programs or campus offices.`,
};

function load(): { sessionId: string | null; messages: Msg[] } {
  try {
    const raw = sessionStorage.getItem(STORE);
    if (raw) return JSON.parse(raw);
  } catch {
    /* storage unavailable */
  }
  return { sessionId: null, messages: [greeting] };
}

export default function ChatWidget() {
  const initial = useRef(load());
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>(initial.current.messages);
  const [sessionId, setSessionId] = useState<string | null>(initial.current.sessionId);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const { data: suggestions } = useQuery({
    queryKey: ["chat-suggestions"],
    queryFn: () => api<{ suggestions: string[] }>("/api/chat/suggestions/", { auth: false }),
    enabled: open,
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ sessionId, messages: messages.slice(-40) }));
    } catch {
      /* ignore */
    }
  }, [messages, sessionId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", content: question }]);
    setBusy(true);
    try {
      const res = await api<ChatReply>("/api/chat/", { method: "POST", body: { message: question, session_id: sessionId } });
      setSessionId(res.session_id);
      setMessages((m) => [...m, { id: crypto.randomUUID(), role: "assistant", content: res.reply, sources: res.sources, messageId: res.message_id }]);
    } catch (err) {
      const status = (err as { status?: number }).status;
      setMessages((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          error: true,
          content:
            status === 429
              ? "You're sending messages quickly — please wait a minute and try again."
              : "Sorry, I can't connect right now. You can still reach the right office through the [Help desk](/contact).",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function rate(msg: Msg, helpful: boolean) {
    if (!msg.messageId || !sessionId) return;
    setMessages((m) => m.map((x) => (x.id === msg.id ? { ...x, feedback: helpful } : x)));
    api("/api/chat/feedback/", { method: "POST", body: { message_id: msg.messageId, session_id: sessionId, helpful } }).catch(() => undefined);
  }

  function reset() {
    setMessages([greeting]);
    setSessionId(null);
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  const showSuggestions = messages.length <= 1 && suggestions?.suggestions?.length;

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close help chat" : "Open help chat"}
        aria-expanded={open}
        aria-controls="tup-chat"
        className={`fixed bottom-5 right-5 z-[45] grid h-16 w-16 place-items-center rounded-full bg-brand-700 text-white shadow-lift ring-4 ring-white transition-transform hover:scale-105 sm:bottom-6 sm:right-6 ${
          open ? "max-sm:hidden" : ""
        }`}
      >
        {open ? <X className="h-7 w-7" /> : <MessageCircleQuestion className="h-7 w-7" />}
        {!open && (
          <span className="absolute right-0.5 top-0.5 flex h-4 w-4" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-400 opacity-60" />
            <span className="relative inline-flex h-4 w-4 rounded-full bg-gold-400 ring-2 ring-white" />
          </span>
        )}
      </button>

      {open && (
        <section
          id="tup-chat"
          role="dialog"
          aria-label={`${BOT_NAME} help chat`}
          className="fixed inset-0 z-[70] flex animate-fade-up flex-col bg-white sm:inset-auto sm:bottom-28 sm:right-6 sm:h-[min(640px,calc(100vh-9rem))] sm:w-[400px] sm:rounded-3xl sm:shadow-lift sm:ring-1 sm:ring-stone-200"
        >
          <header className="flex items-center gap-3 bg-brand-700 px-4 py-3.5 text-white sm:rounded-t-3xl">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-gold-400 text-brand-900">
              <Bot className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold leading-tight">{BOT_NAME} · TUP Help Desk</p>
              <p className="text-xs text-brand-100">AI assistant · answers from official TUP info</p>
            </div>
            <button onClick={reset} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15" aria-label="Start a new conversation">
              <RotateCcw className="h-4 w-4" />
            </button>
            <button onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15" aria-label="Close chat">
              <X className="h-5 w-5" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto bg-paper px-4 py-5" aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[88%] ${m.role === "user" ? "" : "space-y-2"}`}>
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-[0.95rem] leading-relaxed ${
                      m.role === "user"
                        ? "rounded-br-md bg-brand-700 text-white"
                        : m.error
                          ? "rounded-bl-md bg-red-50 text-red-900 ring-1 ring-red-200"
                          : "rounded-bl-md bg-white text-ink shadow-card ring-1 ring-stone-200/70"
                    }`}
                  >
                    {m.role === "assistant" ? <Markdown className="chat-md" onNavigate={() => window.innerWidth < 640 && setOpen(false)}>{m.content}</Markdown> : m.content}
                  </div>
                  {m.sources && m.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.sources.map((s) => (
                        <Link
                          key={s.url + s.title}
                          to={s.url}
                          className="max-w-full truncate rounded-full bg-white px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                        >
                          {s.title}
                        </Link>
                      ))}
                    </div>
                  )}
                  {m.messageId && (
                    <div className="flex items-center gap-1 text-xs text-ink-mute">
                      {m.feedback === undefined ? (
                        <>
                          <span>Helpful?</span>
                          <button onClick={() => rate(m, true)} className="rounded p-1 hover:bg-stone-200" aria-label="Helpful">
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => rate(m, false)} className="rounded p-1 hover:bg-stone-200" aria-label="Not helpful">
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <span>Thanks for the feedback!</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start" aria-label={`${BOT_NAME} is typing`}>
                <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 shadow-card ring-1 ring-stone-200/70">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-brand-400" style={{ animationDelay: `${d}ms` }} />
                  ))}
                </div>
              </div>
            )}

            {showSuggestions ? (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-mute">Common questions</p>
                {suggestions!.suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="block w-full rounded-xl bg-white px-3.5 py-2.5 text-left text-sm font-medium text-ink ring-1 ring-stone-200 hover:ring-brand-300"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <form onSubmit={onSubmit} className="border-t border-stone-200 bg-white p-3 sm:rounded-b-3xl">
            <div className="flex items-end gap-2">
              <label htmlFor="chat-input" className="sr-only">
                Type your question
              </label>
              <textarea
                id="chat-input"
                ref={inputRef}
                rows={1}
                maxLength={1000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder="Ask a question…"
                className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-stone-300 px-3.5 py-2.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-40"
                aria-label="Send"
              >
                <SendHorizonal className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 px-1 text-[0.7rem] leading-snug text-ink-mute">
              AI answers can be wrong. For official decisions, confirm with the office concerned. Don't share passwords or personal financial details.
            </p>
          </form>
        </section>
      )}
    </>
  );
}
