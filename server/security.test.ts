import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCodeDigest,
  decryptGiftCode,
  encryptGiftCode,
  hashSecret,
  maskCodeHint,
  signSessionToken,
  validatePinFormat,
  verifySecret,
  verifySessionToken,
} from './security';

test('strict 6-digit PIN format validation accepts only 6 numeric digits', () => {
  assert.equal(validatePinFormat('000000'), true);
  assert.equal(validatePinFormat('482910'), true);
  assert.equal(validatePinFormat('12345'), false);
  assert.equal(validatePinFormat('1234567'), false);
  assert.equal(validatePinFormat('12a456'), false);
  assert.equal(validatePinFormat('12 456'), false);
  assert.equal(validatePinFormat(''), false);
});

test('salted scrypt hashing uses unique salts and verifies accurately', () => {
  const first = hashSecret('482910');
  const second = hashSecret('482910');
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(verifySecret('482910', first.hash, first.salt), true);
  assert.equal(verifySecret('482911', first.hash, first.salt), false);
});

test('AES-256-GCM encryption roundtrips and rejects tampering or wrong keys', () => {
  const key = 'rose-x-test-encryption-key-2027';
  const plaintext = 'AMZN-ROSE-2027-9988';
  const enc1 = encryptGiftCode(plaintext, key);
  const enc2 = encryptGiftCode(plaintext, key);

  // Random IV ensures distinct ciphertexts for identical plaintext
  assert.notEqual(enc1.iv, enc2.iv);
  assert.notEqual(enc1.ciphertext, enc2.ciphertext);
  assert.equal(decryptGiftCode(enc1, key), plaintext);

  // Tamper ciphertext
  const tamperedCiphertext = {
    ...enc1,
    ciphertext: Buffer.from('tampered-ciphertext').toString('base64'),
  };
  assert.throws(() => decryptGiftCode(tamperedCiphertext, key));

  // Tamper authTag
  const badTagBuf = Buffer.from(enc1.authTag, 'base64');
  badTagBuf[0] ^= 0xff;
  assert.throws(() => decryptGiftCode({ ...enc1, authTag: badTagBuf.toString('base64') }, key));

  // Wrong key
  assert.throws(() => decryptGiftCode(enc1, 'completely-different-key'));
});

test('normalized SHA-256 code digest detects duplicate gift codes across spacing and case', () => {
  const d1 = computeCodeDigest('AMZN-ROSE-2027-9988');
  const d2 = computeCodeDigest('  amzn rose_2027 9988  ');
  const d3 = computeCodeDigest('AMZN-ROSE-2027-9989');
  assert.equal(d1, d2);
  assert.notEqual(d1, d3);
  assert.equal(maskCodeHint('AMZN-ROSE-2027-9988'), '••••-9988');
});

test('HMAC session tokens enforce signature, expiry, scope isolation, and owner UID', () => {
  const secret = 'test-hmac-secret-key';
  const now = 1_750_000_000_000;
  const pinToken = signSessionToken(
    { scope: 'pin', uid: 'uid-alice', email: 'Alice@Example.com', ttlMs: 60_000, now },
    secret
  );

  // Valid check
  const ok = verifySessionToken(pinToken, 'pin', secret, { expectedUid: 'uid-alice', now: now + 10_000 });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.payload.email, 'alice@example.com');
  }

  // Scope isolation: pin token rejected for admin scope
  const wrongScope = verifySessionToken(pinToken, 'admin', secret, { now: now + 10_000 });
  assert.equal(wrongScope.valid, false);

  // UID isolation: Alice's pin token rejected for Bob
  const wrongOwner = verifySessionToken(pinToken, 'pin', secret, { expectedUid: 'uid-bob', now: now + 10_000 });
  assert.equal(wrongOwner.valid, false);

  // Expiry check
  const expired = verifySessionToken(pinToken, 'pin', secret, { expectedUid: 'uid-alice', now: now + 60_001 });
  assert.equal(expired.valid, false);

  // Signature tamper check
  const tampered = `${pinToken.slice(0, -2)}AA`;
  const badSig = verifySessionToken(tampered, 'pin', secret, { expectedUid: 'uid-alice', now: now + 10_000 });
  assert.equal(badSig.valid, false);
});
