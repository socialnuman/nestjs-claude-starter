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
 * Needs: `npm run build` (the test:e2e script does it) and the DBs from .env, migrated.
 */
// Jest sandboxes process.env, so read .env into a plain object instead of process.loadEnvFile().
const env: Record<string, string | undefined> = {
  ...process.env,
  ...(existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}),
};

const apiKey = env.API_KEY ?? '';
const name = `e2e-product-${Date.now()}`;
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
    await db.query('DELETE FROM products WHERE name = $1', [name]);
    await db.end();
  });

  it('GET /health is public and reports both databases up', async () => {
    const res = await api.get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info).toMatchObject({
      postgres: { status: 'up' },
      mongodb: { status: 'up' },
    });
  });

  it('serves Swagger at /docs', async () => {
    await api.get('/docs').expect(200);
  });

  it('rejects requests without an API key', async () => {
    const res = await api.get('/products').expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, path: '/products' });
  });

  it('validates the body (400 on unknown or invalid fields)', async () => {
    const res = await api
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name: '', priceCents: -1, hacker: true })
      .expect(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('creates, fetches, lists and rejects duplicate products', async () => {
    const created = await api
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name, priceCents: 1234 })
      .expect(201);
    expect(created.body).toMatchObject({
      id: expect.any(Number),
      name,
      priceCents: 1234,
    });

    await api
      .get(`/products/${created.body.id}`)
      .set('x-api-key', apiKey)
      .expect(200);

    const list = await api
      .get('/products?page=1&limit=5')
      .set('x-api-key', apiKey)
      .expect(200);
    expect(list.body).toMatchObject({
      page: 1,
      limit: 5,
      total: expect.any(Number),
    });

    await api
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name, priceCents: 1 })
      .expect(409);

    // Creating a product writes an audit log to MongoDB.
    const logs = await api
      .get('/audit-logs')
      .set('x-api-key', apiKey)
      .expect(200);
    expect(logs.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'product.created',
          entityId: String(created.body.id),
        }),
      ]),
    );
  });

  it('returns 400 for an invalid ObjectId', async () => {
    await api.get('/audit-logs/not-an-id').set('x-api-key', apiKey).expect(400);
  });
});
