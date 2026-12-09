import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { authService } from '../../services/auth/auth.service.js';
import Auth from './Auth.jsx';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    register: vi.fn(),
    login: vi.fn(),
  }),
}));

vi.mock('../../services/auth/auth.service.js', () => ({
  authService: {
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
  },
}));

function CurrentPath() {
  const location = useLocation();
  return <span data-testid='current-path'>{location.pathname}</span>;
}

describe('Auth forgot-password mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests a reset inline and retains the email on the sign-in page', async () => {
    authService.requestPasswordReset.mockResolvedValue({ success: true });

    render(
      <MemoryRouter initialEntries={['/auth']}>
        <Auth />
        <CurrentPath />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'Learner@Example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(
      await screen.findByRole('button', { name: 'Send OTP' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/auth');
    expect(screen.getByDisplayValue('Learner@Example.com')).toBeInTheDocument();
    expect(
      screen.queryByLabelText('Password'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send OTP' }));

    expect(await screen.findByText(/A 4-digit OTP has been sent/))
      .toBeInTheDocument();
    expect(authService.requestPasswordReset).toHaveBeenCalledWith(
      'learner@example.com',
    );
    expect(screen.getByLabelText('4-digit OTP')).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('Confirm new password'),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('4-digit OTP'), {
      target: { value: '1234' },
    });

    expect(screen.getByLabelText('New password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm new password')).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/auth');
  });
});
