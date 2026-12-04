import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { ServiceUnavailableError } from "../../utils/errors/index.js";

/**
 * One place for text generation. Tries Gemini first; if Gemini is busy,
 * rate-limited, times out or errors, it falls back to the OpenAI-compatible
 * "codex" provider (AI_BASE_URL / AI_API_KEY / AI_MODEL).
 * Set AI_PROVIDER=codex in .env to try Codex first instead.
 */

const TIMEOUT_MS = 25000;
const GEMINI_TIMEOUT_MS = 15000; // give up on a slow Gemini sooner and switch to Codex
const GEMINI_RETRIES = 2; // Two attempts total: one retry before switching providers

const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms),
    ),
  ]);

const isBusy = (err) =>
  /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|overloaded|timed out/i.test(err?.message ?? "");

async function callGemini(prompt, { model } = {}) {
  if (!gemini) throw new Error("GEMINI_API_KEY is not set");

  for (let attempt = 1; ; attempt++) {
    try {
      const response = await withTimeout(
        gemini.models.generateContent({
          model: model || process.env.GEMINI_MODEL || "gemini-3.8-flash",
          contents: prompt,
        }),
        GEMINI_TIMEOUT_MS,
        "Gemini",
      );
      return response.text;
    } catch (err) {
      if (!isBusy(err) || attempt >= GEMINI_RETRIES) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function callCodex(prompt) {
  const { AI_BASE_URL, AI_API_KEY, AI_MODEL } = process.env;
  if (!AI_BASE_URL || !AI_API_KEY || !AI_MODEL) {
    throw new Error("Codex is not configured (AI_BASE_URL, AI_API_KEY, AI_MODEL)");
  }

  const res = await withTimeout(
    fetch(`${AI_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: "user", content: prompt }],
      }),
    }),
    TIMEOUT_MS,
    "Codex",
  );

  if (!res.ok) throw new Error(`Codex error ${res.status}: ${await res.text()}`);

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error("Codex returned an empty answer");
  return text;
}

/**
 * Generate text with automatic provider fallback.
 * @param {string} prompt
 * @param {{ geminiModel?: string }} [options] optional Gemini model override
 * @returns {Promise<string>}
 */
export async function generateText(prompt, { geminiModel } = {}) {
  const providers = [
    ["Gemini", () => callGemini(prompt, { model: geminiModel })],
    ["Codex", () => callCodex(prompt)],
  ];
  if (process.env.AI_PROVIDER === "codex") providers.reverse();

  for (const [name, call] of providers) {
    try {
      const text = await call();
      return text;
    } catch (err) {
      console.error(`[AI] ${name} failed, trying next provider:`, err.message);
    }
  }

  throw new ServiceUnavailableError(
    "The AI service is busy right now. Please try again in a moment.",
  );
}
