import { search, searchDocument } from "./vectorStore.service.js";
import { generateText } from "./llm.service.js";

// Gemini first; falls back to Codex when Gemini is busy (see llm.service.js)
const callAI = (prompt) => generateText(prompt);

export async function answerQuestion(question) {
    const matches = await search(question, 3);
    console.log(matches);

    const good = matches.filter((m) => m.score > 0.5);

    if (good.length === 0) {
        return { answer: "I couldn't find a similar question on the forum yet.", sources: [] };
    }

    const context = good.map((m, i) => `[${i + 1}] ${m.text}`).join("\n\n");

    console.log(context);

    const prompt = `You are a helpful assistant for a developer Q&A forum.
Answer the question using ONLY the forum posts below.
If they do not contain the answer, say so.

Forum posts:
${context}

Question: ${question}`;

    const answer = await callAI(prompt);
    return { answer, sources: good.map((m) => m.id) };
}

export async function answerFromDocument(documentId, userId, question) {
    const matches = await searchDocument(documentId, userId, question, 4);
    console.log(matches);

    const good = matches.filter((m) => m.score > 0.5);

    if (good.length === 0) {
        return { answer: "This document does not seem to cover that.", citations: [] };
    }

    const context = good.map((m, i) => `[${i + 1}] ${m.text}`).join("\n\n");

    const prompt = `You are a helpful assistant.
Answer using ONLY the PDF excerpts below.
Cite the excerpts you use, like [1] or [2].
If the excerpts do not contain the answer, say so.
If you include code, put it in fenced code blocks.

PDF excerpts:
${context}

Question: ${question}`;

    const answer = await callAI(prompt);

    return {
        answer,
        citations: good.map((m, i) => ({
            ref: i + 1,
            chunkIndex: m.chunkIndex,
            pageStart: m.pageStart,
            pageEnd: m.pageEnd,
            score: m.score,
        })),
    };
}