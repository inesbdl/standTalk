import { getCached, makeCacheKey, setCached } from "@/lib/suggestionCache";
import familyPlanningConfig from "@/config/standtalk.family-planning.json";

export const runtime = "nodejs";

type Body = {
  standContext?: string;
  styleHints?: string[];
  topicHint?: string;
  templates?: string[];
  lastMessages?: Array<{
    from: "staff" | "visitor";
    text: string;
  }>;
};

type SuggestionResponse = {
  suggestions: string[];
  source: "mock" | "cache";
};

type FamilyPlanningConfig = {
  suggestionTemplates?: string[];
  themes?: Array<{ id: string; label?: string; suggestions?: string[] }>;
};

function clampText(input: string, maxLen: number) {
  const s = (input ?? "").trim().replace(/\s+/g, " ");
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(0, maxLen - 1)).trimEnd() + "…";
}

function summarizeForAI({
  standContext,
  topicHint,
  lastMessages,
}: Required<Pick<Body, "standContext" | "topicHint" | "lastMessages">>) {
  const ctx = clampText(standContext || "stand associatif", 120);
  const topic = clampText(topicHint || "", 120);
  const lines = (lastMessages || [])
    .slice(-10)
    .map((m) => {
      const who = m.from === "visitor" ? "visiteur" : "équipe";
      return `${who}: ${clampText(m.text, 140)}`;
    })
    .filter(Boolean);

  const conversation = lines.length ? lines.join(" | ") : "—";
  const base = `contexte: ${ctx}${
    topic ? `, sujet: ${topic}` : ""
  }, échanges récents: ${conversation}`;

  return clampText(base, 650);
}

function mockSuggestions(summary: string): string[] {
  // Very simple heuristic; stays short + actionable for stands.
  const s = summary.toLowerCase();
  const isCost =
    s.includes("prix") ||
    s.includes("coût") ||
    s.includes("tarif") ||
    s.includes("gratuit");
  const isWhere =
    s.includes("où") || s.includes("adresse") || s.includes("horaires");
  const isEligibility =
    s.includes("droit") || s.includes("éligible") || s.includes("conditions");

  const base = [
    "D’accord. Pouvez-vous préciser votre besoin en une phrase ?",
    "Je peux vous expliquer les options, puis vous dire où et comment accéder au service.",
    "Souhaitez-vous une réponse rapide maintenant, ou une brochure / lien à emporter ?",
  ];
  if (isCost)
    base.unshift("Côté coût : cela dépend, mais je peux vous donner une estimation et les aides possibles.");
  if (isWhere)
    base.unshift("Je peux vous indiquer l’adresse, les horaires, et comment prendre rendez-vous.");
  if (isEligibility)
    base.unshift("Je peux vérifier avec vous les conditions d’accès (âge, situation, documents).");

  // Return 3–5
  return base.slice(0, 5);
}

function mockFromTemplatesOrHeuristic(summary: string, templates: string[]) {
  const cleaned = templates
    .filter((x) => typeof x === "string")
    .map((x) => clampText(String(x), 120))
    .filter(Boolean);

  if (cleaned.length >= 3) return cleaned.slice(0, 5);
  return mockSuggestions(summary);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Body;
  const standContext = clampText(body.standContext || "", 180);
  const topicHint = clampText(body.topicHint || "", 180);
  const lastMessages = Array.isArray(body.lastMessages) ? body.lastMessages : [];
  const styleHints = Array.isArray(body.styleHints)
    ? body.styleHints.filter((x) => typeof x === "string").map((x) => clampText(x, 120))
    : [];
  const templates = Array.isArray(body.templates)
    ? body.templates.filter((x) => typeof x === "string").map((x) => clampText(x, 140))
    : [];

  const summary = summarizeForAI({
    standContext,
    topicHint,
    lastMessages,
  });

  const cacheKey = makeCacheKey({
    v: 2,
    standContext,
    topicHint,
    summary,
    styleHints,
    templates,
  });

  const cached = getCached<SuggestionResponse>(cacheKey);
  if (cached?.suggestions?.length) {
    return Response.json(
      { suggestions: cached.suggestions, source: "cache" } satisfies SuggestionResponse,
      { status: 200 }
    );
  }

  const ttlMs = 2 * 60 * 1000;

  const cfg = familyPlanningConfig as unknown as FamilyPlanningConfig;

  const themeSuggestions = (cfg.themes ?? []).find((t) => t.id === topicHint)?.suggestions ?? [];
  const fromTheme = themeSuggestions
    .filter((x) => typeof x === "string")
    .map((x) => clampText(String(x), 140))
    .filter(Boolean)
    .slice(0, 5);

  const fallbackTemplates =
    templates.length ? templates : (cfg.suggestionTemplates ?? []);

  const out: SuggestionResponse = {
    suggestions: fromTheme.length ? fromTheme : mockFromTemplatesOrHeuristic(summary, fallbackTemplates),
    source: "mock",
  };
  setCached(cacheKey, out, ttlMs);
  return Response.json(out, { status: 200 });
}

