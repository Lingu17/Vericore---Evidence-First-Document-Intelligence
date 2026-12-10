import test from "node:test";
import assert from "node:assert/strict";
import {
  answerText, conversationMarkdown, filterDocuments, highlightParts, loadConversation,
  queryTerms, questionFor, questionHistory, saveConversation, CONVERSATION_KEY,
} from "../src/lib/chatTools.ts";

const src = (id: string, page: number, section?: string) => ({
  document_id: "d", filename: "Employee_Policy_2026.txt", page, section, chunk_id: id,
  evidence: "Employees receive 25 days of annual leave.",
});

const answer = {
  id: "a1", role: "assistant" as const, content: "raw", status: "answered" as const, confidence: "high" as const,
  timestamp: "",
  sources: [src("c1", 2, "Leave"), src("c2", 3)],
  claims: [
    { text: "2026 grants 25 days.", status: "supported", source_ids: ["c1"], explanation: "" },
    { text: "Unverified extra.", status: "unsupported", source_ids: ["c2"], explanation: "" },
  ],
  potential_conflicts: [{ left_chunk_id: "c1", right_chunk_id: "c2", explanation: "20 vs 25 days" }],
};
const question = { id: "u1", role: "user" as const, content: "How many annual leave days?", timestamp: "" };

test("query terms drop filler words and keep numbers", () => {
  assert.deepEqual(queryTerms("How many annual leave days do employees get in 2026?"), ["many", "annual", "leave", "days", "get", "2026"]);
});

test("highlight marks term starts only", () => {
  const parts = highlightParts("Annual leave: 25 days. Unleaved.", ["leave", "annual"]);
  assert.deepEqual(parts.filter((p) => p.hit).map((p) => p.text), ["Annual", "leave"]);
  assert.equal(parts.map((p) => p.text).join(""), "Annual leave: 25 days. Unleaved.");
  assert.deepEqual(highlightParts("a+b", ["a+"]).length >= 1, true);
});

test("copied answer keeps only supported claims, with numbered sources", () => {
  const text = answerText(answer);
  assert.ok(text.startsWith("2026 grants 25 days. [1]"));
  assert.ok(!text.includes("Unverified"));
  assert.ok(text.includes('[1] Employee_Policy_2026.txt, page 2, section "Leave"'));
});

test("markdown export lists questions, answers, conflicts and quoted sources", () => {
  const md = conversationMarkdown([question, answer], new Date("2026-12-10T08:30:00Z"));
  assert.ok(md.includes("Exported 2026-12-10 08:30 UTC"));
  assert.ok(md.includes("## Q: How many annual leave days?"));
  assert.ok(md.includes("**Potential conflict:** 20 vs 25 days"));
  assert.ok(md.includes("> Employees receive 25 days of annual leave."));
});

test("question lookup and recall history", () => {
  const msgs = [question, answer, { ...question, id: "u2", content: "Probation?" }, { ...question, id: "u3" }];
  assert.equal(questionFor(msgs, 1), "How many annual leave days?");
  assert.equal(questionFor(msgs, 0), null);
  assert.deepEqual(questionHistory(msgs), ["How many annual leave days?", "Probation?"]);
});

test("saved conversations survive reloads and ignore junk", () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  saveConversation(storage, [question, answer]);
  assert.equal(loadConversation(storage).length, 2);
  store.set(CONVERSATION_KEY, JSON.stringify([question, { role: "system" }, 5]));
  assert.equal(loadConversation(storage).length, 1);
  store.set(CONVERSATION_KEY, "{broken");
  assert.deepEqual(loadConversation(storage), []);
  saveConversation(storage, []);
  assert.equal(store.has(CONVERSATION_KEY), false);
});

test("document filter matches every word", () => {
  const docs = ["Employee_Policy_2025.txt", "Employee_Policy_2026.txt", "Benefits.pdf"].map((filename) => ({
    document_id: filename, filename, file_type: "txt", pages: 1, chunks: 1, status: "indexed", created_at: "", suggested_questions: [],
  }));
  assert.deepEqual(filterDocuments(docs, "policy 2026").map((d) => d.filename), ["Employee_Policy_2026.txt"]);
  assert.equal(filterDocuments(docs, "  ").length, 3);
});
