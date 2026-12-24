const request = require('supertest');
const { app, initDb } = require('../server');
const { pool } = require('../db');

beforeAll(async () => {
  await initDb();
});
afterAll(async () => {
  await pool.end();
});

let access, refresh;
const username = `u_${Date.now()}`;

test('TC-01 register -> 201', async () => {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ username, password: 'Pass123' });
  expect(res.status).toBe(201);
});

test('TC-06 login -> 200 + tokens', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ username, password: 'Pass123' });
  expect(res.status).toBe(200);
  access = res.body.accessToken;
  refresh = res.body.refreshToken;
});

test('TC-09 progress without token -> 401', async () => {
  const res = await request(app).get('/api/progress');
  expect(res.status).toBe(401);
});

test('TC-12 refresh -> 200', async () => {
  const res = await request(app)
    .post('/api/auth/refresh')
    .send({ refreshToken: refresh });
  expect(res.status).toBe(200);
  refresh = res.body.refreshToken;
});

test('TC-14 logout -> 204', async () => {
  const res = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${access}`);
  expect(res.status).toBe(204);
});

test('TC-13 refresh after logout -> 401', async () => {
  const res = await request(app)
    .post('/api/auth/refresh')
    .send({ refreshToken: refresh });
  expect(res.status).toBe(401);
});

test('invalid input types receive a client error', async () => {
  const response = await request(app).post('/api/auth/register')
    .send({ username: 1234, password: ['a', 'b', 'c', 'd', 'e', 'f'] });
  expect(response.status).toBe(400);
});

test('concurrent refreshes rotate the session only once', async () => {
  const login = await request(app).post('/api/auth/login')
    .send({ username, password: 'Pass123' });
  const token = login.body.refreshToken;
  const responses = await Promise.all([1, 2].map(() =>
    request(app).post('/api/auth/refresh').send({ refreshToken: token })));
  expect(responses.map(response => response.status).sort()).toEqual([200, 401]);
});


async function startGame(level) {
  const response = await request(app).post('/api/games')
    .set('Authorization', `Bearer ${access}`).send({ level }).expect(201);
  return response.body;
}

function play(game, move) {
  return request(app).post(`/api/games/${game.id}/moves`)
    .set('Authorization', `Bearer ${access}`)
    .send({ ...move, revision: game.revision });
}

async function winningMove(game) {
  const { swapForMatch } = await import('../../frontend/game/board.js');
  const { board } = game;
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r].length; c++) {
      for (const to of [[r + 1, c], [r, c + 1]]) {
        const from = [r, c];
        if (swapForMatch(board, board.length, board[0].length, from, to)) return { from, to };
      }
    }
  }
  throw new Error('Expected a playable board');
}

test('direct progress writes and user-supplied scores are rejected', async () => {
  await request(app).put('/api/progress').set('Authorization', `Bearer ${access}`)
    .send({ level: 10, score: 999999, stars: { 10: 3 } }).expect(405);
  const game = await startGame(1);
  const move = await winningMove(game);
  await play(game, { ...move, score: 999999 }).expect(400);
  const response = await play(game, move).expect(200);
  expect(response.body.score).toBeLessThan(999999);
  expect(response.body.moves).toBe(game.moves - 1);
});

test('server counts a duplicate move once and rejects a different stale move', async () => {
  const game = await startGame(2);
  const move = await winningMove(game);
  const responses = await Promise.all([play(game, move), play(game, move)]);
  expect(responses.map(response => response.status)).toEqual([200, 200]);
  expect(responses[0].body).toEqual(responses[1].body);
  expect(responses[0].body.revision).toBe(1);
  await play(game, { from: move.to, to: move.from }).expect(409);
});

test('two completed games preserve both ratings and publish the verified record', async () => {
  async function finish(level) {
    let game = await startGame(level);
    while (game.status === 'playing') {
      game = (await play(game, await winningMove(game)).expect(200)).body;
    }
    expect(game.status).toBe('won');
    return game;
  }
  const [first, second] = await Promise.all([finish(1), finish(2)]);
  const progress = await request(app).get('/api/progress')
    .set('Authorization', `Bearer ${access}`).expect(200);
  expect(progress.body.stars_json).toEqual({ 1: first.stars, 2: second.stars });
  expect(progress.body.best_score).toBe(Math.max(first.score, second.score));
  const ranking = await request(app).get('/api/leaderboard').expect(200);
  expect(ranking.body.find(entry => entry.username === username)).toEqual({
    username, score: progress.body.best_score, level: 2
  });
});

test('a different account cannot advance a game', async () => {
  const game = await startGame(1);
  const other = { username: 'other_' + Date.now(), password: 'Pass123' };
  await request(app).post('/api/auth/register').send(other).expect(201);
  const login = await request(app).post('/api/auth/login').send(other).expect(200);
  await request(app).post(`/api/games/${game.id}/moves`)
    .set('Authorization', `Bearer ${login.body.accessToken}`)
    .send({ ...(await winningMove(game)), revision: 0 }).expect(404);
});

test('an invalid swap leaves the revision and move count unchanged', async () => {
  const game = await startGame(1);
  await play(game, { from: [0, 0], to: [3, 3] }).expect(422);
  const result = await play(game, await winningMove(game)).expect(200);
  expect(result.body.revision).toBe(1);
  expect(result.body.moves).toBe(game.moves - 1);
});
