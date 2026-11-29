import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

import { search, searchDocument } from "./vectorStore.service.js";

const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function callGemini(prompt) {
    const response = await gemini.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        contents: prompt,
    });
    return response.text;
}

async function callCodex(prompt) {
    const res = await fetch(`${process.env.AI_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.AI_API_KEY}`,
        },
        body: JSON.stringify({
            model: process.env.AI_MODEL,
            messages: [{ role: "user", content: prompt }],
        }),
    });

    if (!res.ok) throw new Error(`AI error ${res.status}: ${await res.text()}`);

    const data = await res.json();
    return data.choices[0].message.content;
}

async function callAI(prompt) {
    const order =
        process.env.AI_PROVIDER === "codex"
            ? [callCodex, callGemini]
            : [callGemini, callCodex];

    let lastError;
    for (const provider of order) {
        try {
            return await provider(prompt);
        } catch (err) {
            lastError = err;
            console.error(`${provider.name} failed:`, err.message);
        }
    }
    throw lastError;
}

export async function answerQuestion(question) {
    const matches = await search(question, 3);
    console.log(matches);

    //3 most similar stored questions,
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