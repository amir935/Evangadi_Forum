import nodemailer from 'nodemailer';
import { ServiceUnavailableError } from '../../../utils/errors/index.js';

function getEmailConfig() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM,
  } = process.env;
  const port = Number(SMTP_PORT);

  if (
    !SMTP_HOST ||
    !SMTP_FROM ||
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
  const otp = token;

  await transport.sendMail({
    from: config.from,
    to: email,
    subject: 'Your Evangadi Forum password reset code',
    text: [
      'We received a request to reset your Evangadi Forum password.',
      `Your one-time password reset code is: ${otp}`,
      'This code expires in 15 minutes.',
      'If you did not request a reset, you can ignore this email.',
    ].join('\n\n'),
    html: `<!doctype html>
      <html>
        <body style="margin:0;background:#f7f8fa;font-family:Arial,sans-serif;color:#1f2937;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
            <tr><td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e5e7eb;overflow:hidden;">
                <tr><td style="padding:24px;text-align:center;background:#fff7ed;border-bottom:1px solid #fed7aa;">
                  <table role="img" aria-label="Evangadi logo" width="64" height="64" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 10px;border-radius:14px;background:#f97316;">
                    <tr><td width="64" height="64" align="center" valign="middle" style="font-family:Arial,sans-serif;font-size:48px;font-weight:bold;line-height:64px;color:#ffffff;">E</td></tr>
                  </table>
                  <div style="font-size:22px;font-weight:700;color:#ea580c;">Evangadi Forum</div>
                </td></tr>
                <tr><td style="padding:32px;">
                  <h1 style="margin:0 0 12px;font-size:24px;color:#111827;">Reset your password</h1>
                  <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b5563;">We received a request to reset your Evangadi Forum password. Enter this verification code in the app:</p>
                  <div style="margin:0 auto 24px;padding:18px 12px;border:2px dashed #fdba74;border-radius:12px;background:#fff7ed;text-align:center;font-size:36px;font-weight:800;letter-spacing:12px;color:#c2410c;">${otp}</div>
                  <p style="margin:0;font-size:14px;line-height:1.6;color:#6b7280;">This code expires in <strong>15 minutes</strong>. If you did not request a password reset, you can safely ignore this email.</p>
                </td></tr>
              </table>
            </td></tr>
          </table>
        </body>
      </html>`,
  });
}
