import "dotenv/config";
import { db } from "../../../db/config.js";
import { indexQuestion } from "../service/vectorStore.service.js";

const [questions] = await db.query("SELECT question_id FROM questions");

for (const q of questions) {
    await indexQuestion(q.question_id);
    console.log("Indexed question", q.question_id);
}
process.exit(0);
