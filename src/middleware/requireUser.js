const db = require('../db/connection');

function requireUser(requiredRole) {
  return (req, res, next) => {
    const userId = req.get('x-user-id');
    if (!userId) {
      return res.status(401).json({ code: 'LOGIN_REQUIRED', message: 'Select a user before continuing.' });
    }

    const user = db.prepare('SELECT user_id, role, name, email FROM users WHERE user_id = ?').get(userId);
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
