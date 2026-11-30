import fs from "fs";

const store = JSON.parse(fs.readFileSync("src/rag/vectors.json", "utf-8"));

for (const s of store) {
    console.log(s.id, "|", s.text.replace(/\n/g, " ").slice(0, 80), "|", s.vector.length, "numbers");
}