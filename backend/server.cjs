// Startup file for cPanel ("Setup Node.js App" / Phusion Passenger).
// Passenger loads the startup file with require(), but this app is an ES module,
// so this small CommonJS bridge loads index.js with import().
// Locally you still run `npm run dev` / `npm start` (index.js) as before.
import("./index.js").catch((err) => {
  console.error("Failed to start the server:", err);
  process.exit(1);
});
