import nodemailer from 'nodemailer';
import { ServiceUnavailableError } from '../../../utils/errors/index.js';

function getEmailConfig() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM,
    FRONTEND_URL,
  } = process.env;
  const port = Number(SMTP_PORT);

  if (
    !SMTP_HOST ||
    !SMTP_FROM ||
    !FRONTEND_URL ||
    !Number.isInteger(port) ||
    port < 1
  ) {
    throw new ServiceUnavailableError(
      'Password reset email is not configured on the server.',
    );
  }

  if (
    /^your_/i.test(SMTP_HOST) ||
    /^your_/i.test(SMTP_FROM) ||
    /^your_/i.test(SMTP_USER || '') ||
    /^your_/i.test(SMTP_PASSWORD || '') ||
    /@example\.com\b/i.test(SMTP_FROM)
  ) {
    throw new ServiceUnavailableError(
      'Replace the example SMTP values with real email-provider settings.',
    );
  }

  if (Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD)) {
    throw new ServiceUnavailableError(
      'Password reset email credentials are incomplete.',
    );
  }

  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
    from: SMTP_FROM,
    frontendUrl: FRONTEND_URL,
  };
}

function createTransport(config) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

export async function assertPasswordResetEmailConfigured() {
  const config = getEmailConfig();

  try {
    await createTransport(config).verify();
  } catch (error) {
    console.error(
      '[auth] Password reset SMTP verification failed:',
      error.code || 'SMTP error',
    );
    throw new ServiceUnavailableError(
      'The password reset email service is unavailable. Check the backend SMTP settings.',
    );
  }
}

export async function sendPasswordResetEmail(email, token) {
  const config = getEmailConfig();
  const transport = createTransport(config);
  const resetUrl = new URL('/reset-password', config.frontendUrl);
  resetUrl.searchParams.set('token', token);

  await transport.sendMail({
    from: config.from,
    to: email,
    subject: 'Reset your Evangadi Forum password',
    text: [
      'We received a request to reset your Evangadi Forum password.',
      `Use this link within 30 minutes: ${resetUrl.toString()}`,
      'If you did not request a reset, you can ignore this email.',
    ].join('\n\n'),
    html: `
      <p>We received a request to reset your Evangadi Forum password.</p>
      <p><a href="${resetUrl.toString()}">Reset your password</a></p>
      <p>This link expires in 30 minutes. If you did not request a reset, you can ignore this email.</p>
    `,
  });
}
