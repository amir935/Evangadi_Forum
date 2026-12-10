-- Stuck detector: AI draft answers + Telegram alerts to mentors.
-- Run ONCE on a database created before this feature (schema.sql already includes it).

-- Who gets the "stuck question" Telegram alert
ALTER TABLE users ADD COLUMN is_mentor TINYINT(1) NOT NULL DEFAULT 0;

-- Remembers that a question was already handled, so mentors are alerted once
ALTER TABLE questions
  ADD COLUMN stuck_alerted_at DATETIME NULL,
  ADD INDEX idx_questions_stuck (stuck_alerted_at, created_at);

-- AI drafts live in their own table, never in `answers`,
-- so they can't be mistaken for (or counted as) a real answer.
CREATE TABLE ai_draft_answers (
  draft_id    INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL UNIQUE,
  content     TEXT NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mark mentors (they must also link Telegram in the app):
-- UPDATE users SET is_mentor = 1 WHERE email = 'mentor@example.com';
