"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CrossIcon, MessageIcon, SendIcon } from "@/components/Icons";
import { askChat } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { features } from "@/lib/features";
import { useI18n } from "@/lib/i18n";
import { useCourses } from "@/lib/use-courses";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  at: number;
  failed?: boolean;
}

const MAX_MESSAGES = 40;
const storageKey = (uid: string) => `plugstudy:chat:${uid}`;

const SHOWN_ON = /^\/(accueil|cours|planning|suivi|profil)(\/|$)/;
/** Pas de chatbot pendant la séance et le quiz : l'étudiant y travaille seul. */
const HIDDEN_ON = /\/(seance|quiz)$/;

function load(uid: string): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ChatMessage => !!item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string")
      .slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

function save(uid: string, messages: ChatMessage[]) {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(messages.slice(-MAX_MESSAGES)));
  } catch {
    // stockage plein ou refusé : la conversation reste seulement en mémoire
  }
}

/**
 * Chatbot flottant (en bas à droite des pages connectées) : l'étudiant pose n'importe quelle question et l'IA répond avec ses
 * connaissances générales (backend `POST /chat`). La conversation est gardée sur l'appareil.
 */
export function Chatbot() {
  const pathname = usePathname() ?? "";
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const { courses } = useCourses(user?.uid);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const uid = user?.uid;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages(uid ? load(uid) : []);
  }, [uid]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, busy, open]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!features.assistant || !user || !SHOWN_ON.test(pathname) || HIDDEN_ON.test(pathname)) return null;

  const courseId = /^\/cours\/([^/]+)/.exec(pathname)?.[1];
  const courseName = courseId && courseId !== "ajouter" ? courses.find((course) => course.id === courseId)?.name : undefined;
  const suggestions = [
    t("Explique-moi la récursivité simplement"),
    t("Comment bien réviser avant un examen ?"),
    t("Aide-moi à comprendre les probabilités"),
  ];

  function commit(next: ChatMessage[]) {
    setMessages(next);
    if (uid) save(uid, next);
  }

  async function send(question: string) {
    const clean = question.trim();
    if (!clean || busy || !uid) return;
    const history = messages.filter((message) => !message.failed).map(({ role, text: body }) => ({ role, text: body }));
    const asked = [...messages, { role: "user" as const, text: clean, at: Date.now() }];
    commit(asked);
    setText("");
    setBusy(true);
    try {
      const answer = await askChat(clean, history, courseName, lang);
      commit([
        ...asked,
        answer
          ? { role: "assistant", text: answer, at: Date.now() }
          : { role: "assistant", text: t("L’assistant n’est pas disponible pour le moment. Réessaie dans un instant."), at: Date.now(), failed: true },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(text);
  }

  return (
    <>
      {open ? null : (
        <button
          type="button"
          aria-label={t("Ouvrir l’assistant")}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="fixed bottom-[88px] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-lg transition hover:-translate-y-0.5 hover:bg-accent-hover md:bottom-6 md:right-6 motion-reduce:transition-none"
        >
          <MessageIcon size={26} />
        </button>
      )}

      {open ? (
        <div
          role="dialog"
          aria-label={t("Assistant PlugStudy")}
          className="fixed inset-0 z-50 flex flex-col bg-page md:inset-auto md:bottom-6 md:right-6 md:h-[600px] md:max-h-[calc(100dvh-3rem)] md:w-[400px] md:overflow-hidden md:rounded-2xl md:border md:border-line md:shadow-2xl"
        >
          <header className="flex items-center gap-3 bg-deep px-4 py-3 text-on-accent">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-on-accent text-deep">
              <MessageIcon size={22} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="font-display text-base font-bold leading-tight">{t("Assistant PlugStudy")}</h2>
              <p className="text-[13px] opacity-80">{t("Disponible 24h/24")}</p>
            </div>
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={() => commit([])}
                className="min-h-11 rounded-full px-3 text-sm font-semibold hover:opacity-80"
              >
                {t("Nouvelle conversation")}
              </button>
            ) : null}
            <button
              type="button"
              aria-label={t("Fermer l’assistant")}
              onClick={() => setOpen(false)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:opacity-80"
            >
              <CrossIcon />
            </button>
          </header>

          <div role="log" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <>
                <p className="rounded-2xl bg-pale px-4 py-3 text-[15px] leading-relaxed text-pale2">
                  {t("Pose-moi n’importe quelle question sur tes études : je t’explique simplement.")}
                </p>
                <div className="flex flex-col gap-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={busy}
                      onClick={() => void send(suggestion)}
                      className="min-h-11 rounded-2xl border-[1.5px] border-accent bg-card px-4 py-2 text-left text-[15px] font-semibold text-pale2 hover:bg-pale disabled:opacity-60"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {messages.map((message, index) =>
              message.role === "user" ? (
                <p
                  key={index}
                  className="max-w-[85%] self-end whitespace-pre-wrap rounded-[18px_18px_4px_18px] bg-accent px-3.5 py-2.5 text-[15px] font-medium leading-snug text-on-accent"
                >
                  {message.text}
                </p>
              ) : (
                <p
                  key={index}
                  className={`max-w-[92%] self-start whitespace-pre-wrap rounded-[18px_18px_18px_4px] border bg-card px-3.5 py-3 text-[15px] leading-relaxed ${
                    message.failed ? "border-danger text-danger" : "border-line text-ink"
                  }`}
                >
                  {message.text}
                </p>
              )
            )}

            {busy ? (
              <p role="status" className="self-start rounded-[18px_18px_18px_4px] border border-line bg-card px-3.5 py-3 text-[15px] text-muted">
                {t("L’assistant réfléchit…")}
              </p>
            ) : null}
            <div ref={end} />
          </div>

          <p className="px-4 pb-1 text-center text-xs text-muted">{t("L’IA peut se tromper : vérifie avec ton cours.")}</p>

          <form onSubmit={onSubmit} className="flex items-center gap-2.5 border-t border-line bg-card px-4 pb-4 pt-2.5">
            <input
              ref={input}
              type="text"
              aria-label={t("Ta question")}
              placeholder={t("Pose ta question")}
              autoComplete="off"
              maxLength={500}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="h-12 min-w-0 flex-1 rounded-3xl border border-field bg-page px-[18px] text-[15px] text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              aria-label={t("Envoyer")}
              disabled={busy || text.trim().length < 2}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:bg-pale disabled:text-muted"
            >
              <SendIcon />
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}
