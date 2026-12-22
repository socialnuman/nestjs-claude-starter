import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// scrypt is built into Node (no native addon to install) and memory-hard like argon2.
// N=2^15, r=8, p=3 is one of OWASP's equivalent recommended settings, using ~32 MB per hash
// (N=2^17, p=1 is as strong but needs 128 MB, which a login flood could turn into memory pressure).
const PARAMS = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;

function derive(password: string, salt: Buffer, length: number) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, length, PARAMS, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

/** Returns `scrypt$<salt>$<key>` (base64), safe to store. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Constant-time comparison; false for anything malformed. */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [algo, salt, key] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(
    password,
    Buffer.from(salt, 'base64'),
    expected.length,
  );
  return timingSafeEqual(actual, expected);
}
