import crypto from 'node:crypto';

export const PIN_REGEX = /^\d{6}$/;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const PIN_SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const ADMIN_SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_REGEX.test(pin);
}

export function deriveAesKey(rawSecret: string): Buffer {
  return crypto.createHash('sha256').update(rawSecret, 'utf8').digest();
}

export function hashSecretScrypt(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

export function verifySecretScrypt(value: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!salt || !expectedHex || !Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }
  const derived = crypto.scryptSync(value, salt, 64, { N, r, p });
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

export function hashPin(pin: string): string {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be exactly 6 numerical digits.');
  }
  return hashSecretScrypt(pin);
}

export function verifyPin(pin: string, storedHash: string): boolean {
  if (!isValidPin(pin)) {
    return false;
  }
  return verifySecretScrypt(pin, storedHash);
}

export function normalizeGiftCardCode(code: string): string {
  return code.trim().replace(/\s+/g, '').toUpperCase();
}

export function computeCodeDigest(code: string, keySecret: string): string {
  const normalized = normalizeGiftCardCode(code);
  return crypto.createHmac('sha256', deriveAesKey(keySecret)).update(normalized, 'utf8').digest('hex');
}

export function encryptGiftCardCode(plaintext: string, keySecret: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error('Gift card code cannot be empty.');
  }
  const key = deriveAesKey(keySecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptGiftCardCode(encryptedPayload: string, keySecret: string): string {
  const parts = encryptedPayload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted gift card payload.');
  }
  const iv = Buffer.from(parts[1], 'base64');
  const authTag = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');
  const key = deriveAesKey(keySecret);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export interface SignedSessionPayload {
  sub: string;
  email: string;
  scope: 'pin' | 'admin';
  exp: number;
  iat: number;
}

export function signSessionToken(
  data: { sub: string; email: string; scope: 'pin' | 'admin' },
  secret: string,
  ttlMs: number,
  nowMs = Date.now(),
): string {
  const payload: SignedSessionPayload = {
    sub: data.sub,
    email: data.email,
    scope: data.scope,
    iat: Math.floor(nowMs / 1000),
    exp: Math.floor((nowMs + ttlMs) / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string,
  expectedScope: 'pin' | 'admin',
  nowMs = Date.now(),
): SignedSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (parsed.scope !== expectedScope) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp * 1000 <= nowMs) return null;
    if (typeof parsed.sub !== 'string' || !parsed.sub) return null;
    return parsed;
  } catch {
    return null;
  }
}
