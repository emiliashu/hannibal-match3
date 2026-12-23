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

test('TC-15 save progress -> 200', async () => {
  const res = await request(app)
    .put('/api/progress')
    .set('Authorization', `Bearer ${access}`)
    .send({ level: 2, score: 2500, stars: { 1: 3, 2: 2 } });
  expect(res.status).toBe(200);
});

test('TC-16 negative score -> 400', async () => {
  const res = await request(app)
    .put('/api/progress')
    .set('Authorization', `Bearer ${access}`)
    .send({ level: 2, score: -100 });
  expect(res.status).toBe(400);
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