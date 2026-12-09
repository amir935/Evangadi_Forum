import "dotenv/config";
import { sendTelegramMessage } from "./service/telegram.service.js";

await sendTelegramMessage(6086073525, "Hello from Evangadi Forum 👋");
console.log("sent!");