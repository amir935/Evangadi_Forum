import { PDFParse } from "pdf-parse";

// Uploads are PDF-only (see rag.upload.config.js), so this only handles PDFs.
export async function extractText(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const data = await parser.getText();
    return data.text;
  } finally {
    await parser.destroy();
  }
}
