import { safeExecute } from '../../db/config.js';
import { ForbiddenError } from '../utils/errors/index.js';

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
