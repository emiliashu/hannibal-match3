const express = require('express');
const { pool } = require('../db');
const { authMiddleware } = require('../middleware');
const asyncHandler = require('../async-handler');

const router = express.Router();

function normalizeStars(stars) {
  if (!stars) return {};
  if (Array.isArray(stars)) {
    const obj = {};
    stars.forEach((v, i) => {
      if (i >= 1 && Number(v) > 0) obj[String(i)] = Number(v);
    });
    return obj;
  }
  if (typeof stars === 'string') {
    try { return normalizeStars(JSON.parse(stars)); } catch { return {}; }
  }
  if (typeof stars === 'object') {
    const obj = {};
    for (const [k, v] of Object.entries(stars)) {
      const n = Number(v);
      if (!Number.isNaN(n) && n > 0) obj[String(k)] = n;
    }
    return obj;
  }
  return {};
}

router.get('/progress', authMiddleware, asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT user_id, current_level, best_score, stars_json, updated_at
     FROM progress WHERE user_id = $1`,
    [req.user.id]
  );
  if (rows.length === 0) {
    return res.json({ current_level: 1, best_score: 0, stars_json: {} });
  }
  res.json({
    ...rows[0],
    stars_json: normalizeStars(rows[0].stars_json)
  });
}));

router.put('/progress', authMiddleware, (_req, res) => {
  res.set('Allow', 'GET').status(405).json({ error: 'server-calculated progress' });
});

module.exports = router;
