// Local-only fake AI binding for tests. Active only when RAG_FAKE_AI is set
// (worker/.dev.vars, which is gitignored) AND ENVIRONMENT is not
// "production". Never set RAG_FAKE_AI in production: it would return canned
// text instead of real model output. The fake vectors are a pure function
// of the text (word hashes), so identical texts get cosine 1 and different
// texts stay below the retrieval threshold unless they share words.

import type { AiRunner } from "./rag";
import { hashText } from "./rag";
import { normalizeArabic } from "./arabic";

const TEST_MODELS = new Set(["@cf/baai/bge-m3", "@cf/google/gemma-4-26b-a4b-it"]);

function fakeVector(text: string, dims = 256): number[] {
  const normalizedText = normalizeArabic(text);
  const words = normalizedText.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const vector = new Array<number>(dims).fill(0);
  const seeds = words.length ? words : [normalizedText];
  for (const word of seeds) {
    // Every word contributes to ALL dims via a deterministic hash walk, so
    // identical words always align and cosine stays high only when texts
    // share words. Different words decorrelate quickly.
    let h = parseInt(hashText(word).slice(0, 8), 16);
    const weight = 1;
    for (let d = 0; d < dims; d += 1) {
      h = (Math.imul(h ^ (h >>> 7), 2654435761) >>> 0);
      const v = ((h % 2000) / 1000) - 1;
      vector[d] = (vector[d] ?? 0) + weight * v;
    }
    // Rare long words (the test markers) also stamp a strong slot so a
    // shared marker dominates the cosine even in long definitions.
    if (word.length >= 8) {
      const slot = parseInt(hashText(word).slice(8, 16), 16) % dims;
      vector[slot] = (vector[slot] ?? 0) + 12;
    }
  }
  return vector;
}

export function fakeAiRunner(mode: string): AiRunner {
  return async (model: string, inputs: Record<string, unknown>) => {
    if (!TEST_MODELS.has(model)) throw new Error(`unknown model ${model}`);
    if (mode === "fail") throw new Error("fake ai unavailable");
    if (model === "@cf/baai/bge-m3") {
      const raw = inputs.text;
      const texts = Array.isArray(raw) ? raw.map(String) : [String(raw ?? "")];
      return { shape: [texts.length, 256], data: texts.map((t) => fakeVector(t)), pooling: "mean" };
    }
    // Generation: echo a short Arabic answer that cites the first chunk.
    const messages = (inputs.messages as Array<{ content?: unknown }> | undefined) ?? [];
    const userText = String(messages[1]?.content ?? "");
    const firstLine = userText.split("\n").find((line) => line.startsWith("[1]")) ?? "[1]";
    return { response: `بناءً على المقاطع المعتمدة: ${firstLine.slice(0, 120)} [1]` };
  };
}

export function resolveAiRunner(env: { AI?: unknown; ENVIRONMENT?: string; RAG_FAKE_AI?: string }): AiRunner | null {
  const fake = env.RAG_FAKE_AI;
  if (fake && env.ENVIRONMENT !== "production") {
    return fakeAiRunner(fake === "fail" ? "fail" : "ok");
  }
  const ai = env.AI as { run?: AiRunner } | undefined;
  if (!ai || typeof ai.run !== "function") return null;
  return (model, inputs) => ai.run!(model, inputs);
}
