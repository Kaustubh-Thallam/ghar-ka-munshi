import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

const SALT_BYTES = 16;
const KEY_LEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const STORED_HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

function deriveKey(pin: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(pin, salt, KEY_LEN, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = await deriveKey(pin, salt);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  if (!STORED_HASH_RE.test(storedHash)) {
    return false;
  }
  const [saltHex, expectedHex] = storedHash.split(':');
  if (!saltHex || !expectedHex) {
    return false;
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length !== SALT_BYTES || expected.length !== KEY_LEN) {
    return false;
  }
  const derived = await deriveKey(pin, salt);
  if (derived.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}
