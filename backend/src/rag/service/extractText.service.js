import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

export async function extractText(buffer, mimetype = "", filename = "") {
  const name = filename.toLowerCase();

  if (mimetype === "application/pdf" || name.endsWith(".pdf")) {
    const parser = new PDFParse({ data: buffer });
    try {
      const data = await parser.getText();
      return data.text;     //jisjdfl;dskf;'lds;'flsd'iodop     odopaudpoadopasidopasidopaidpa
    } finally {
      await parser.destroy();
    }
  }

  if (name.endsWith(".docx") || mimetype.includes("wordprocessingml")) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  return buffer.toString("utf-8");
}
