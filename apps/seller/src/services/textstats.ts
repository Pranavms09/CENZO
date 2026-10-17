// inference: deterministic text statistics and keyword extraction (no model, no key).
// Input is `content` (not `text`/`texts`) so it never matches the books summariser's input.
import type { Service } from "../service.js";

const STOP = new Set(("a an and are as at be but by for from has have he her his i in is it its of on or our she " +
  "that the their them they this to was we were will with you your not no so if than then there these those").split(" "));

export const textStats: Service = {
  id: "text-stats",
  method: "POST",
  path: "/stats",
  priceUnits: "1500",
  description: "Text statistics: words, sentences, unique words, reading time and top keywords (deterministic, no model)",
  timeoutMs: 3000,
  inputSchema: {
    type: "object",
    required: ["content"],
    properties: {
      content: { type: "string", minLength: 1, maxLength: 5000 },
      top: { type: "integer", minimum: 1, maximum: 10 },
    },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    required: ["characters", "words", "sentences", "unique_words", "avg_word_length", "reading_time_seconds", "top_keywords"],
    properties: {
      characters: { type: "integer" }, words: { type: "integer" }, sentences: { type: "integer" },
      unique_words: { type: "integer" }, avg_word_length: { type: "number" }, reading_time_seconds: { type: "integer" },
      top_keywords: {
        type: "array",
        items: { type: "object", required: ["word", "count"], properties: { word: { type: "string" }, count: { type: "integer" } }, additionalProperties: false },
      },
    },
    additionalProperties: false,
  },
  handler: async ({ content, top }: { content: string; top?: number }) => {
    const words = content.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
    const counts = new Map<string, number>();
    for (const w of words) if (w.length > 2 && !STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
    const top_keywords = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top ?? 5).map(([word, count]) => ({ word, count }));
    return {
      characters: content.length,
      words: words.length,
      sentences: (content.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []).filter((s) => s.trim()).length,
      unique_words: new Set(words).size,
      avg_word_length: words.length ? Math.round((words.reduce((a, w) => a + w.length, 0) / words.length) * 100) / 100 : 0,
      reading_time_seconds: Math.ceil((words.length / 200) * 60),
      top_keywords,
    };
  },
};
