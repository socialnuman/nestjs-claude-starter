import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';

// Used only by the TypeORM CLI (migrations). The app itself connects via TypeOrmModule in AppModule.
// The CLI runs against the compiled files in dist/ (see the migration:* scripts in package.json).
if (existsSync('.env')) process.loadEnvFile('.env');

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: [join(import.meta.dirname, '..', '**', '*.entity.js')],
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
  synchronize: false,
  uuidExtension: 'pgcrypto',
});
