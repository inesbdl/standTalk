'use client';

import { useEffect, useMemo, useRef, useState } from "react";
import familyPlanningConfig from "@/config/standtalk.family-planning.json";
import permanencesGironde from "@/config/permanences.gironde.json";

type Speaker = "staff" | "visitor";
type ChatMessage = {
  id: string;
  from: Speaker;
  text: string;
  ts: number;
};

type ConversationThread = {
  id: string;
  createdAt: number;
  updatedAt: number;
  topicHint: string;
  messages: ChatMessage[];
};

type PermanenceSchedule = { weekday: string; time: string };
type PermanenceItem = {
  city: string;
  place: string;
  address?: string;
  schedule?: PermanenceSchedule[];
  notes?: string;
};
type PermanencesConfig = {
  title?: string;
  updatedAt?: string;
  items?: PermanenceItem[];
  contact?: { email?: string; phone?: string };
  email?: { intro?: string; outro?: string; subject?: string };
};

function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function clampText(input: string, maxLen: number) {
  const s = (input ?? "").trim().replace(/\s+/g, " ");
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(0, maxLen - 1)).trimEnd() + "…";
}

function useLocalStorageState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      if (typeof window === "undefined") return initial;
      const raw = window.localStorage.getItem(key);
      if (raw == null) return initial;
      return JSON.parse(raw) as T;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  }, [key, value]);

  return [value, setValue] as const;
}

const FR_STOPWORDS = new Set([
  "le",
  "la",
  "les",
  "un",
  "une",
  "des",
  "du",
  "de",
  "d",
  "et",
  "ou",
  "a",
  "à",
  "au",
  "aux",
  "en",
  "dans",
  "sur",
  "pour",
  "avec",
  "sans",
  "je",
  "tu",
  "il",
  "elle",
  "on",
  "nous",
  "vous",
  "ils",
  "elles",
  "ce",
  "ça",
  "c",
  "qui",
  "que",
  "quoi",
  "dont",
  "est",
  "sont",
  "être",
  "avoir",
  "j",
  "m",
  "s",
  "t",
  "l",
  "y",
  "où",
  "se",
  "me",
  "mon",
  "ma",
  "mes",
  "ton",
  "ta",
  "tes",
  "son",
  "sa",
  "ses",
  "leur",
  "leurs",
  "plus",
  "moins",
  "très",
  "bien",
  "merci",
  "bonjour",
  "svp",
  "s'il",
  "si",
  "oui",
  "non",
]);

