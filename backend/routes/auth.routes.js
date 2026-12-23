const express = require('express');
const bcrypt = require('bcrypt');
const { pool } = require('../db');
const {
  signAccess, signRefresh, verifyRefresh,
  createSession, findActiveSession, revokeSession, revokeAllUserSessions
} = require('../auth');
const { authMiddleware } = require('../middleware');

const router = express.Router();

router.post('/register', async (req, res) => {
  const { username, password } = req.body || {};

  if (!username || username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'username 3-20 chars' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ error: 'password min 6 chars' });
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
    res.status(500).json({ error: 'server error' });
  }
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  const { rows } = await pool.query(
    `SELECT * FROM users WHERE username = $1`,
    [username]
  );

  if (rows.length === 0) {
    return res.status(401).json({ error: 'bad credentials' });
  }

  const ok = await bcrypt.compare(password || '', rows[0].password_hash);
  if (!ok) {
    return res.status(401).json({ error: 'bad credentials' });
  }

  const access = signAccess(rows[0]);
  const refresh = signRefresh(rows[0]);
  await createSession(rows[0].id, refresh);

  res.json({ accessToken: access, refreshToken: refresh });
});

router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken) {
    return res.status(401).json({ error: 'no refresh token' });
  }

  try {
    const payload = verifyRefresh(refreshToken);
    const session = await findActiveSession(payload.sub, refreshToken);
    if (!session) {
      return res.status(401).json({ error: 'session revoked' });
    }

    await revokeSession(session.id);

    const user = { id: payload.sub, username: payload.username };
    const newAccess = signAccess(user);
    const newRefresh = signRefresh(user);
    await createSession(user.id, newRefresh);

    res.json({ accessToken: newAccess, refreshToken: newRefresh });
  } catch {
    res.status(401).json({ error: 'invalid refresh token' });
  }
});

router.post('/logout', authMiddleware, async (req, res) => {
  await revokeAllUserSessions(req.user.id);
  res.status(204).end();
});

module.exports = router;