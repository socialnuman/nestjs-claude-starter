import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { REDIS } from './redis.constants.js';

/** One shared Redis connection for the whole app, closed cleanly on shutdown. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
          // Fail a command after a few reconnect attempts instead of hanging forever.
          maxRetriesPerRequest: 3,
        });
        // ioredis reconnects by itself; log errors instead of "Unhandled error event".
        const logger = new Logger('Redis');
        redis.on('error', (err) => logger.warn(err.message));
        return redis;
      },
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown() {
    await this.redis.quit();
  }
}
