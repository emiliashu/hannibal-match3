const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const {
  signAccess, signRefresh, verifyRefresh,
  createSession, rotateSession, revokeAllUserSessions
} = require('../auth');
const { authMiddleware } = require('../middleware');

const asyncHandler = require('../async-handler');
const router = express.Router();

router.post('/register', asyncHandler(async (req, res) => {
  const { username: input, password } = req.body || {};
  const username = typeof input === 'string' ? input.trim() : '';

  if (!username || username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'username 3-20 chars' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'password min 6 chars' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ error: 'password too long' });
  }
  if (/[<>]/.test(username)) {
    return res.status(400).json({ error: 'invalid characters' });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2) RETURNING id, username`,
      [username, hash]
    );
    res.status(201).json({ id: rows[0].id, username: rows[0].username });
  } catch (e) {
    if (e.code === '23505') {
      return res.status(409).json({ error: 'username exists' });
    }
    throw e;
  }
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { username: input, password } = req.body || {};
  const username = typeof input === 'string' ? input.trim() : '';
  if (!username || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'missing credentials' });
  }
  const { rows } = await pool.query(
    `SELECT * FROM users WHERE username = $1`,
    [username]
  );

  if (rows.length === 0) {
    return res.status(401).json({ error: 'bad credentials' });
  }

  const ok = Buffer.byteLength(password, 'utf8') <= 72 &&
    await bcrypt.compare(password, rows[0].password_hash);
  if (!ok) {
    return res.status(401).json({ error: 'bad credentials' });
  }

  const access = signAccess(rows[0]);
  const refresh = signRefresh(rows[0]);
  await createSession(rows[0].id, refresh);

  res.json({ accessToken: access, refreshToken: refresh });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) {
    return res.status(401).json({ error: 'no refresh token' });
  }

  let payload;
  try {
    payload = verifyRefresh(refreshToken);
  } catch {
    return res.status(401).json({ error: 'invalid refresh token' });
  }
  const user = { id: payload.sub, username: payload.username };
  const newRefresh = signRefresh(user);
  if (!await rotateSession(user.id, refreshToken, newRefresh)) {
    return res.status(401).json({ error: 'session revoked' });
  }
  res.json({ accessToken: signAccess(user), refreshToken: newRefresh });
}));

router.post('/logout', authMiddleware, asyncHandler(async (req, res) => {
  await revokeAllUserSessions(req.user.id);
  res.status(204).end();
}));

module.exports = router;