import { describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from '../../src/modules/auth/pin.js';

describe('PIN scrypt helper', () => {
  it('hashes a 4-digit PIN into saltHex:hashHex and verifies it', async () => {
    const hash = await hashPin('4829');
    expect(hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);

    await expect(verifyPin('4829', hash)).resolves.toBe(true);
    await expect(verifyPin('4820', hash)).resolves.toBe(false);
    await expect(verifyPin('1234', hash)).resolves.toBe(false);
  });

  it('uses a random 16-byte salt per hash call', async () => {
    const hashA = await hashPin('4829');
    const hashB = await hashPin('4829');

    expect(hashA).not.toBe(hashB);
    await expect(verifyPin('4829', hashA)).resolves.toBe(true);
    await expect(verifyPin('4829', hashB)).resolves.toBe(true);
  });

  it('returns false for malformed stored hashes without throwing', async () => {
    await expect(verifyPin('4829', '')).resolves.toBe(false);
    await expect(verifyPin('4829', 'not-a-hash')).resolves.toBe(false);
    await expect(verifyPin('4829', 'abcd:ef01')).resolves.toBe(false);
    await expect(verifyPin('4829', `${'z'.repeat(32)}:${'0'.repeat(128)}`)).resolves.toBe(
      false,
    );
  });
});
