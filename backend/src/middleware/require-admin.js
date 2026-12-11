import { safeExecute } from '../../db/config.js';
import { ForbiddenError } from '../utils/errors/index.js';

/**
 * Lets the request continue only for admins (users.is_admin = 1).
 * Must run AFTER authenticateUser (it needs req.user.id).
 *
 * The database is checked on every request (not the JWT), so removing
 * someone's admin role works immediately, without waiting for their token
 * to expire.
 */
export const requireAdmin = async (req, res, next) => {
  try {
    const rows = await safeExecute(
      'SELECT is_admin FROM users WHERE user_id = ? LIMIT 1',
      [req.user.id],
    );
    if (!rows.length || !rows[0].is_admin) {
      throw new ForbiddenError('Admins only.');
    }
    next();
  } catch (error) {
    next(error);
  }
};
