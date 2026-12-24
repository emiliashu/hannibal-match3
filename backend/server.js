require('dotenv').config();

const path = require('node:path');
const { randomBytes } = require('node:crypto');
for (const name of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
  if (!process.env[name]) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(`Required environment variable: ${name}`);
    }
    process.env[name] = randomBytes(32).toString('hex');
  }
}

const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');

const authRoutes = require('./routes/auth.routes');
const progressRoutes = require('./routes/progress.routes');
const leaderboardRoutes = require('./routes/leaderboard.routes');
const gameRoutes = require('./routes/game.routes');

const app = express();
app.disable('x-powered-by');

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || '*',
  credentials: true
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api', progressRoutes);
app.use('/api', leaderboardRoutes);
app.use('/api/games', gameRoutes);

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));
app.use(express.static(path.resolve(__dirname, '../frontend')));
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON' });
  }
  console.error(err);
  return res.status(500).json({ error: 'server error' });
});

if (require.main === module) {
  initDb().then(() => {
    const port = process.env.PORT || 4000;
    const host = process.env.HOST || '127.0.0.1';
    const listener = app.listen(port, host, () => console.log(`Game: http://${host}:${port}`));
    listener.on('error', (err) => {
      console.error('Cannot start the game server:', err.message);
      process.exitCode = 1;
    });
  }).catch((err) => {
    console.error('Cannot initialize the database:', err.message);
    process.exitCode = 1;
  });
}

module.exports = { app, initDb };
