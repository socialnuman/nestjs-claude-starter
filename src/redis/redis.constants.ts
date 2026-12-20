/** DI token for the shared ioredis client: `constructor(@Inject(REDIS) private readonly redis: Redis) {}`. */
export const REDIS = Symbol('REDIS');
