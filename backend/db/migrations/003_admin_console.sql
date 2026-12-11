-- Admin console: admin role, "dismiss" for stuck questions, and saved settings.
-- Run ONCE on a database created before this feature (schema.sql already includes it).

-- Who can open /admin (checked on every admin request)
ALTER TABLE users ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0;

-- Admin clicked "Dismiss" on a stuck question: hide it from the Stuck list
ALTER TABLE questions ADD COLUMN stuck_dismissed_at DATETIME NULL;

-- Small key/value settings an admin can change without a redeploy
CREATE TABLE app_settings (
  setting_key   VARCHAR(64) PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Make yourself an admin (use your own email), then log out and log in again:
-- UPDATE users SET is_admin = 1 WHERE email = 'you@example.com';
