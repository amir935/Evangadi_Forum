import { createContext } from 'react';

/**
 * Authentication Context providing user state and auth methods.
 * Kept in its own file so AuthContext.jsx only exports a component
 * (required by Vite's fast refresh).
 */
export const AuthContext = createContext(undefined);
