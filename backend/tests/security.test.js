const request = require('supertest');
const jwt = require('jsonwebtoken');
const { app, initDb } = require('../server');
const { pool } = require('../db');

const password = 'Test-only-842';
const prefix = Date.now().toString(36);
let owner;
let other;

async function createAccount(username) {
  const credentials = { username, password };
  const registration = await request(app).post('/api/auth/register').send(credentials).expect(201);
  const login = await request(app).post('/api/auth/login').send(credentials).expect(200);
  return { id: registration.body.id, username, ...login.body };
}

function access(req, token) {
  return req.set('Authorization', `Bearer ${token}`);
}

beforeAll(async () => {
  await initDb();
  owner = await createAccount(`sec_a_${prefix}`);
  other = await createAccount(`sec_b_${prefix}`);
});

afterAll(async () => {
  await pool.end();
});

test('SEC-01 rejects progress requests without an access token', async () => {
  await request(app).get('/api/progress').expect(401);
});

test('SEC-02 rejects a correctly signed access token past its expiration', async () => {
  const expired = jwt.sign({ sub: owner.id, username: owner.username },
    process.env.JWT_ACCESS_SECRET, { expiresIn: -60 });
  await access(request(app).get('/api/progress'), expired).expect(401);
});

test('SEC-03 rejects an untrusted signature and a changed access-token payload', async () => {
  const fixture = jwt.sign({ sub: owner.id, username: owner.username },
    'test-fixture-untrusted-key', { expiresIn: '5m' });
  await access(request(app).get('/api/progress'), fixture).expect(401);

  const [header, claims, signature] = owner.accessToken.split('.');
  const original = JSON.parse(Buffer.from(claims, 'base64url').toString('utf8'));
  const changed = Buffer.from(JSON.stringify({ ...original, username: 'test_fixture' }))
    .toString('base64url');
  await access(request(app).get('/api/progress'), `${header}.${changed}.${signature}`).expect(401);
});

test('SEC-04 rotates the refresh token and rejects its previous value', async () => {
  const endpoint = '/api/auth/refresh';
  const rotated = await request(app).post(endpoint).send({ refreshToken: owner.refreshToken })
    .expect(200);
  expect(typeof rotated.body.accessToken).toBe('string');
  expect(rotated.body.refreshToken).not.toBe(owner.refreshToken);
  await request(app).post(endpoint).send({ refreshToken: owner.refreshToken }).expect(401);
});

test('SEC-05 rejects refresh after server-side logout', async () => {
  await access(request(app).post('/api/auth/logout'), other.accessToken).expect(204);
  await request(app).post('/api/auth/refresh').send({ refreshToken: other.refreshToken }).expect(401);
});

test('SEC-06 keeps account progress separate and hides a foreign game', async () => {
  await pool.query(
    'INSERT INTO progress (user_id, current_level, best_score, stars_json) VALUES ($1, 1, 850, $2::jsonb)',
    [owner.id, JSON.stringify({ 1: 1 })]
  );
  const ownProgress = await access(request(app).get('/api/progress'), owner.accessToken).expect(200);
  expect(ownProgress.body.best_score).toBe(850);
  const game = await access(request(app).post('/api/games'), owner.accessToken)
    .send({ level: 1 }).expect(201);
  await access(request(app).post(`/api/games/${game.body.id}/moves`), other.accessToken)
    .send({ from: [0, 0], to: [0, 1], revision: 0 }).expect(404);
  const progress = await access(request(app).get(`/api/progress?userId=${owner.id}`), other.accessToken)
    .expect(200);
  expect(progress.body.best_score).toBe(0);
  expect(progress.body.stars_json).toEqual({});
});

test('SEC-07 handles a legitimate login containing an apostrophe as text', async () => {
  const account = await createAccount(`O'QA_${prefix}`);
  expect(typeof account.accessToken).toBe('string');
  await request(app).post('/api/auth/login').send({
    username: `${account.username}'`, password
  }).expect(401);
});

test('SEC-08 rejects HTML markup in a username', async () => {
  const response = await request(app).post('/api/auth/register')
    .send({ username: '<b>QA</b>', password }).expect(400);
  expect(response.body.error).toBe('invalid characters');
});

test('SEC-09 refuses a direct client write of score and stars', async () => {
  const response = await access(request(app).put('/api/progress'), owner.accessToken)
    .send({ level: 10, score: 999999, stars: { 10: 3 } }).expect(405);
  expect(response.headers.allow).toBe('GET');
});

test('API additional cases return structured errors and a typed game response', async () => {
  const malformed = await request(app).post('/api/auth/register')
    .set('Content-Type', 'application/json').send('{"username":').expect(400);
  expect(malformed.body.error).toBe('invalid JSON');

  const missing = await request(app).get('/api/unknown-route').expect(404);
  expect(missing.body.error).toBe('not found');

  const game = await access(request(app).post('/api/games'), owner.accessToken)
    .send({ level: 1 }).expect(201);
  expect(game.body).toEqual(expect.objectContaining({
    id: expect.any(String), revision: 0, board: expect.any(Array), score: 0,
    moves: 18, status: 'playing', reshuffled: false, stars: 0
  }));
  expect(game.body.board).toHaveLength(4);
  for (const row of game.body.board) {
    expect(row).toHaveLength(4);
    for (const tile of row) expect(typeof tile).toBe('string');
  }
  const missingMove = await access(request(app).post(`/api/games/${game.body.id}/moves`), owner.accessToken)
    .send({ revision: 0 }).expect(400);
  expect(missingMove.body.error).toBe('invalid move');
});
