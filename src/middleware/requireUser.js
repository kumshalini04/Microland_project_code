const db = require('../db/store');

function requireUser(requiredRole) {
  return async (req, res, next) => {
    const userId = req.get('x-user-id');
    if (!userId) {
      return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Select a user before continuing.' });
    }

    let user;
    try {
      user = await db.get('SELECT user_id, role, name, email FROM festflow.users WHERE user_id = ?', userId);
    } catch (error) { return next(error); }
    if (!user) {
      return res.status(401).json({ code: 'INVALID_USER', message: 'The selected user does not exist.' });
    }
    if (requiredRole && user.role !== requiredRole) {
      return res.status(403).json({
        code: 'ROLE_FORBIDDEN',
        message: `${requiredRole} access is required for this action.`
      });
    }

    req.user = user;
    next();
  };
}

module.exports = { requireUser };
