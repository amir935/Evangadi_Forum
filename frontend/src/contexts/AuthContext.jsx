import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../services/auth/auth.service.js';
import { AuthContext } from './auth-context.js';

// localStorage is available right away, so the saved session is read while
// creating the state (no effect, no extra render, no "loading" flash).
const readStoredUser = () => {
  const token = authService.getStoredToken();
  const storedUser = authService.getStoredUser();
  return token && storedUser ? storedUser : null;
};

/**
 * AuthProvider component that wraps the app to provide authentication context.
 * Use the `useAuth()` hook from ./useAuth.js to read it.
 */
export function AuthProvider({ children }) {
  // Authentication state
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  /**
   * Registers a new user. Does not automatically log them in.
   * @param {Object} userData - { firstName, lastName, email, password }
   */
  const register = async userData => {
    setLoading(true);
    try {
      const { user } = await authService.register(userData);
      return { success: true, user };
    } finally {
      // errors still reach the caller; this only turns loading off
      setLoading(false);
    }
  };

  /**
   * Authenticates a user and updates the session state.
   * @param {Object} credentials - { email, password }
   */
  const login = async credentials => {
    setLoading(true);
    try {
      const { user } = await authService.login(credentials);
      setUser(user);
      return { success: true, user }; // the Auth page uses user.isAdmin to pick the start page
    } finally {
      // errors still reach the caller; this only turns loading off
      setLoading(false);
    }
  };

  /**
   * Clears the user session and redirects to the login page.
   */
  const logout = () => {
    authService.logout();
    setUser(null);
    navigate('/auth');
  };

  // Context value with state and methods
  const value = {
    user,
    loading,
    register,
    login,
    logout,
    isAuthenticated: !!user,
  };


  // puts those children inside the context provider
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
