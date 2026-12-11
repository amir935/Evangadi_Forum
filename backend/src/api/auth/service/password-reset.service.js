import { createHash, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db, safeExecute } from '../../../../db/config.js';
import {
  BadRequestError,
  ServiceUnavailableError,
} from '../../../utils/errors/index.js';
import {
  assertPasswordResetEmailConfigured,
  sendPasswordResetEmail,
} from './password-reset-email.service.js';

const RESET_TOKEN_TTL_MINUTES = 15;

export function createPasswordResetToken() {
  return String(randomInt(1000, 10000));
}

export function createPasswordResetOtp() {
  return createPasswordResetToken();
}

export function hashPasswordResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function requestPasswordResetService(email) {
  await assertPasswordResetEmailConfigured();

  const normalizedEmail = email.trim().toLowerCase();
  const users = await safeExecute(
    'SELECT user_id, email FROM users WHERE email = ? LIMIT 1',
    [normalizedEmail],
  );

  if (users.length === 0) {
    return;
  }

  const user = users[0];
  const token = createPasswordResetToken();
  const tokenHash = hashPasswordResetToken(token);

  await safeExecute('DELETE FROM password_reset_tokens WHERE user_id = ?', [
    user.user_id,
  ]);
  await safeExecute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, TIMESTAMPADD(MINUTE, ?, UTC_TIMESTAMP()))`,
    [user.user_id, tokenHash, RESET_TOKEN_TTL_MINUTES],
  );

  try {
    await sendPasswordResetEmail(user.email, token);
  } catch (error) {
    try {
      await safeExecute(
        'DELETE FROM password_reset_tokens WHERE token_hash = ?',
        [tokenHash],
      );
    } catch (cleanupError) {
      console.error(
        '[auth] Could not remove an unsent password reset OTP:',
        cleanupError.code || 'database error',
      );
    }

    console.error(
      '[auth] Password reset email delivery failed:',
      error.code || 'SMTP error',
    );
    throw new ServiceUnavailableError(
      'Unable to send the reset email. Check the backend SMTP settings and try again.',
    );
  }
}

export async function resetPasswordService({ email, otp, password }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const normalizedEmail = email.trim().toLowerCase();
  const otpHash = hashPasswordResetToken(otp);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [tokens] = await connection.execute(
      `SELECT reset_tokens.user_id
       FROM password_reset_tokens AS reset_tokens
       JOIN users ON users.user_id = reset_tokens.user_id
       WHERE token_hash = ?
         AND users.email = ?
         AND used_at IS NULL
         AND expires_at > UTC_TIMESTAMP()
       FOR UPDATE`,
      [otpHash, normalizedEmail],
    );

    if (tokens.length === 0) {
      throw new BadRequestError('The OTP is invalid or has expired.');
    }

    const userId = tokens[0].user_id;
    const [updateResult] = await connection.execute(
      'UPDATE users SET password_hash = ? WHERE user_id = ?',
      [passwordHash, userId],
    );

    if (updateResult.affectedRows !== 1) {
      throw new BadRequestError('The account for this OTP no longer exists.');
    }

    await connection.execute(
      `UPDATE password_reset_tokens
       SET used_at = UTC_TIMESTAMP()
       WHERE user_id = ? AND used_at IS NULL`,
      [userId],
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
