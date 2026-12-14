import express from 'express';
import { db } from './db/config.js';
import { mainRouter } from './src/api/routes.js';
import { errorHandler } from './src/middleware/error-handler.js';
import { startTelegramPolling } from './src/api/telegram/telegram.poller.js';
import { startStuckDetector, startAiAnswerCatchUp } from './src/api/questions/service/stuckDetector.service.js';
import { captureTaggedLogs } from './src/utils/activity-log.js';
import cors from 'cors';

// Keep recent "[AI] ...", "[Telegram] ..." errors for the admin System health page
captureTaggedLogs();


const app = express();
const port = process.env.PORT || 3777;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API answers depend on WHO is logged in, so browsers and the hosting server
// must never store them. (The cPanel host adds "Cache-Control: public,
// max-age=2592000" to everything; without this, one user's cached feed was
// shown to the next user, with the wrong "Yours" badges and missing new posts.)
const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Expires', '0');
  next();
};

// Health check
app.get('/health', noStore, (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

app.use('/api', noStore, mainRouter);

app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // Test database connection
    const connection = await db.getConnection();

    console.log('Database connection established successfully.');
    connection.release();

    app.listen(port, err => {
      if (err) {
        console.error('Failed to start the server:', err.message);
        process.exit(1);
      }
      console.log(`Server running on port http://localhost:${port}`);
      startTelegramPolling();
      startStuckDetector();
      startAiAnswerCatchUp();
    });
  } catch (error) {
    console.error(
      'Failed to connect to the database. Server not started.',
      error.message,
    );
    process.exit(1);
  }
};

startServer();
