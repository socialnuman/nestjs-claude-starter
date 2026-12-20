import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { JwtPayload } from '../common/guards/jwt-auth.guard.js';
import type { User } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { TokenResponseDto } from './dto/token-response.dto.js';
import { hashPassword, verifyPassword } from './password.js';

@Injectable()
export class AuthService {
  // Verified against when the email is unknown, so "no such user" takes as long as "wrong password".
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<TokenResponseDto> {
    const user = await this.users.create(
      dto.email,
      await hashPassword(dto.password),
    );
    return this.issueToken(user);
  }

  async login(dto: LoginDto): Promise<TokenResponseDto> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    const ok = await verifyPassword(
      dto.password,
      user?.passwordHash ??
        (await (this.dummyHash ??= hashPassword('timing-equaliser'))),
    );
    // Same message for unknown email and wrong password: don't reveal which emails exist.
    if (!user || !ok)
      throw new UnauthorizedException('Invalid email or password');
    return this.issueToken(user);
  }

  me(userId: string): Promise<User> {
    return this.users.findById(userId);
  }

  private async issueToken(user: Pick<User, 'id' | 'email'>) {
    const payload: JwtPayload = { sub: user.id, email: user.email };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer' as const,
      expiresIn: this.config.getOrThrow<number>('JWT_EXPIRES_IN'),
    };
  }
}
