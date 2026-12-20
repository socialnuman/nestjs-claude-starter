import { describe, expect, it } from '@jest/globals';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';

const jwt = new JwtService({
  secret: 'test-secret-test-secret-test-secret',
  verifyOptions: { algorithms: ['HS256'] },
});

function context(authorization?: string, isPublic = false) {
  const req: { headers: Record<string, string>; user?: unknown } = {
    headers: authorization ? { authorization } : {},
  };
  const reflector = {
    getAllAndOverride: () => isPublic,
  } as unknown as Reflector;
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { guard: new JwtAuthGuard(jwt, reflector), ctx, req };
}

describe('JwtAuthGuard', () => {
  it('lets @Public() routes through without a token', async () => {
    const { guard, ctx } = context(undefined, true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects a missing or non-bearer header', async () => {
    await expect(context().guard.canActivate(context().ctx)).rejects.toThrow(
      UnauthorizedException,
    );
    const basic = context('Basic abc');
    await expect(basic.guard.canActivate(basic.ctx)).rejects.toThrow(
      'Missing bearer token',
    );
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await new JwtService({
      secret: 'other-secret-other-secret-other',
    }).signAsync({ sub: 'u1', email: 'a@b.c' });
    const { guard, ctx } = context(`Bearer ${forged}`);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Invalid or expired token',
    );
  });

  it('rejects an unsigned (alg: none) token', async () => {
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: 'u1', email: 'a@b.c' })}.`;
    const { guard, ctx } = context(`Bearer ${none}`);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Invalid or expired token',
    );
  });

  it('rejects a validly signed token without the expected claims', async () => {
    const token = await jwt.signAsync({ foo: 'bar' });
    const { guard, ctx } = context(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Invalid or expired token',
    );
  });

  it('rejects an expired token', async () => {
    const expired = await jwt.signAsync(
      { sub: 'u1', email: 'a@b.c' },
      { expiresIn: -10 },
    );
    const { guard, ctx } = context(`Bearer ${expired}`);
    await expect(guard.canActivate(ctx)).rejects.toThrow(
      'Invalid or expired token',
    );
  });

  it('accepts a valid token and sets req.user', async () => {
    const token = await jwt.signAsync({ sub: 'u1', email: 'a@b.c' });
    const { guard, ctx, req } = context(`Bearer ${token}`);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'u1', email: 'a@b.c' });
  });
});
