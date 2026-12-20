import { describe, expect, it, jest } from '@jest/globals';
import { HealthIndicatorService } from '@nestjs/terminus';
import type { Redis } from 'ioredis';
import { RedisHealthIndicator } from './redis.health.js';

function indicatorWith(ping: () => Promise<string>) {
  const redis = { ping: jest.fn(ping) } as unknown as Redis;
  return new RedisHealthIndicator(redis, new HealthIndicatorService());
}

describe('RedisHealthIndicator', () => {
  it('is up when PING answers', async () => {
    const result = await indicatorWith(() => Promise.resolve('PONG')).pingCheck(
      'redis',
    );
    expect(result).toEqual({ redis: { status: 'up' } });
  });

  it('is down when PING fails', async () => {
    const result = await indicatorWith(() =>
      Promise.reject(new Error('ECONNREFUSED')),
    ).pingCheck('redis');
    expect(result).toEqual({
      redis: { status: 'down', message: 'ECONNREFUSED' },
    });
  });

  it('is down when PING hangs past the timeout', async () => {
    const result = await indicatorWith(() => new Promise(() => {})).pingCheck(
      'redis',
      10,
    );
    expect(result).toEqual({
      redis: { status: 'down', message: 'PING timed out' },
    });
  });
});
