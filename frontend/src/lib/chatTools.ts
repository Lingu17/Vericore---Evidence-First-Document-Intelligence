// Pure helpers behind the everyday workspace tools: copy, export, recall, highlight, saved conversations.
// Type-only imports keep this file runnable under `node --test` without a bundler.
import type { ChatMessage, DocumentItem, SourceEvidence } from "../types/index.ts";

const STOPWORDS = new Set(
  ("the and for are was were what when where which who how does did can could should would will " +
    "with from that this these those into about each per any all our your their there have has had " +
    "not but you employee employees policy version").split(" "),
);

/** Words worth highlighting in a passage: three or more characters, numbers kept, filler words dropped. */
export function queryTerms(question: string): string[] {
  const words = question.toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) ?? [];
  return [...new Set(words.filter((w) => (w.length >= 3 || /\d/.test(w)) && !STOPWORDS.has(w)))];
}

export interface TextPart {
  text: string;
  hit: boolean;
}

/** Split text into plain and highlighted runs (case-insensitive, whole-word starts). */
export function highlightParts(text: string, terms: string[]): TextPart[] {
  if (!text || terms.length === 0) return [{ text, hit: false }];
  const escaped = [...terms].sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`\\b(${escaped.join("|")})`, "gi");
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), hit: false });
    parts.push({ text: match[0], hit: true });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts.length ? parts : [{ text, hit: false }];
}

/** A short reference to paste into an email or ticket. */
export function citation(src: SourceEvidence): string {
  return `${src.filename}, page ${src.page}${src.section ? `, section "${src.section}"` : ""}`;
}

/** The answer as shown on screen (only supported claims), with numbered references to its sources. */
export function answerText(message: ChatMessage): string {
  const sources = message.sources ?? [];
  const number = new Map(sources.map((s, i) => [s.chunk_id, i + 1]));
  const supported = (message.claims ?? []).filter((c) => c.status === "supported");
  const body = supported.length
    ? supported
        .map((c) => {
          const refs = c.source_ids.map((id) => number.get(id)).filter((n): n is number => n !== undefined);
          return refs.length ? `${c.text} [${refs.join(", ")}]` : c.text;
        })
        .join("\n")
    : message.content;
  if (!sources.length) return body;
  return `${body}\n\nSources:\n${sources.map((s, i) => `[${i + 1}] ${citation(s)}`).join("\n")}`;
}

/** The whole conversation as Markdown: questions, verified answers, conflicts and quoted sources. */
export function conversationMarkdown(messages: ChatMessage[], exportedAt: Date = new Date()): string {
  const lines = [`# Vericore conversation`, ``, `Exported ${exportedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`, ``];
  for (const m of messages) {
    if (m.role === "user") {
      lines.push(`## Q: ${m.content}`, ``);
      continue;
    }
    if (m.status === "not_found") {
      lines.push(`> ${m.content}`, ``);
      continue;
    }
    lines.push(answerText(m).split("\n\nSources:")[0], ``);
    if (m.confidence) lines.push(`Confidence: ${m.confidence}`, ``);
    for (const c of m.potential_conflicts ?? []) lines.push(`**Potential conflict:** ${c.explanation}`, ``);
    (m.sources ?? []).forEach((s, i) => {
      lines.push(`[${i + 1}] ${citation(s)}`);
      lines.push(`> ${s.evidence.replace(/\s+/g, " ").trim()}`, ``);
    });
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** The question that produced the assistant message at `index` (the closest earlier user message). */
export function questionFor(messages: ChatMessage[], index: number): string | null {
  for (let i = index - 1; i >= 0; i--) if (messages[i].role === "user") return messages[i].content;
  return null;
}

/** Earlier questions, newest first, without repeats — for Arrow-Up recall in the ask box. */
export function questionHistory(messages: ChatMessage[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "user" && !seen.has(m.content)) {
      seen.add(m.content);
      out.push(m.content);
    }
  }
  return out;
}

/** Documents whose name contains every word typed (case-insensitive). */
export function filterDocuments(documents: DocumentItem[], query: string): DocumentItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return documents;
  return documents.filter((d) => words.every((w) => d.filename.toLowerCase().includes(w)));
}

export const CONVERSATION_KEY = "vericore:conversation";
export const MAX_SAVED_MESSAGES = 60;

type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveConversation(storage: KeyValueStore, messages: ChatMessage[]): void {
  try {
    if (!messages.length) storage.removeItem(CONVERSATION_KEY);
    else storage.setItem(CONVERSATION_KEY, JSON.stringify(messages.slice(-MAX_SAVED_MESSAGES)));
  } catch {
    // Storage full or disabled: the conversation simply isn't kept.
  }
}

/** Restore a saved conversation, dropping anything that isn't a well-formed message. */
export function loadConversation(storage: KeyValueStore): ChatMessage[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(CONVERSATION_KEY) ?? "[]");
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (m): m is ChatMessage =>
          !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" && typeof m.id === "string",
      )
      .slice(-MAX_SAVED_MESSAGES);
  } catch {
    return [];
  }
}
