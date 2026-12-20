import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/** What the JwtAuthGuard puts on `req.user` after verifying the token. */
export interface AuthUser {
  id: string;
  email: string;
}

/** `@CurrentUser() user: AuthUser` in a protected handler. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<{ user: AuthUser }>().user,
);
