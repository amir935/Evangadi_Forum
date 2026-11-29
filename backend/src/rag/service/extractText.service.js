import pdf from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

export async function extractText(buffer, mimetype = "", filename = "") {
    const name = filename.toLowerCase();

    if (mimetype === "application/pdf" || name.endsWith(".pdf")) {
        const data = await pdf(buffer); //pdf(buffer) is the function that turns PDF bytes into plain text.
        return data.text;
    }

    if (name.endsWith(".docx") || mimetype.includes("wordprocessingml")) {
        const result = await mammoth.extractRawText({ buffer });
        return result.value;
    }

    return buffer.toString("utf-8"); // .txt and .md
}