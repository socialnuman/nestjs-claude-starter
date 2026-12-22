import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { ChildProcess, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createServer } from 'node:net';
import pg from 'pg';
import request from 'supertest';

/**
 * Black-box e2e: starts the compiled app (dist/main.js) as a real process and calls it over HTTP.
 * Why not Test.createTestingModule? Nest 12 is ESM-only, but @nestjs/throttler 6.x is still CommonJS,
 * and Jest's module loader can't load that mix. Running the real build sidesteps it and tests what ships.
 * Needs: `npm run build` (the test:e2e script does it) and the DBs from .env running.
 */
// Jest sandboxes process.env, so read .env into a plain object instead of process.loadEnvFile().
// Real env vars win over .env, so you can point the test at other DBs without editing .env.
const env: Record<string, string | undefined> = {
  ...(existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}),
  ...process.env,
};

const email = `e2e-${Date.now()}@example.com`;
let app: ChildProcess;
let api: ReturnType<typeof request>;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (app.exitCode !== null) throw new Error('App exited during startup');
    try {
      if ((await fetch(`${baseUrl}/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('App did not become healthy in time');
}

describe('App (e2e)', () => {
  beforeAll(async () => {
    const port = await freePort();
    const baseUrl = `http://localhost:${port}`;
    app = spawn(process.execPath, ['dist/main.js'], {
      env: { ...env, PORT: String(port) },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    await waitForHealth(baseUrl);
    api = request(baseUrl);
  });

  afterAll(async () => {
    app?.kill();
    const db = new pg.Client({
      host: env.DB_HOST,
      port: Number(env.DB_PORT),
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    });
    await db.connect();
    await db.query('DELETE FROM users WHERE email = $1', [email]);
    await db.end();
  });

  it('GET /health is public and reports Postgres, Mongo and Redis up', async () => {
    const res = await api.get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info).toMatchObject({
      postgres: { status: 'up' },
      mongodb: { status: 'up' },
      redis: { status: 'up' },
    });
  });

  it('serves Swagger at /docs', async () => {
    await api.get('/docs').expect(200);
  });

  it('sets security headers (helmet)', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('shapes errors as { statusCode, error, message, path, timestamp }', async () => {
    const res = await api.get('/does-not-exist').expect(404);
    expect(res.body).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: expect.any(String),
      path: '/does-not-exist',
      timestamp: expect.any(String),
    });
  });

  it('protects routes by default (401 without a token)', async () => {
    const res = await api.get('/auth/me').expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, path: '/auth/me' });
  });

  it('validates the register body', async () => {
    const res = await api
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'short', extra: true })
      .expect(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('registers, logs in and reads the current user', async () => {
    const registered = await api
      .post('/auth/register')
      .send({ email: email.toUpperCase(), password: 'password123' })
      .expect(201);
    expect(registered.body).toMatchObject({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: expect.any(Number),
    });

    // Emails are normalised, so a different case is still a duplicate.
    await api
      .post('/auth/register')
      .send({ email, password: 'password123' })
      .expect(409);

    await api
      .post('/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);

    const login = await api
      .post('/auth/login')
      .send({ email, password: 'password123' })
      .expect(200);

    const me = await api
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ id: expect.any(String), email });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('rejects a tampered token', async () => {
    await api
      .get('/auth/me')
      .set('Authorization', 'Bearer not.a.jwt')
      .expect(401);
  });

  it('rate-limits login (429 after 5 attempts per minute)', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await api
        .post('/auth/login')
        .send({ email, password: 'wrong-password' });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
  });
});
