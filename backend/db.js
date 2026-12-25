const { Pool } = require('pg');
const { PGlite } = require('@electric-sql/pglite');
const path = require('node:path');

// Local development uses a private, persistent PostgreSQL database.
// CI and deployments can still use a PostgreSQL server through DATABASE_URL.
const localData = process.env.PGLITE_DATA_DIR || path.join(__dirname, '.data', 'postgres');
const embedded = !process.env.DATABASE_URL && new PGlite(
  process.env.NODE_ENV === 'test' ? 'memory://' : localData
);
const pool = embedded
  ? {
      query: (sql, params) => embedded.query(sql, params),
      end: () => embedded.close()
    }
  : new Pool({ connectionString: process.env.DATABASE_URL });

async function initDb() {
  const schema = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      username VARCHAR(50) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      refresh_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS progress (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      current_level INT DEFAULT 1,
      best_score INT DEFAULT 0,
      stars_json JSONB DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS game_runs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      level INT NOT NULL,
      revision INT NOT NULL DEFAULT 0,
      state JSONB NOT NULL,
      last_move JSONB,
      finished_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS game_runs_user_idx ON game_runs (user_id);
  `;
  if (embedded) {
    await embedded.exec(schema);
  } else {
    await pool.query(schema);
  }
}

module.exports = { pool, initDb };
