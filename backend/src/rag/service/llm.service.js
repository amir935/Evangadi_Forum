import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import { ServiceUnavailableError } from "../../utils/errors/index.js";
import { recordProvider } from "../../utils/activity-log.js";

/**
 * One place for text generation, with automatic fallback between providers.
 * Default order: Claude → Gemini → Codex.
 * Set AI_PROVIDER=claude | gemini | codex in .env to choose which one goes first.
 */

const TIMEOUT_MS = 25000;
const GEMINI_TIMEOUT_MS = 15000; // give up on a slow Gemini sooner and switch to Codex
const GEMINI_RETRIES = 2; // Two attempts total: one retry before switching providers

const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;


const claude = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

//withTimeout makes sure you never wait forever for a slow AI. If the AI hasn't answered within ms milliseconds,
//  it gives up with an error, so your code can move on to the next provider.

const withTimeout = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms),
    ),
  ]);

//first serve , first successfull

const isBusy = (err) =>
  /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|overloaded|timed out/i.test(err?.message ?? "");


// async function callClaude(prompt) {
//   if (!claude) throw new Error("ANTHROPIC_API_KEY is not set");

//   const response = await claude.beta.messages.create(
//     {
//       model: process.env.CLAUDE_MODEL || "claude-opus-5-5",
//       max_tokens: 16000,
//       output_config: { effort: "low" },
//       messages: [{ role: "user", content: prompt }],
//       betas: ["server-side-fallback-2026-07-01"],
//       fallbacks: "default",
//     },
//     { timeout: CLAUDE_TIMEOUT_MS },
//   );

//   if (response.stop_reason === "refusal") {
//     throw new Error("Claude declined this request");
//   }


//   const text = response.content
//     .filter((block) => block.type === "text")
//     .map((block) => block.text)
//     .join("");

//   if (!text) throw new Error("Claude returned an empty answer");
//   return text;
// }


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
  console.log(data);


  if (!text) throw new Error("Codex returned an empty answer");
  return text;
}


export async function generateText(prompt, { geminiModel } = {}) {
  const providers = [
    // ["claude", "Claude", () => callClaude(prompt)],
    ["gemini", "Gemini", () => callGemini(prompt, { model: geminiModel })],
    ["codex", "Codex", () => callCodex(prompt)],
  ];

  const first = (process.env.AI_PROVIDER || "").toLowerCase();
  providers.sort((a, b) => (b[0] === first) - (a[0] === first));

  for (const [, name, call] of providers) {
    try {
      const text = await call();
      recordProvider(name, true); // for the admin "System health" page
      return text;
    } catch (err) {
      recordProvider(name, false, err);
      console.error(`[AI] ${name} failed, trying next provider:`, err.message);
    }
  }

  throw new ServiceUnavailableError(
    "The AI service is busy right now. Please try again in a moment.",
  );
}