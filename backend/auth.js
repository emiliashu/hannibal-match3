const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { pool } = require('./db');

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev_access';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev_refresh';
const ACCESS_TTL = process.env.ACCESS_TTL || '15m';
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TTL_DAYS || 7);

function signAccess(user) {
  return jwt.sign(
    { sub: user.id, username: user.username },
    ACCESS_SECRET,
    { expiresIn: ACCESS_TTL }
  );
}

function signRefresh(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, jti: crypto.randomUUID() },
    REFRESH_SECRET,
    { expiresIn: `${REFRESH_TTL_DAYS}d` }
  );
}

function verifyRefresh(token) {
  return jwt.verify(token, REFRESH_SECRET);
}

function hashRefresh(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(userId, refreshToken) {
  const hash = hashRefresh(refreshToken);
  const expires = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 3600 * 1000);
  const { rows } = await pool.query(
    `INSERT INTO sessions (user_id, refresh_hash, expires_at)
     VALUES ($1, $2, $3) RETURNING id`,
    [userId, hash, expires]
  );
  return rows[0].id;
}

async function findActiveSession(userId, refreshToken) {
  const hash = hashRefresh(refreshToken);
  const { rows } = await pool.query(
    `SELECT * FROM sessions
     WHERE user_id = $1 AND refresh_hash = $2
       AND revoked_at IS NULL AND expires_at > NOW()`,
    [userId, hash]
  );
  return rows[0] || null;
}

async function revokeSession(sessionId) {
  await pool.query(
    `UPDATE sessions SET revoked_at = NOW() WHERE id = $1`,
    [sessionId]
  );
}

async function revokeAllUserSessions(userId) {
  await pool.query(
    `UPDATE sessions SET revoked_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
}

module.exports = {
  signAccess, signRefresh, verifyRefresh, hashRefresh,
  createSession, findActiveSession, revokeSession, revokeAllUserSessions
};