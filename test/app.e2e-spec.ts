import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

// Needs the databases from .env to be running and migrated (npm run migration:run).
describe('App (e2e)', () => {
  let app: INestApplication;
  let apiKey: string;
  const name = `e2e-product-${Date.now()}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    apiKey = app.get(ConfigService).getOrThrow<string>('API_KEY');
  });

  afterAll(async () => {
    await app
      .get(DataSource)
      .query('DELETE FROM products WHERE name = $1', [name]);
    await app.close();
  });

  it('GET /health is public and reports both databases up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info).toMatchObject({
      postgres: { status: 'up' },
      mongodb: { status: 'up' },
    });
  });

  it('rejects requests without an API key', async () => {
    const res = await request(app.getHttpServer()).get('/products').expect(401);
    expect(res.body).toMatchObject({ statusCode: 401, path: '/products' });
  });

  it('validates the body (400 on unknown or invalid fields)', async () => {
    const res = await request(app.getHttpServer())
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name: '', priceCents: -1, hacker: true })
      .expect(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('creates, fetches, lists and rejects duplicate products', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name, priceCents: 1234 })
      .expect(201);
    expect(created.body).toMatchObject({
      id: expect.any(Number),
      name,
      priceCents: 1234,
    });

    await request(server)
      .get(`/products/${created.body.id}`)
      .set('x-api-key', apiKey)
      .expect(200);

    const list = await request(server)
      .get('/products?page=1&limit=5')
      .set('x-api-key', apiKey)
      .expect(200);
    expect(list.body).toMatchObject({
      page: 1,
      limit: 5,
      total: expect.any(Number),
    });

    await request(server)
      .post('/products')
      .set('x-api-key', apiKey)
      .send({ name, priceCents: 1 })
      .expect(409);
  });

  it('returns 400 for an invalid ObjectId', async () => {
    await request(app.getHttpServer())
      .get('/audit-logs/not-an-id')
      .set('x-api-key', apiKey)
      .expect(400);
  });
});
