const express = require('express');
const { pool } = require('../db');
const asyncHandler = require('../async-handler');

const router = express.Router();

router.get('/leaderboard', asyncHandler(async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT u.username, MAX((g.state->>'score')::int) AS score,
            COALESCE(MAX(g.level) FILTER (WHERE g.state->>'status' = 'won'), 0) AS level
     FROM game_runs g
     JOIN users u ON u.id = g.user_id
     WHERE g.finished_at IS NOT NULL AND (g.state->>'score')::int > 0
     GROUP BY u.id, u.username
     ORDER BY score DESC, u.username ASC
     LIMIT 20`
  );
  res.json(rows);
}));

module.exports = router;
