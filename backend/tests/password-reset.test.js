import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validationResult } from 'express-validator';
import {
  forgotPasswordValidation,
  registerValidation,
  resetPasswordValidation,
} from '../src/api/auth/validations/auth.validation.js';
import {
  createPasswordResetToken,
  hashPasswordResetToken,
} from '../src/api/auth/service/password-reset.service.js';
import { assertPasswordResetEmailConfigured } from '../src/api/auth/service/password-reset-email.service.js';

async function getValidationErrors(rules, body) {
  const req = { body };
  for (const rule of rules.slice(0, -1)) {
    await rule.run(req);
  }
  return validationResult(req).array();
}

describe('Password reset', () => {
  it('accepts a valid email and rejects malformed email input', async () => {
    const validErrors = await getValidationErrors(forgotPasswordValidation, {
      email: 'learner@example.com',
    });
    const invalidErrors = await getValidationErrors(forgotPasswordValidation, {
      email: 'not-an-email',
    });

    assert.deepEqual(validErrors, []);
    assert.ok(invalidErrors.length > 0);
  });

  it('requires a 4-digit OTP and a strong password for reset and registration', async () => {
    const validErrors = await getValidationErrors(resetPasswordValidation, {
      email: 'learner@example.com',
      otp: '1234',
      password: 'StrongPass1!',
    });
    const invalidErrors = await getValidationErrors(resetPasswordValidation, {
      email: 'learner@example.com',
      otp: '1234',
      password: 'password',
    });
    const registrationErrors = await getValidationErrors(registerValidation, {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'learner@example.com',
      password: 'StrongPass1!',
    });
    const weakRegistrationErrors = await getValidationErrors(
      registerValidation,
      {
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'learner@example.com',
        password: 'password',
      },
    );

    assert.deepEqual(validErrors, []);
    assert.ok(invalidErrors.some(error => error.path === 'password'));
    assert.deepEqual(registrationErrors, []);
    assert.ok(
      weakRegistrationErrors.some(error => error.path === 'password'),
    );
  });

  it('creates 4-digit OTP codes and stores only a deterministic SHA-256 digest', () => {
    const firstToken = createPasswordResetToken();
    const secondToken = createPasswordResetToken();

    assert.match(firstToken, /^\d{4}$/);
    assert.notEqual(firstToken, secondToken);
    assert.equal(hashPasswordResetToken(firstToken).length, 64);
    assert.equal(
      hashPasswordResetToken(firstToken),
      hashPasswordResetToken(firstToken),
    );
    assert.notEqual(hashPasswordResetToken(firstToken), firstToken);
  });

  it('rejects example SMTP placeholders before processing a reset request', async () => {
    const keys = [
      'FRONTEND_URL',
      'SMTP_HOST',
      'SMTP_PORT',
      'SMTP_SECURE',
      'SMTP_FROM',
      'SMTP_USER',
      'SMTP_PASSWORD',
    ];
    const previousValues = Object.fromEntries(
      keys.map(key => [key, process.env[key]]),
    );

    Object.assign(process.env, {
      FRONTEND_URL: 'http://localhost:5173',
      SMTP_HOST: 'your_smtp_host',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_FROM: 'Evangadi Forum <no-reply@example.com>',
      SMTP_USER: 'your_smtp_username',
      SMTP_PASSWORD: 'your_smtp_password',
    });

    try {
      await assert.rejects(
        assertPasswordResetEmailConfigured(),
        /Replace the example SMTP values/,
      );
    } finally {
      for (const key of keys) {
        if (previousValues[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = previousValues[key];
        }
      }
    }
  });
});
