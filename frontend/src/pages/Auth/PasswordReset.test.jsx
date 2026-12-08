import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { authService } from '../../services/auth/auth.service.js';
import ResetPassword from './ResetPassword.jsx';

vi.mock('../../services/auth/auth.service.js', () => ({
  authService: {
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

describe('Reset password page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not send mismatched passwords to the backend', async () => {
    render(
      <MemoryRouter initialEntries={['/reset-password?token=abc123']}>
        <ResetPassword />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'secret1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'secret2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The passwords do not match.',
    );
    expect(authService.resetPassword).not.toHaveBeenCalled();
  });

  it('submits the token and shows success after a reset', async () => {
    authService.resetPassword.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/reset-password?token=abc123']}>
        <ResetPassword />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'secret1' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'secret1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));

    await waitFor(() => {
      expect(authService.resetPassword).toHaveBeenCalledWith({
        token: 'abc123',
        password: 'secret1',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your password has been reset.',
    );
  });
});
