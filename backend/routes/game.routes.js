const express = require('express');
const { pool } = require('../db');
const { authMiddleware } = require('../middleware');
const asyncHandler = require('../async-handler');

const router = express.Router();
const engine = Promise.all([
  import('../../frontend/game/board.js'),
  import('../../frontend/game/levels.js'),
  import('../../frontend/game/scoring.js')
]).then(([board, levels, scoring]) => ({ ...board, ...levels, ...scoring }));

function isPosition(position) {
  return Array.isArray(position) && position.length === 2 && position.every(Number.isInteger);
}

function view(run) {
  return { id: run.id, level: run.level, revision: run.revision, ...run.state };
}

async function findRun(id, userId) {
  const { rows } = await pool.query(
    'SELECT * FROM game_runs WHERE id = $1 AND user_id = $2', [id, userId]);
  return rows[0];
}

function isRetry(run, move, revision) {
  return run.revision === revision + 1 &&
    JSON.stringify(run.last_move) === JSON.stringify(move);
}

router.use(authMiddleware);

router.post('/', asyncHandler(async (req, res) => {
  const { LEVELS, createBoard } = await engine;
  const level = LEVELS.find(candidate => candidate.id === req.body?.level);
  if (!level || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ error: 'invalid level' });
  }
  const state = {
    board: createBoard(level.rows, level.cols, level.blocked),
    moves: level.moves, score: 0, stars: 0, status: 'playing', reshuffled: false
  };
  await pool.query(
    `DELETE FROM game_runs WHERE user_id = $1 AND finished_at IS NULL
     AND updated_at < NOW() - INTERVAL '1 day'`, [req.user.id]);
  const { rows } = await pool.query(
    `INSERT INTO game_runs (user_id, level, state) VALUES ($1, $2, $3::jsonb) RETURNING *`,
    [req.user.id, level.id, JSON.stringify(state)]);
  res.status(201).json(view(rows[0]));
}));

router.post('/:id/moves', asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
    return res.status(404).json({ error: 'game not found' });
  }
  const { from, to, revision } = req.body || {};
  if (!isPosition(from) || !isPosition(to) || !Number.isInteger(revision) ||
      revision < 0 || Object.keys(req.body).length !== 3) {
    return res.status(400).json({ error: 'invalid move' });
  }
  const move = [from, to];
  const userId = req.user.id;
  const run = await findRun(id, userId);
  if (!run) return res.status(404).json({ error: 'game not found' });
  if (isRetry(run, move, revision)) return res.json(view(run));
  if (run.revision !== revision || run.finished_at) {
    return res.status(409).json({ error: 'game changed' });
  }

  const { LEVELS, canSwap, swapForMatch, resolve, hasMoves, createBoard, getStars } = await engine;
  const { rows, cols, goal, blocked } = LEVELS.find(level => level.id === run.level);
  if (!canSwap(run.state.board, from, to)) return res.status(422).json({ error: 'invalid move' });
  const swapped = swapForMatch(run.state.board, rows, cols, from, to);
  const resolved = swapped ? resolve(swapped, rows, cols, blocked) :
    { board: run.state.board, gained: 0 };
  const score = run.state.score + resolved.gained;
  const moves = run.state.moves - 1;
  const status = score >= goal ? 'won' : moves === 0 ? 'lost' : 'playing';
  const reshuffled = status === 'playing' && !hasMoves(resolved.board, rows, cols);
  const stars = status === 'won' ? getStars(score, goal) : 0;
  const state = {
    board: reshuffled ? createBoard(rows, cols, blocked) : resolved.board,
    moves, score, stars, status, reshuffled, matched: Boolean(swapped)
  };

  // Commit the board revision and final progress together, even across tabs or retries.
  const { rows: saved } = await pool.query(
    `WITH advanced AS (
       UPDATE game_runs SET state = $4::jsonb, last_move = $5::jsonb, revision = revision + 1,
         finished_at = CASE WHEN $6::boolean THEN NOW() END, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revision = $3 AND finished_at IS NULL
       RETURNING *
     ), recorded AS (
       INSERT INTO progress (user_id, current_level, best_score, stars_json)
       SELECT user_id, CASE WHEN $7::int > 0 THEN level ELSE 1 END, $8::int,
              CASE WHEN $7::int > 0 THEN jsonb_build_object(level::text, $7::int)
                   ELSE '{}'::jsonb END
       FROM advanced WHERE finished_at IS NOT NULL
       ON CONFLICT (user_id) DO UPDATE SET
         best_score = GREATEST(progress.best_score, EXCLUDED.best_score),
         current_level = GREATEST(progress.current_level, EXCLUDED.current_level),
         stars_json = CASE WHEN $7::int > 0 THEN jsonb_set(
           progress.stars_json, ARRAY[$9::text],
           to_jsonb(GREATEST(
             CASE WHEN progress.stars_json->>$9::text IN ('1','2','3')
                  THEN (progress.stars_json->>$9::text)::int ELSE 0 END,
             $7::int
           ))
         ) ELSE progress.stars_json END,
         updated_at = NOW()
     )
     SELECT * FROM advanced`,
    [id, userId, revision, JSON.stringify(state), JSON.stringify(move),
      status !== 'playing', stars, score, String(run.level)]);
  if (saved.length) return res.json(view(saved[0]));

  const current = await findRun(id, userId);
  if (current && isRetry(current, move, revision)) return res.json(view(current));
  return res.status(409).json({ error: 'game changed' });
}));

module.exports = router;
