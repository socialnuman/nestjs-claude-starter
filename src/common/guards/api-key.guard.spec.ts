import { describe, expect, it } from '@jest/globals';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ApiKeyGuard } from './api-key.guard.js';

const KEY = 'a-test-key-of-16-chars-plus';

function contextWith(apiKey: string | undefined): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ header: () => apiKey }) }),
  } as unknown as ExecutionContext;
}

function guard(isPublic = false) {
  const reflector = {
    getAllAndOverride: () => isPublic,
  } as unknown as Reflector;
  const config = { getOrThrow: () => KEY } as unknown as ConfigService;
  return new ApiKeyGuard(reflector, config);
}

describe('ApiKeyGuard', () => {
  it('allows @Public() routes without a key', () => {
    expect(guard(true).canActivate(contextWith(undefined))).toBe(true);
  });

  it('allows a correct key', () => {
    expect(guard().canActivate(contextWith(KEY))).toBe(true);
  });

  it('rejects a missing or wrong key', () => {
    expect(() => guard().canActivate(contextWith(undefined))).toThrow(
      UnauthorizedException,
    );
    expect(() => guard().canActivate(contextWith('wrong'))).toThrow(
      UnauthorizedException,
    );
  });
});
