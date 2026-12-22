import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { normaliseEmail } from '../common/transforms/normalise-email.js';
import { User } from './entities/user.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async create(email: string, passwordHash: string): Promise<User> {
    try {
      const { passwordHash: _hash, ...user } = await this.users.save(
        this.users.create({ email: normaliseEmail(email), passwordHash }),
      );
      return user as User;
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        (err.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }
  }

  /** The only read that loads the password hash: used by login. */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.users.findOne({
      where: { email: normaliseEmail(email) },
      select: { id: true, email: true, passwordHash: true },
    });
  }

  async findById(id: string): Promise<User> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
