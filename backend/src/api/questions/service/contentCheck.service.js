import { generateText } from "../../../rag/service/llm.service.js";
import { BadRequestError } from "../../../utils/errors/index.js";

/**
 * Automatic moderation: the AI reads every new question/answer (and edits)
 * BEFORE it is saved. Junk is rejected with a 400 and a short reason, so it
 * never reaches the forum and no admin has to remove it by hand.
 *
 * If the AI is down or slow, the post is allowed (we never block real
 * students because of an AI outage). Turn it off with CONTENT_CHECK_ENABLED=false.
 */

const CHECK_TIMEOUT_MS = 12_000;

const RULES = `You moderate Evangadi, a coding bootcamp Q&A forum for students.
Decide if this post may be published.

REJECT only when the post is clearly one of these:
- spam, ads, links to unrelated sites, or self-promotion
- gibberish / random characters / keyboard mashing / test posts like "asdf" or "hello"
- insults, harassment, hate, or sexual content
- not about programming, tech, or studying at the bootcamp at all
ACCEPT everything else, including short, beginner, badly written, or non-English
posts that are real attempts. When unsure, ACCEPT.`;

const ANSWER_RULES = `
For an ANSWER, also REJECT when it does not try to answer the question at all,
e.g. only "thanks", "+1", "same problem", "me too", "bump", or an unrelated topic.
A wrong or incomplete answer that is a real attempt must be ACCEPTED.`;

const FORMAT = `
Reply with JSON only, no other text:
{"acceptable": true or false, "reason": "if rejected: one short, polite sentence to the author saying why"}`;

function parseVerdict(text) {
    const clean = String(text || "")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    if (start === -1 || end < start) throw new Error("Content check returned no JSON");
    const parsed = JSON.parse(clean.slice(start, end + 1));
    return {
        acceptable: parsed.acceptable !== false, // anything but an explicit false = accept
        reason: typeof parsed.reason === "string" ? parsed.reason.trim() : "",
    };
}

const withTimeout = (promise, ms) =>
    Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`Content check timed out after ${ms / 1000}s`)), ms),
        ),
    ]);

async function runCheck(prompt, label) {
    if (process.env.CONTENT_CHECK_ENABLED === "false") return;

    let verdict;
    try {
        const text = await withTimeout(
            generateText(prompt, { geminiModel: process.env.GEMINI_TEXT_MODEL }),
            CHECK_TIMEOUT_MS,
        );
        verdict = parseVerdict(text);
    } catch (err) {
        // AI unavailable → let the post through instead of blocking students
        console.warn(`[ContentCheck] ${label} not checked (allowed):`, err.message);
        return;
    }

    if (!verdict.acceptable) {
        console.log(`[ContentCheck] ${label} rejected:`, verdict.reason);
        throw new BadRequestError(
            verdict.reason ||
            "This post doesn't look like a real programming question or answer, so it was not published.",
        );
    }
}

/** Throws BadRequestError (400) if the question is spam, gibberish, offensive or off-topic. */
export function assertAcceptableQuestion({ title, body }) {
    const prompt = `${RULES}
${FORMAT}

This is a QUESTION.
Title: ${title.slice(0, 300)}
Body:
${body.slice(0, 4000)}`;
    return runCheck(prompt, "question");
}

/** Throws BadRequestError (400) if the answer is junk or doesn't try to answer the question. */
export function assertAcceptableAnswer({ questionTitle, questionBody, answer }) {
    const prompt = `${RULES}
${ANSWER_RULES}
${FORMAT}

This is an ANSWER to the question below.
Question title: ${questionTitle.slice(0, 300)}
Question body:
${String(questionBody || "").slice(0, 2000)}

Answer:
${answer.slice(0, 4000)}`;
    return runCheck(prompt, "answer");
}
