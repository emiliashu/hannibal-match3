const express = require('express');
const { pool } = require('../db');
const { authMiddleware } = require('../middleware');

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

router.get('/progress', authMiddleware, async (req, res) => {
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
});

router.put('/progress', authMiddleware, async (req, res) => {
  const { level, score, stars } = req.body || {};

  if (typeof score !== 'number' || score < 0 || score > 1000000) {
    return res.status(400).json({ error: 'invalid score' });
  }
  if (typeof level !== 'number' || level < 1 || level > 10) {
    return res.status(400).json({ error: 'invalid level' });
  }

  const normalized = normalizeStars(stars);

  await pool.query(
    `INSERT INTO progress (user_id, current_level, best_score, stars_json)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (user_id) DO UPDATE SET
       current_level = GREATEST(progress.current_level, $2),
       best_score    = GREATEST(progress.best_score, $3),
       stars_json    = $4::jsonb,
       updated_at    = NOW()`,
    [req.user.id, level, score, JSON.stringify(normalized)]
  );

  res.json({ success: true });
});

module.exports = router;