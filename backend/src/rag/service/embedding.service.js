import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function embedText(text, taskType) {
    const config = { outputDimensionality: 768 };
    if (taskType) config.taskType = taskType;

    const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: text,
        config,
    });

    return response.embeddings[0].values;
}
