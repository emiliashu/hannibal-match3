require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');

const authRoutes = require('./routes/auth.routes');
const progressRoutes = require('./routes/progress.routes');
const leaderboardRoutes = require('./routes/leaderboard.routes');

const app = express();

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || '*',
  credentials: true
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api', progressRoutes);
app.use('/api', leaderboardRoutes);

app.get('/api/health', (_req, res) => res.json({ ok: true }));

if (require.main === module) {
  initDb().then(() => {
    const port = process.env.PORT || 4000;
    app.listen(port, () => console.log(`Backend on :${port}`));
  });
}

module.exports = { app, initDb };