function formatDateTime(ts: number) {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function extractKeywords(messages: ChatMessage[]) {
  const text = messages
    .filter((m) => m.from === "visitor")
    .slice(-8)
    .map((m) => m.text)
    .join(" ")
    .toLowerCase();

  const tokens = text
    .replace(/['’]/g, " ")
    .replace(/[^a-zàâçéèêëîïôûùüÿñæœ0-9\s-]/gi, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4)
    .filter((t) => !FR_STOPWORDS.has(t));

  const freq = new Map<string, number>();
  for (const t of tokens) freq.set(t, (freq.get(t) ?? 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([w]) => w);
}

function formatPermanencesEmailBody() {
  const cfg = permanencesGironde as unknown as PermanencesConfig;
  const lines: string[] = [];
  lines.push(String(cfg?.email?.intro ?? "Bonjour,\n\nVoici les permanences :\n"));

  for (const item of cfg?.items ?? []) {
    lines.push(`- ${item.city} — ${item.place}`);
    if (item.address) lines.push(`  ${item.address}`);
    if (Array.isArray(item.schedule) && item.schedule.length) {
      for (const s of item.schedule) lines.push(`  ${s.weekday} : ${s.time}`);
    }
    if (item.notes) lines.push(`  Note : ${item.notes}`);
    lines.push("");
  }

  lines.push(String(cfg?.email?.outro ?? "\nBonne journée."));
  return lines.join("\n");
}

function escapeHtml(s: string) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPermanencesEmailHtml() {
  const cfg = permanencesGironde as unknown as PermanencesConfig;
  const title = String(cfg?.title ?? "Permanences");
  const updatedAt = String(cfg?.updatedAt ?? "");
  const contactEmail = String(cfg?.contact?.email ?? "");
  const contactPhone = String(cfg?.contact?.phone ?? "");

  const cards = (cfg?.items ?? [])
    .map((it) => {
      const schedule = (it.schedule ?? [])
        .map(
          (s) => `
          <tr>
            <td style="padding:10px 12px;border-top:1px solid rgba(0,0,0,0.08);font-weight:700;color:#111827;">
              ${escapeHtml(s.weekday)}
            </td>
            <td style="padding:10px 12px;border-top:1px solid rgba(0,0,0,0.08);color:#111827;">
              ${escapeHtml(s.time)}
            </td>
          </tr>`
        )
        .join("");

      return `
      <div style="margin:14px 0;padding:16px;border:1px solid rgba(0,0,0,0.08);border-radius:18px;background:#ffffff;">
        <div style="font-size:16px;font-weight:800;color:#111827;">
          ${escapeHtml(it.city)} — ${escapeHtml(it.place)}
        </div>
        ${
          it.address
            ? `<div style="margin-top:6px;color:#374151;font-size:13px;">${escapeHtml(it.address)}</div>`
            : ""
        }
        <table style="margin-top:10px;width:100%;border-collapse:separate;border-spacing:0;border:1px solid rgba(0,0,0,0.06);border-radius:14px;overflow:hidden;">
          <tbody>
            ${schedule}
          </tbody>
        </table>
        ${
          it.notes
            ? `<div style="margin-top:10px;padding:10px 12px;border-radius:14px;background:rgba(225,29,72,0.06);color:#374151;font-size:13px;"><strong style="color:#111827;">Info :</strong> ${escapeHtml(it.notes)}</div>`
            : ""
        }
      </div>`;
    })
    .join("");

  const contactBlock =
    contactEmail || contactPhone
      ? `
      <div style="margin-top:14px;padding:14px;border:1px solid rgba(0,0,0,0.08);border-radius:18px;background:#fff;">
        <div style="font-weight:800;color:#111827;margin-bottom:8px;">Contact</div>
        ${
          contactEmail
            ? `<div style="font-size:13px;color:#374151;"><strong style="color:#111827;">E‑mail :</strong> ${escapeHtml(contactEmail)}</div>`
            : ""
        }
        ${
          contactPhone
            ? `<div style="font-size:13px;color:#374151;margin-top:6px;"><strong style="color:#111827;">Téléphone :</strong> ${escapeHtml(contactPhone)}</div>`
            : ""
        }
      </div>`
      : "";

  return `
  <div style="background:#f9fafb;padding:22px 0;">
    <div style="max-width:640px;margin:0 auto;padding:0 16px;">
      <div style="padding:18px;border-radius:22px;background:linear-gradient(135deg,#e11d48,#dc2626);color:white;">
        <div style="font-size:12px;opacity:0.9;font-weight:700;letter-spacing:0.02em;">StandTalk</div>
        <div style="font-size:20px;font-weight:900;line-height:1.2;margin-top:6px;">${escapeHtml(
          title
        )}</div>
        ${
          updatedAt
            ? `<div style="margin-top:6px;font-size:12px;opacity:0.92;">Mise à jour : ${escapeHtml(updatedAt)}</div>`
            : ""
        }
      </div>

      <div style="margin-top:14px;color:#111827;font-size:14px;line-height:1.55;">
        ${escapeHtml(String(cfg?.email?.intro ?? "Bonjour,"))?.replaceAll("\n", "<br/>")}
      </div>

      ${cards}
      ${contactBlock}

      <div style="margin-top:16px;color:#374151;font-size:13px;line-height:1.55;">
        ${escapeHtml(String(cfg?.email?.outro ?? "Bonne journée."))?.replaceAll("\n", "<br/>")}
      </div>

      <div style="margin-top:14px;color:#9ca3af;font-size:11px;">
        Message généré automatiquement.
      </div>
    </div>
  </div>`;
}

async function sendPermanencesEmail(to: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = permanencesGironde as unknown as PermanencesConfig;
  const cleanTo = String(to ?? "").trim();
  if (!cleanTo) return { ok: false, error: "Adresse “Envoyer à” manquante." };

  const subject = String(cfg?.email?.subject ?? "Permanences");
  const body = formatPermanencesEmailBody();
  const html = formatPermanencesEmailHtml();

  const res = await fetch("/api/send-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: cleanTo, subject, text: body, html }),
  }).catch(() => null);

  if (!res) return { ok: false, error: "Impossible de contacter le serveur." };
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) return { ok: false, error: data?.error ?? "Envoi e‑mail impossible." };
  return { ok: true };
}

function Icon({
  name,
  className,
}: {
  name:
    | "spark"
    | "chat"
    | "list"
    | "calendar"
    | "refresh"
    | "mail"
    | "mic"
    | "stop"
    | "trash"
    | "x"
    | "search"
    | "plus"
    | "send"
    | "settings"
    | "bolt";
  className?: string;
}) {
  const cn = className ?? "h-5 w-5";
  switch (name) {
    case "spark":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 2l1.2 5.2L18 9l-4.8 1.8L12 16l-1.2-5.2L6 9l4.8-1.8L12 2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M5 14l.8 3.3L9 18l-3.2 1.2L5 22l-.8-2.8L1 18l3.2-.7L5 14Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M19 13l.7 2.6L22 16l-2.3.8L19 19l-.7-2.2L16 16l2.3-.4L19 13Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "chat":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7 18l-3 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 8h8M8 12h6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "list":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M8 6h13M8 12h13M8 18h13"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "calendar":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7 3v3M17 3v3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M4 8h16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M6 5h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "refresh":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M20 12a8 8 0 1 1-2.3-5.7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M20 4v6h-6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "mail":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M22 8l-10 7L2 8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "mic":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 14a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v4a3 3 0 0 0 3 3Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M19 11a7 7 0 0 1-14 0"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M12 18v3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "stop":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7 7h10v10H7V7Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "trash":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 7h16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M10 11v7M14 11v7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M9 7l1-2h4l1 2"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M7 7l1 14h8l1-14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "x":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "search":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M16.5 16.5 21 21"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "plus":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "send":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3 11.5 21 3l-8.5 18-2.3-7.1L3 11.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M21 3 10.2 13.9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "settings":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M19.4 15a8.6 8.6 0 0 0 .1-2l2-1.2-2-3.5-2.3.6a8.7 8.7 0 0 0-1.6-1l-.3-2.3H11l-.3 2.3a8.7 8.7 0 0 0-1.6 1l-2.3-.6-2 3.5 2 1.2a8.6 8.6 0 0 0 .1 2l-2 1.2 2 3.5 2.3-.6c.5.4 1 .8 1.6 1l.3 2.3h4.1l.3-2.3c.6-.2 1.1-.6 1.6-1l2.3.6 2-3.5-2-1.2Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "bolt":
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M13 2 4 14h7l-1 8 10-14h-7l0-6Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

function useSpeechToText() {
  type SpeechRecognitionLike = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onstart: (() => void) | null;
    onend: (() => void) | null;
    onerror: (() => void) | null;
    onresult: ((event: unknown) => void) | null;
    start: () => void;
    stop: () => void;
  };
  type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

  const [supported] = useState(() => {
    if (typeof window === "undefined") return false;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  });
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const start = () => {
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return;

    const rec = new SR();
    rec.lang = "fr-FR";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);

    rec.onresult = (event: unknown) => {
      const evt = event as {
        resultIndex: number;
        results: Array<
          Array<{ transcript?: string }> & {
            isFinal?: boolean;
          }
        >;
      };
      let interimAcc = "";
      let finalAcc = "";
      for (let i = evt.resultIndex; i < evt.results.length; i++) {
        const r = evt.results[i];
        const txt = String(r?.[0]?.transcript || "");
        if (r?.isFinal) finalAcc += txt;
        else interimAcc += txt;
      }
      if (interimAcc) setInterim(clampText(interimAcc, 280));
      if (finalAcc) {
        setFinalText((prev) => clampText((prev ? prev + " " : "") + finalAcc, 900));
        setInterim("");
      }
    };

    recRef.current = rec;
    rec.start();
  };

  const stop = () => {
    const rec = recRef.current;
    try {
      rec?.stop?.();
    } catch {
      // ignore
    }
    recRef.current = null;
    setListening(false);
  };

  const clear = () => {
    setInterim("");
    setFinalText("");
  };

  return { supported, listening, interim, finalText, start, stop, clear };
}

async function fetchSuggestions(payload: {
  standContext: string;
  styleHints: string[];
  templates: string[];
  topicHint: string;
  lastMessages: { from: Speaker; text: string }[];
}) {
  const res = await fetch("/api/suggestions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Suggestions indisponibles");
  return (await res.json()) as { suggestions: string[]; source: string };
}

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, []);

  useEffect(() => {
    // Follow system theme, without exposing settings UI.
    const root = document.documentElement;
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const apply = () => {
      const isDark = Boolean(media?.matches);
      root.setAttribute("data-theme", isDark ? "dark" : "light");
    };
    apply();
    media?.addEventListener?.("change", apply);
    return () => media?.removeEventListener?.("change", apply);
  }, []);

  const stt = useSpeechToText();
  const permanencesCfg = permanencesGironde as unknown as PermanencesConfig;
  const appVersion = (process.env.NEXT_PUBLIC_APP_VERSION ?? "").trim();

  const [threads, setThreads] = useLocalStorageState<ConversationThread[]>(
    "standtalk.threads.v1",
    []
  );
  const [activeThreadId, setActiveThreadId] = useLocalStorageState<string>(
    "standtalk.activeThreadId.v1",
    ""
  );

  const [composer, setComposer] = useState("");

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsSource, setSuggestionsSource] = useState<string>("");
  const [suggestionsBusy, setSuggestionsBusy] = useState(false);
  const lastSuggestAt = useRef<number>(0);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const [permanencesOpen, setPermanencesOpen] = useState(false);
  const [permanencesEmailBusy, setPermanencesEmailBusy] = useState(false);
  const [permanencesEmailStatus, setPermanencesEmailStatus] = useState<
    "" | "sent" | "error"
  >("");
  const [permanencesEmailError, setPermanencesEmailError] = useState("");
  const [permanencesSendTo, setPermanencesSendTo] = useState("");
  const [threadsOpen, setThreadsOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [threadQuery, setThreadQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const standContext = familyPlanningConfig.standContext;
  const styleHints = familyPlanningConfig.styleGuidelines ?? [];
  const quickReplies = familyPlanningConfig.quickReplies ?? [];
  const templates = familyPlanningConfig.suggestionTemplates ?? [];
  const themes =
    (familyPlanningConfig as unknown as {
      themes?: Array<{ id: string; label: string; suggestions?: string[] }>;
    }).themes ?? [];

  useEffect(() => {
    // Ensure there is always at least one conversation
    if (threads.length) {
      if (!activeThreadId || !threads.some((t) => t.id === activeThreadId)) {
        setActiveThreadId(threads[0].id);
      }
      return;
    }
    const now = Date.now();
    const first: ConversationThread = {
      id: uid(),
      createdAt: now,
      updatedAt: now,
      topicHint: "",
      messages: [],
    };
    setThreads([first]);
    setActiveThreadId(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0],
    [threads, activeThreadId]
  );

  const messages = useMemo(() => activeThread?.messages ?? [], [activeThread]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    // Auto-scroll transcription so it never “pushes” the page height.
    const el = transcriptScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [stt.finalText, stt.interim]);

  const lastMessagesForAI = useMemo(
    () =>
      messages.slice(-10).map((m) => ({
        from: m.from,
        text: clampText(m.text, 220),
      })),
    [messages]
  );

  const updateActiveThread = (updater: (t: ConversationThread) => ConversationThread) => {
    if (!activeThread) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? updater(t) : t)).sort((a, b) => b.updatedAt - a.updatedAt)
    );
  };

  const send = async (from: Speaker, text: string, opts?: { triggerSuggestions?: boolean }) => {
    const clean = clampText(text, 600);
    if (!clean) return;

    const now = Date.now();
    updateActiveThread((t) => ({
      ...t,
      updatedAt: now,
      messages: [...t.messages, { id: uid(), from, text: clean, ts: now }],
    }));
    setComposer("");

    if (opts?.triggerSuggestions === false) return;

    // Anti-spam: suggestions only on message send, max 1 request / 2.5s.
    const suggestNow = Date.now();
    if (suggestNow - lastSuggestAt.current < 2500) return;
    lastSuggestAt.current = suggestNow;

    // Additional cost guard: typically we want suggestions when the VISITOR just spoke/typed.
    if (from !== "visitor") return;

    setSuggestionsBusy(true);
    try {
      const data = await fetchSuggestions({
        standContext,
        styleHints,
        templates,
        topicHint: activeThread?.topicHint ?? "",
        lastMessages: [...lastMessagesForAI, { from, text: clean }].slice(-10),
      });
      setSuggestions(data.suggestions || []);
      setSuggestionsSource(String(data.source || ""));
    } catch {
      setSuggestions([]);
      setSuggestionsSource("error");
    } finally {
      setSuggestionsBusy(false);
    }
  };

  const sendTranscript = () => {
    const t = clampText(stt.finalText || stt.interim, 700);
    if (!t) return;
    void send("staff", t);
    stt.clear();
  };

  const quickStaff = (t: string) => void send("staff", t);

  const refreshSuggestionsFor = async (topicHint: string) => {
    setSuggestionsBusy(true);
    try {
      const data = await fetchSuggestions({
        standContext,
        styleHints,
        templates,
        topicHint,
        lastMessages: lastMessagesForAI,
      });
      setSuggestions(data.suggestions || []);
      setSuggestionsSource(String(data.source || ""));
    } catch {
      setSuggestions([]);
      setSuggestionsSource("error");
    } finally {
      setSuggestionsBusy(false);
    }
  };

  const filteredThreads = useMemo(() => {
    const q = threadQuery.trim().toLowerCase();
    if (!q) return threads.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    return threads
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((t) => {
        const title = (t.topicHint || "").toLowerCase();
        const last = (t.messages[t.messages.length - 1]?.text || "").toLowerCase();
        const kws = extractKeywords(t.messages).join(" ").toLowerCase();
        return title.includes(q) || last.includes(q) || kws.includes(q);
      });
  }, [threads, threadQuery]);

  const newThread = () => {
    const now = Date.now();
    const t: ConversationThread = {
      id: uid(),
      createdAt: now,
      updatedAt: now,
      topicHint: "",
      messages: [],
    };
    setThreads((prev) => [t, ...prev]);
    setActiveThreadId(t.id);
    setSuggestions([]);
    setSuggestionsSource("");
    setThreadsOpen(false);
  };

  const activeTitle = activeThread?.topicHint?.trim()
    ? clampText(activeThread.topicHint, 42)
    : "Conversation";

  if (!hydrated) {
    return (
      <div className="h-[100dvh] overflow-hidden bg-[color:var(--background)] text-[color:var(--foreground)] grid place-items-center">
        <div className="pointer-events-none fixed inset-0 -z-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_-12%,var(--glow-1),transparent_44%),radial-gradient(circle_at_92%_8%,var(--glow-2),transparent_48%),radial-gradient(circle_at_55%_120%,var(--glow-3),transparent_55%)]" />
          <div className="absolute inset-0 opacity-[0.18] [background-image:linear-gradient(to_right,rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:28px_28px]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.0),rgba(0,0,0,0.50))]" />
        </div>

        <div className="w-full max-w-sm px-6">
          <div className="rounded-[28px] border border-[color:var(--border)] bg-[color:var(--surface)]/80 backdrop-blur-2xl p-5 shadow-[0_18px_70px_rgba(0,0,0,0.25)]">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] ring-1 ring-white/10 shadow-[0_18px_60px_rgba(0,0,0,0.25)] flex items-center justify-center shrink-0">
                <Icon name="spark" className="h-5 w-5 text-white/95" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold tracking-tight truncate">
                  StandTalk
                </div>
                <div className="text-xs text-[color:var(--muted)] truncate">Chargement…</div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="h-10 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
              <div className="h-10 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
              <div className="h-10 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] overflow-hidden bg-[color:var(--background)] text-[color:var(--foreground)]">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_-12%,var(--glow-1),transparent_44%),radial-gradient(circle_at_92%_8%,var(--glow-2),transparent_48%),radial-gradient(circle_at_55%_120%,var(--glow-3),transparent_55%)]" />
        <div className="absolute inset-0 opacity-[0.18] [background-image:linear-gradient(to_right,rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.0),rgba(0,0,0,0.50))]" />
      </div>

      <div className="h-[100dvh] min-h-0 grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[360px_1fr_420px]">
        <aside className="hidden lg:flex flex-col min-h-0 border-r border-[color:var(--border)] bg-[color:var(--surface)]/70 backdrop-blur-2xl">
          <div className="px-4 py-4 border-b border-[color:var(--border)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] ring-1 ring-white/10 shadow-[0_18px_60px_rgba(0,0,0,0.28)] flex items-center justify-center shrink-0">
                  <Icon name="spark" className="h-5 w-5 text-white/95" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold tracking-tight truncate">
                    StandTalk
                    <span className="ml-2 text-xs font-semibold text-[color:var(--muted)]">
                      • Planning familial
                    </span>
                  </div>
                  <div className="text-xs text-[color:var(--muted)] truncate">
                    Conversations • suggestions assistées
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={newThread}
                  className="h-10 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] px-3 text-sm font-semibold text-white ring-1 ring-white/10 hover:brightness-110 inline-flex items-center gap-2"
                >
                  <Icon name="plus" className="h-4 w-4" />
                  Nouveau
                </button>
              </div>
            </div>

            <div className="mt-3">
              <button
                onClick={() => setPermanencesOpen(true)}
                className="w-full h-11 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] text-sm font-semibold hover:opacity-95 inline-flex items-center justify-center gap-2"
              >
                <Icon name="calendar" className="h-4 w-4" />
                Permanences
              </button>
            </div>

            <div className="mt-4">
              <div className="relative">
                <Icon
                  name="search"
                  className="h-4 w-4 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  value={threadQuery}
                  onChange={(e) => setThreadQuery(e.target.value)}
                  placeholder="Rechercher une conversation…"
                  className="h-11 w-full rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] pl-10 pr-3 text-sm placeholder:text-[color:var(--muted)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--focus)]"
                />
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-3">
            <div className="flex flex-col gap-2">
              {(filteredThreads.length ? filteredThreads : []).map((t) => {
                const kws = extractKeywords(t.messages);
                const last = t.messages[t.messages.length - 1]?.text ?? "";
                const active = t.id === activeThreadId;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveThreadId(t.id);
                      setSuggestions([]);
                      setSuggestionsSource("");
                    }}
                    className={`group w-full rounded-3xl border px-3 py-3 text-left transition-colors ${
                      active
                        ? "border-[color:var(--accent)]/35 bg-[color:var(--surface-2)]"
                        : "border-[color:var(--border)] bg-[color:var(--surface)]/55 hover:bg-[color:var(--surface-2)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={`h-8 w-8 rounded-2xl grid place-items-center border ${
                              active
                                ? "border-[color:var(--accent)]/35 bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] text-white"
                                : "border-[color:var(--border)] bg-[color:var(--surface-2)] text-[color:var(--foreground)]"
                            }`}
                          >
                            <Icon name="chat" className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">
                              {t.topicHint?.trim() ? clampText(t.topicHint, 34) : "Conversation"}
                            </div>
                            <div className="text-xs text-[color:var(--muted)]">
                              {formatDateTime(t.updatedAt)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="h-6 min-w-6 px-2 rounded-full border border-[color:var(--border)] bg-[color:var(--surface-2)] text-[11px] font-semibold text-[color:var(--muted)] inline-flex items-center justify-center">
                          {t.messages.length}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 text-[11px] text-[color:var(--muted)] truncate">
                      {kws.length ? kws.join(" · ") : "—"}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-[color:var(--foreground)]/90 line-clamp-2">
                      {last ? clampText(last, 80) : "Aucun message"}
                    </div>
                  </button>
                );
              })}

              {!filteredThreads.length ? (
                <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)]/60 p-4 text-sm text-[color:var(--muted)]">
                  Aucun résultat. Essayez un autre mot-clé.
                </div>
              ) : null}
            </div>
          </div>

          <div className="p-3 border-t border-[color:var(--border)]">
            <div className="text-[11px] text-[color:var(--muted)]">
              Les conversations sont seulement stockées en local
            </div>
          </div>
        </aside>

        <main className="flex flex-col min-w-0 min-h-0 overflow-hidden">
          <header className="shrink-0 border-b border-[color:var(--border)] bg-[color:var(--surface)]/70 backdrop-blur-2xl">
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setThreadsOpen(true)}
                  className="lg:hidden h-10 w-10 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] hover:opacity-95 grid place-items-center"
                  aria-label="Conversations"
                >
                  <Icon name="list" className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{activeTitle}</div>
                  <div className="text-xs text-[color:var(--muted)] truncate">
                    {messages.length ? `${messages.length} messages` : "Aucun message"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {appVersion ? (
                  <div className="hidden sm:inline-flex h-10 items-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] px-3 text-xs font-semibold text-[color:var(--muted)]">
                    v{appVersion}
                  </div>
                ) : null}
                <button
                  onClick={() => setAssistOpen(true)}
                  className="xl:hidden h-10 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] px-3 text-sm font-semibold hover:opacity-95 inline-flex items-center gap-2"
                >
                  <Icon name="bolt" className="h-4 w-4" />
                  <span className="hidden sm:inline">Assistance</span>
                </button>
                <button
                  onClick={() => setPermanencesOpen(true)}
                  className="lg:hidden h-10 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-2)] px-3 text-sm font-semibold hover:opacity-95 inline-flex items-center gap-2"
                >
                  <Icon name="calendar" className="h-4 w-4" />
                  <span className="hidden sm:inline">Permanences</span>
                </button>
              </div>
            </div>
          </header>

          <section className="flex-1 min-h-0 overflow-hidden">
            <div className="h-full min-h-0 flex flex-col">
              <div className="px-4 md:px-6 pt-4">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[color:var(--muted)]">
                    Thématique (pour les suggestions)
                  </span>
                  <div className="relative">
                    <select
                      value={activeThread?.topicHint ?? ""}
                      onChange={(e) => {
                        const v = String(e.target.value || "");
                        if (!activeThread) return;
                        updateActiveThread((t) => ({
                          ...t,
                          updatedAt: Date.now(),
                          topicHint: v,
                        }));
                        setSuggestions([]);
                        setSuggestionsSource("");
                        void refreshSuggestionsFor(v);
                      }}
                      className="h-11 w-full appearance-none rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)]/60 px-3 pr-10 text-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--focus)]"
                    >
                      <option value="">Choisir…</option>
                      {themes.map((th) => (
                        <option key={th.id} value={th.id}>
                          {th.label}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)]">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path
                          d="M6 9l6 6 6-6"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                </label>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-6 py-4">
                <div className="flex flex-col gap-3 pb-8">
                  {messages.length ? (
                    messages.map((m) => {
                      const isVisitor = m.from === "visitor";
                      return (
                        <div
                          key={m.id}
                          className={`flex items-end gap-3 ${
                            isVisitor ? "justify-start" : "justify-end"
                          }`}
                        >
                          {isVisitor ? (
                            <div className="h-9 w-9 rounded-2xl bg-[color:var(--surface-2)] border border-[color:var(--border)] grid place-items-center text-xs font-bold">
                              V
                            </div>
                          ) : null}

                          <div
                            className={`max-w-[92%] sm:max-w-[78%] rounded-[24px] px-4 py-3 border shadow-sm ${
                              isVisitor
                                ? "bg-[color:var(--surface)]/65 border-[color:var(--border)]"
                                : "bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] border-transparent"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className={`text-[11px] font-semibold ${
                                isVisitor ? "text-[color:var(--muted)]" : "text-white/90"
                              }`}>
                                {isVisitor ? "Visiteur(e)" : "Équipe PF"}
                              </div>
                              <div className={`text-[11px] ${
                                isVisitor ? "text-[color:var(--muted)]" : "text-white/80"
                              }`}>
                                {formatDateTime(m.ts)}
                              </div>
                            </div>
                            <div className={`mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed ${
                              isVisitor ? "text-[color:var(--foreground)] font-medium" : "text-white font-semibold"
                            }`}>
                              {m.text}
                            </div>
                          </div>

                          {!isVisitor ? (
                            <div className="h-9 w-9 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] border border-white/10 grid place-items-center text-xs font-bold text-white">
                              E
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--surface)]/60 p-4 text-sm text-[color:var(--muted)]">
                      Démarre la discussion: le visiteur tape, l’équipe peut parler (micro) ou
                      cliquer une suggestion.
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              <div className="shrink-0 px-4 md:px-6 pb-5">
                <div className="rounded-[28px] border border-[color:var(--border)] bg-[color:var(--surface)]/70 backdrop-blur-2xl shadow-[0_18px_70px_rgba(0,0,0,0.25)] p-3 ring-1 ring-black/5">
                  <div className="flex flex-col gap-3 overflow-hidden">
                    <div className="flex-1 min-w-0">
                      <textarea
                        value={composer}
                        onChange={(e) => setComposer(e.target.value)}
                        className="w-full min-h-[54px] max-h-[140px] rounded-[22px] border border-[color:var(--border)] bg-[color:var(--surface-2)] px-4 py-3 text-[15px] font-semibold placeholder:text-[color:var(--muted)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--focus)]"
                        placeholder="Écrire un message…"
                      />
                    </div>

                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        onClick={() => void send("visitor", composer)}
                        className="h-12 rounded-[20px] border border-[color:var(--border)] bg-[color:var(--surface-2)] font-semibold text-sm shadow-sm hover:opacity-95 inline-flex items-center justify-center gap-3 px-4"
                        disabled={!composer.trim()}
                      >
                        <span className="h-8 w-8 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] grid place-items-center text-xs font-bold">
                          V
                        </span>
                        <span className="flex flex-col items-start leading-tight">
                          <span className="text-sm font-semibold">Envoyer visiteur(e)</span>
                        </span>
                        <span className="ml-auto h-8 w-8 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface)] grid place-items-center">
                          <Icon name="send" className="h-4 w-4" />
                        </span>
                      </button>
                      <button
                        onClick={() => void send("staff", composer)}
                        className="h-12 rounded-[20px] bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] text-white font-semibold text-sm shadow-sm hover:brightness-110 inline-flex items-center justify-center gap-3 px-4 ring-1 ring-white/10"
                        disabled={!composer.trim()}
                      >
                        <span className="h-8 w-8 rounded-2xl border border-white/10 bg-white/10 grid place-items-center text-xs font-bold">
                          E
                        </span>
                        <span className="flex flex-col items-start leading-tight">
                          <span className="text-sm font-semibold">Envoyer équipe PF</span>
                        </span>
                        <span className="ml-auto h-8 w-8 rounded-2xl bg-white/10 border border-white/10 grid place-items-center">
                          <Icon name="send" className="h-4 w-4" />
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
                    <button
                      onClick={() =>
                        quickStaff(quickReplies[0] ?? "Pouvez-vous répéter, s’il vous plaît ?")
                      }
                      className="shrink-0 h-9 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Répéter
                    </button>
                    <button
                      onClick={() =>
                        quickStaff(
                          quickReplies[1] ?? "Je n’ai pas bien compris. Pouvez-vous reformuler ?"
                        )
                      }
                      className="shrink-0 h-9 rounded-full border border-white/10 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      Reformuler
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <aside className="hidden xl:flex flex-col min-h-0 border-l border-white/10 bg-white/5 backdrop-blur-2xl">
          <div className="px-4 py-4 border-b border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-white/90 inline-flex items-center gap-2">
                <Icon name="bolt" className="h-4 w-4 text-white/75" />
                Assistance
              </div>
              <div className="text-xs text-white/55">
                {suggestionsSource ? `source: ${suggestionsSource}` : "—"}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-4">
            <div className="rounded-[28px] border border-white/10 bg-black/25 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white/90 inline-flex items-center gap-2">
                  <Icon name="spark" className="h-4 w-4 text-white/75" />
                  Suggestions
                </div>
                <button
                  onClick={async () => {
                    setSuggestionsBusy(true);
                    try {
                      const data = await fetchSuggestions({
                        standContext,
                        styleHints,
                        templates,
                        topicHint: activeThread?.topicHint ?? "",
                        lastMessages: lastMessagesForAI,
                      });
                      setSuggestions(data.suggestions || []);
                      setSuggestionsSource(String(data.source || ""));
                    } catch {
                      setSuggestions([]);
                      setSuggestionsSource("error");
                    } finally {
                      setSuggestionsBusy(false);
                    }
                  }}
                  className="h-10 rounded-2xl border border-white/10 bg-white/5 px-3 text-sm font-semibold text-white hover:bg-white/10 inline-flex items-center gap-2"
                  disabled={suggestionsBusy}
                >
                  <Icon name="refresh" className="h-4 w-4" />
                  {suggestionsBusy ? "…" : "Rafraîchir"}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2">
                {(suggestions.length ? suggestions : ["—"]).map((s, idx) => (
                  <button
                    key={`${idx}-${s}`}
                    onClick={() => s !== "—" && void send("staff", s)}
                    className="rounded-[22px] border border-white/10 bg-white/5 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60 transition-colors"
                    disabled={s === "—"}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-[28px] border border-white/10 bg-black/25 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-white/90 inline-flex items-center gap-2">
                  <Icon name="mic" className="h-4 w-4 text-white/75" />
                  Transcription
                </div>
                {stt.supported ? (
                  stt.listening ? (
                    <button
                      onClick={stt.stop}
                      className="h-10 rounded-2xl bg-[#ef4444] px-3 text-sm font-semibold text-white hover:brightness-110 inline-flex items-center gap-2"
                    >
                      <Icon name="stop" className="h-4 w-4" />
                      Stop
                    </button>
                  ) : (
                    <button
                      onClick={stt.start}
                      className="h-10 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] px-3 text-sm font-semibold text-white hover:brightness-110 inline-flex items-center gap-2"
                    >
                      <Icon name="mic" className="h-4 w-4" />
                      Démarrer
                    </button>
                  )
                ) : (
                  <div className="text-xs text-white/55">Non supporté</div>
                )}
              </div>

              <div
                ref={transcriptScrollRef}
                className="mt-3 rounded-[22px] border border-white/10 bg-black/30 p-4 max-h-[38vh] overflow-y-auto"
              >
                <div className="text-[11px] font-semibold text-white/55">En direct</div>
                <div className="mt-2 text-[18px] leading-snug font-semibold text-white/95">
                  {stt.finalText ? stt.finalText : "—"}
                  {stt.interim ? (
                    <span className="ml-2 text-white/55 font-medium">{stt.interim}</span>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onClick={sendTranscript}
                  className="h-11 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] text-white font-semibold text-sm hover:brightness-110"
                  disabled={!stt.finalText && !stt.interim}
                >
                  Envoyer
                </button>
                <button
                  onClick={stt.clear}
                  className="h-11 rounded-2xl border border-white/10 bg-white/5 font-semibold text-sm hover:bg-white/10"
                >
                  Effacer
                </button>
              </div>
            </div>
          </div>

          <footer className="shrink-0 border-t border-white/10 px-4 py-3 text-[11px] text-white/55">
            Les suggestions sont mockées donc ne seront pas forcément adaptées spécifiquement à la conversation
          </footer>
        </aside>
      </div>

      {permanencesOpen ? (
        <div className="fixed inset-0 z-50">
          <button
            aria-label="Fermer"
            onClick={() => setPermanencesOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-2xl rounded-t-[28px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="px-4 pt-3 pb-2">
              <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--border)]" />
              <div className="mt-3 flex items-start justify-between gap-3">
                <div className="flex flex-col">
                  <div className="text-lg font-semibold">
                    {String(permanencesCfg?.title ?? "Permanences")}
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    Mise à jour : {String(permanencesCfg?.updatedAt ?? "—")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      setPermanencesEmailBusy(true);
                      setPermanencesEmailStatus("");
                      setPermanencesEmailError("");
                      try {
                        const out = await sendPermanencesEmail(permanencesSendTo);
                        if (out.ok) setPermanencesEmailStatus("sent");
                        else {
                          setPermanencesEmailStatus("error");
                          setPermanencesEmailError(out.error);
                        }
                      } finally {
                        setPermanencesEmailBusy(false);
                      }
                    }}
                    className="h-10 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] px-3 text-sm font-semibold text-white shadow-sm ring-1 ring-black/10 disabled:opacity-60 whitespace-nowrap"
                    disabled={permanencesEmailBusy}
                  >
                    <span className="inline sm:hidden">
                      {permanencesEmailBusy ? "Envoi…" : "Envoyer"}
                    </span>
                    <span className="hidden sm:inline">
                      {permanencesEmailBusy ? "Envoi…" : "Envoyer par e‑mail"}
                    </span>
                  </button>
                  <button
                    onClick={() => setPermanencesOpen(false)}
                    className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm font-semibold"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-[70vh] overflow-auto px-4 pb-5">
              <div className="mt-3 grid grid-cols-1 gap-3">
                <div className="rounded-3xl border border-[var(--border)] bg-[linear-gradient(135deg,rgba(225,29,72,0.10),rgba(220,38,38,0.06))] p-4">
                  <div className="text-sm font-semibold">Contact</div>
                  <div className="mt-2 grid grid-cols-1 gap-2">
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                      <div className="text-xs font-semibold text-[var(--muted)]">E‑mail</div>
                      <div className="mt-0.5 text-sm font-semibold break-words">
                        {String(permanencesCfg?.contact?.email ?? "À compléter")}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                      <div className="text-xs font-semibold text-[var(--muted)]">Téléphone</div>
                      <div className="mt-0.5 text-sm font-semibold">
                        {String(permanencesCfg?.contact?.phone ?? "À compléter")}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-[var(--muted)]">Envoyer à</span>
                      <input
                        value={permanencesSendTo}
                        onChange={(e) => setPermanencesSendTo(e.target.value)}
                        placeholder="email@exemple.com"
                        className="h-11 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold"
                        inputMode="email"
                        autoComplete="email"
                      />
                    </label>
                    <div className="mt-2 text-xs text-[var(--muted)]">
                      Enverra les permanences à cette adresse, sans ouvrir le client mail.
                    </div>
                  </div>
                  {permanencesEmailStatus === "sent" ? (
                    <div className="mt-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
                      <span className="font-semibold">Envoyé.</span>{" "}
                      <span className="text-[var(--muted)]">L’e‑mail a été envoyé sans ouvrir le client mail.</span>
                    </div>
                  ) : null}
                  {permanencesEmailStatus === "error" ? (
                    <div className="mt-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
                      <span className="font-semibold">Erreur.</span>{" "}
                      <span className="text-[var(--muted)]">{permanencesEmailError || "Envoi impossible."}</span>
                    </div>
                  ) : null}
                </div>

                {(permanencesCfg?.items ?? []).map((it, idx) => (
                  <div
                    key={`${idx}-${it.city}`}
                    className="rounded-3xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-base font-semibold">
                            {it.city} — {it.place}
                          </div>
                          <div className="text-sm text-[var(--muted)]">{it.address}</div>
                        </div>
                        <div className="shrink-0 h-10 w-10 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] text-white grid place-items-center ring-1 ring-black/10">
                          <Icon name="calendar" className="h-4 w-4" />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(it.schedule ?? []).map((s, i) => (
                        <div
                          key={`${i}-${s.weekday}`}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold">{s.weekday}</div>
                            <div className="text-xs font-semibold text-[var(--muted)]">Horaires</div>
                          </div>
                          <div className="mt-1 text-base font-semibold">{s.time}</div>
                        </div>
                      ))}
                    </div>
                    {it.notes ? (
                      <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm">
                        <span className="font-semibold">Info</span>{" "}
                        <span className="text-[var(--muted)]">{it.notes}</span>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {threadsOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Fermer"
            onClick={() => setThreadsOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-2xl rounded-t-[28px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="px-4 pt-3 pb-2">
              <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--border)]" />
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="text-lg font-semibold">Conversations</div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={newThread}
                    className="h-10 rounded-2xl bg-[linear-gradient(135deg,var(--accent-2),var(--accent))] px-3 text-sm font-semibold text-white shadow-sm ring-1 ring-black/10"
                  >
                    Nouvelle
                  </button>
                  <button
                    onClick={() => setThreadsOpen(false)}
                    className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3 text-sm font-semibold"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-[70vh] overflow-auto px-4 pb-5">
              <div className="mt-3 flex flex-col gap-2">
                {filteredThreads
                  .map((t) => {
                    const kws = extractKeywords(t.messages);
                    const last = t.messages[t.messages.length - 1]?.text ?? "";
                    const active = t.id === activeThreadId;
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          setActiveThreadId(t.id);
                          setSuggestions([]);
                          setSuggestionsSource("");
                          setThreadsOpen(false);
                        }}
                        className={`w-full rounded-[22px] border px-3 py-3 text-left shadow-sm ${
                          active
                            ? "border-[var(--accent)] bg-[var(--surface)]"
                            : "border-[var(--border)] bg-[var(--surface)]/85"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-col">
                            <div className="text-sm font-semibold">
                              {t.topicHint?.trim()
                                ? clampText(t.topicHint, 32)
                                : "Conversation"}
                            </div>
                            <div className="text-xs text-[var(--muted)]">
                              {formatDateTime(t.updatedAt)}
                            </div>
                          </div>
                          <div className="text-xs text-[var(--muted)]">{t.messages.length}</div>
                        </div>
                        <div className="mt-2 text-xs text-[var(--muted)]">
                          {kws.length ? kws.join(" · ") : "—"}
                        </div>
                        <div className="mt-2 text-sm font-semibold">
                          {last ? clampText(last, 56) : "Aucun message"}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {assistOpen ? (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            aria-label="Fermer"
            onClick={() => setAssistOpen(false)}
            className="absolute inset-0 bg-black/45"
          />
          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-2xl rounded-t-[28px] border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="px-4 pt-3 pb-2">
              <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--border)]" />
              <div className="mt-3 flex items-start justify-between gap-3">
                <div className="flex flex-col">
                  <div className="text-lg font-semibold inline-flex items-center gap-2">
                    <Icon name="bolt" className="h-5 w-5" />
                    Assistance
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    {suggestionsSource ? `source: ${suggestionsSource}` : "—"}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAssistOpen(false)}
                    className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/80 px-3 text-sm font-semibold"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>

            <div className="max-h-[75vh] overflow-auto px-4 pb-5">
              <div className="mt-3 grid grid-cols-1 gap-3">
                <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold inline-flex items-center gap-2">
                      <Icon name="spark" className="h-4 w-4" />
                      Suggestions
                    </div>
                    <button
                      onClick={async () => {
                        setSuggestionsBusy(true);
                        try {
                          const data = await fetchSuggestions({
                            standContext,
                            styleHints,
                            templates,
                            topicHint: activeThread?.topicHint ?? "",
                            lastMessages: lastMessagesForAI,
                          });
                          setSuggestions(data.suggestions || []);
                          setSuggestionsSource(String(data.source || ""));
                        } catch {
                          setSuggestions([]);
                          setSuggestionsSource("error");
                        } finally {
                          setSuggestionsBusy(false);
                        }
                      }}
                      className="h-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold inline-flex items-center gap-2"
                      disabled={suggestionsBusy}
                    >
                      <Icon name="refresh" className="h-4 w-4" />
                      {suggestionsBusy ? "…" : "Rafraîchir"}
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(suggestions.length ? suggestions : ["—"]).map((s, idx) => (
                      <button
                        key={`${idx}-${s}`}
                        onClick={() => s !== "—" && void send("staff", s)}
                        className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-base font-semibold disabled:opacity-60"
                        disabled={s === "—"}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold inline-flex items-center gap-2">
                      <Icon name="mic" className="h-4 w-4" />
                      Transcription
                    </div>
                    {stt.supported ? (
                      stt.listening ? (
                        <button
                          onClick={stt.stop}
                          className="h-10 rounded-2xl bg-[var(--danger)] px-3 text-sm font-semibold text-white inline-flex items-center gap-2"
                        >
                          <Icon name="stop" className="h-4 w-4" />
                          Stop
                        </button>
                      ) : (
                        <button
                          onClick={stt.start}
                          className="h-10 rounded-2xl bg-[var(--accent)] px-3 text-sm font-semibold text-white inline-flex items-center gap-2"
                        >
                          <Icon name="mic" className="h-4 w-4" />
                          Démarrer
                        </button>
                      )
                    ) : (
                      <div className="text-xs text-[var(--muted)]">Micro non supporté</div>
                    )}
                  </div>

                  <div
                    ref={transcriptScrollRef}
                    className="mt-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 max-h-[38vh] overflow-y-auto"
                  >
                    <div className="text-xs font-semibold text-[var(--muted)]">En direct</div>
                    <div className="mt-2 text-xl leading-snug font-semibold">
                      {stt.finalText ? stt.finalText : "—"}
                      {stt.interim ? (
                        <span className="ml-2 text-[var(--muted)] font-medium">
                          {stt.interim}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={sendTranscript}
                      className="h-11 rounded-2xl bg-[var(--accent)] text-white font-semibold"
                      disabled={!stt.finalText && !stt.interim}
                    >
                      Envoyer
                    </button>
                    <button
                      onClick={stt.clear}
                      className="h-11 rounded-2xl border border-[var(--border)] bg-[var(--surface)] font-semibold"
                    >
                      Effacer
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
