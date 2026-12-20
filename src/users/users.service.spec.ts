import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { User } from './entities/user.entity.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  const repo = {
    create: jest.fn((u: Partial<User>) => u),
    save: jest.fn<(u: Partial<User>) => Promise<User>>(),
    findOne: jest.fn<(opts: unknown) => Promise<User | null>>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: repo },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('create saves the user and never returns the hash', async () => {
    repo.save.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      passwordHash: 'h',
    } as User);
    const user = await service.create('a@b.c', 'h');
    expect(user).toEqual({ id: 'u1', email: 'a@b.c' });
  });

  it('create maps a unique violation to 409', async () => {
    repo.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('dup'), { code: '23505' }),
      ),
    );
    await expect(service.create('a@b.c', 'h')).rejects.toThrow(
      ConflictException,
    );
  });

  it('findByEmailWithPassword explicitly selects the hash', async () => {
    repo.findOne.mockResolvedValue(null);
    await service.findByEmailWithPassword('  A@B.c ');
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { email: 'a@b.c' },
      select: { id: true, email: true, passwordHash: true },
    });
  });

  it('findById throws 404 when missing', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.findById('nope')).rejects.toThrow(NotFoundException);
  });
});
