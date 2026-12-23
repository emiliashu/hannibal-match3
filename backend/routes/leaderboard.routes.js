const express = require('express');
const { pool } = require('../db');

const router = express.Router();

router.get('/leaderboard', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT u.username, p.best_score AS score, p.current_level AS level
     FROM progress p
     JOIN users u ON u.id = p.user_id
     ORDER BY p.best_score DESC
     LIMIT 20`
  );
  res.json(rows);
});

module.exports = router;