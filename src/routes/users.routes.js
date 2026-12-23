const express = require('express');
const db = require('../db/connection');

const router = express.Router();

router.get('/', (req, res) => {
  const role = req.query.role;
  const users = role
    ? db.prepare('SELECT user_id, role, name, email FROM users WHERE role = ? ORDER BY name').all(role)
    : db.prepare('SELECT user_id, role, name, email FROM users ORDER BY name').all();
  res.json({ users });
});

module.exports = router;
