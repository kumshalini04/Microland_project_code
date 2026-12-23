const express = require('express');
const db = require('../db/store');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const role = req.query.role;
    const sql = 'SELECT user_id, role, name FROM festflow.users';
    const users = role ? await db.all(sql + ' WHERE role = ? ORDER BY name', role)
      : await db.all(sql + ' ORDER BY name');
    res.json({ users });
  } catch (error) { next(error); }
});

module.exports = router;
