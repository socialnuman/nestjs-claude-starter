import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';

/**
 * Global guard: every route needs a valid `x-api-key` header unless marked @Public().
 * Skeleton for a real auth guard (swap the check for JWT verification later).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const provided =
      context.switchToHttp().getRequest<Request>().header('x-api-key') ?? '';
    const expected = this.config.getOrThrow<string>('API_KEY');
    if (!safeEqual(provided, expected))
      throw new UnauthorizedException('Invalid or missing API key');
    return true;
  }
}

// Constant-time comparison so response timing doesn't leak how much of the key matched.
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
