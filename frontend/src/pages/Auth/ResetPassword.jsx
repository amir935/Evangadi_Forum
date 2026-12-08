import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authService } from '../../services/auth/auth.service.js';
import styles from './PasswordReset.module.css';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reset, setReset] = useState(false);

  const handleSubmit = async event => {
    event.preventDefault();
    setError('');

    if (!token) {
      setError('This reset link is invalid or incomplete.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword({ token, password });
      setReset(true);
    } catch (requestError) {
      setError(requestError.message || 'Unable to reset the password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby='reset-password-title'>
        <h1 className={styles.title} id='reset-password-title'>
          Set a new password
        </h1>
        <p className={styles.description}>
          Choose a password with at least 6 characters. The reset link expires
          after 30 minutes and can only be used once.
        </p>

        {reset ? (
          <>
            <p className={styles.message} role='status'>
              Your password has been reset. You can now sign in.
            </p>
            <Link className={styles.link} to='/auth'>
              Go to sign in
            </Link>
          </>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.field}>
              <span className={styles.label}>New password</span>
              <input
                className={styles.input}
                type='password'
                autoComplete='new-password'
                minLength={6}
                value={password}
                onChange={event => setPassword(event.target.value)}
                required
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Confirm new password</span>
              <input
                className={styles.input}
                type='password'
                autoComplete='new-password'
                minLength={6}
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                required
              />
            </label>
            {error && (
              <p className={`${styles.message} ${styles.error}`} role='alert'>
                {error}
              </p>
            )}
            <button className={styles.button} type='submit' disabled={loading}>
              {loading ? 'Resetting…' : 'Reset password'}
            </button>
          </form>
        )}

        {!reset && (
          <Link className={styles.link} to='/auth'>
            Back to sign in
          </Link>
        )}
      </section>
    </main>
  );
}
