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
      await screen.findByRole('button', { name: 'Send reset link' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/auth');
    expect(screen.getByDisplayValue('Learner@Example.com')).toBeInTheDocument();
    expect(
      screen.queryByLabelText('Password'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText(/If an account exists for that email/))
      .toBeInTheDocument();
    expect(authService.requestPasswordReset).toHaveBeenCalledWith(
      'learner@example.com',
    );
    expect(screen.getByDisplayValue('Learner@Example.com')).toBeInTheDocument();
    expect(screen.getByTestId('current-path')).toHaveTextContent('/auth');
  });
});
