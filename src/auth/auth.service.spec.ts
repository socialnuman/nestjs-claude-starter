import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import type { User } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { hashPassword } from './password.js';

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;
  const users = {
    create: jest.fn<UsersService['create']>(),
    findByEmailWithPassword: jest.fn<UsersService['findByEmailWithPassword']>(),
    findById: jest.fn<UsersService['findById']>(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        {
          provide: JwtService,
          useValue: new JwtService({ secret: 's'.repeat(32) }),
        },
        { provide: ConfigService, useValue: { getOrThrow: () => 3600 } },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
    jwt = moduleRef.get(JwtService);
  });

  it('register hashes the password and returns a token for the new user', async () => {
    users.create.mockResolvedValue({ id: 'u1', email: 'a@b.c' } as User);
    const res = await service.register({
      email: 'a@b.c',
      password: 'password123',
    });

    const [, storedHash] = users.create.mock.calls[0];
    expect(storedHash).toMatch(/^scrypt\$/);
    expect(storedHash).not.toContain('password123');
    expect(res).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600 });
    expect(jwt.decode(res.accessToken)).toMatchObject({
      sub: 'u1',
      email: 'a@b.c',
    });
  });

  it('register passes through a duplicate-email conflict', async () => {
    users.create.mockRejectedValue(new ConflictException());
    await expect(
      service.register({ email: 'a@b.c', password: 'password123' }),
    ).rejects.toThrow(ConflictException);
  });

  it('login returns a token for the right password', async () => {
    users.findByEmailWithPassword.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      passwordHash: await hashPassword('password123'),
    } as User);
    const res = await service.login({
      email: 'a@b.c',
      password: 'password123',
    });
    expect(jwt.decode(res.accessToken)).toMatchObject({ sub: 'u1' });
  });

  it('login gives the same 401 for a wrong password and an unknown email', async () => {
    users.findByEmailWithPassword.mockResolvedValueOnce({
      id: 'u1',
      email: 'a@b.c',
      passwordHash: await hashPassword('password123'),
    } as User);
    const wrong = service.login({ email: 'a@b.c', password: 'nope' });
    await expect(wrong).rejects.toThrow(UnauthorizedException);
    await expect(wrong).rejects.toThrow('Invalid email or password');

    users.findByEmailWithPassword.mockResolvedValueOnce(null);
    await expect(
      service.login({ email: 'ghost@b.c', password: 'password123' }),
    ).rejects.toThrow('Invalid email or password');
  });
});
