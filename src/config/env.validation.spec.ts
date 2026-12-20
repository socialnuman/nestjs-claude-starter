import 'reflect-metadata'; // class-transformer needs it; Nest normally loads it for us.
import { describe, expect, it } from '@jest/globals';
import { NodeEnv, validateEnv } from './env.validation.js';

const valid = {
  DB_HOST: 'localhost',
  DB_USER: 'postgres',
  DB_PASSWORD: '',
  DB_NAME: 'app',
  MONGO_URI: 'mongodb://localhost:27017/app',
  REDIS_URL: 'redis://localhost:6379',
};

describe('validateEnv', () => {
  it('applies defaults and converts numbers', () => {
    const env = validateEnv({ ...valid, DB_PORT: '5433' });
    expect(env).toMatchObject({
      NODE_ENV: NodeEnv.Development,
      PORT: 8000,
      DB_PORT: 5433,
    });
  });

  it('rejects a missing required variable', () => {
    const { MONGO_URI: _omit, ...missing } = valid;
    expect(() => validateEnv(missing)).toThrow(/MONGO_URI/);
  });

  it('rejects an invalid value', () => {
    expect(() => validateEnv({ ...valid, PORT: '99999' })).toThrow(/PORT/);
  });
});
