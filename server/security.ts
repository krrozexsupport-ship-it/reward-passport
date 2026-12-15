import crypto from 'node:crypto';

export const PIN_REGEX = /^\d{6}$/;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const PIN_SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
}

export interface SessionTokenPayload {
  scope: 'pin' | 'admin';
  uid: string;
  email: string;
  iat: number;
  exp: number;
  nonce: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) && normalized.length <= 254;
}

export function validatePinFormat(pin: string): boolean {
  return typeof pin === 'string' && PIN_REGEX.test(pin);
}

export function hashSecret(secret: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, usedSalt, 64, { N: 16384, r: 8, p: 1 });
  return {
    hash: derived.toString('hex'),
    salt: usedSalt,
  };
}

export function verifySecret(secret: string, storedHash: string, storedSalt: string): boolean {
  if (!secret || !storedHash || !storedSalt) return false;
  try {
    const derived = crypto.scryptSync(secret, storedSalt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function deriveAesKey(keyMaterial: string | Buffer): Buffer {
  if (Buffer.isBuffer(keyMaterial) && keyMaterial.length === 32) {
    return keyMaterial;
  }
  if (typeof keyMaterial === 'string') {
    const trimmed = keyMaterial.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    return crypto.createHash('sha256').update(trimmed, 'utf8').digest();
  }
  return crypto.createHash('sha256').update(keyMaterial).digest();
}

export function encryptGiftCode(plaintext: string, keyMaterial: string | Buffer): EncryptedPayload {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error('Gift code cannot be empty.');
  }
  const key = deriveAesKey(keyMaterial);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

export function decryptGiftCode(payload: EncryptedPayload, keyMaterial: string | Buffer): string {
  const key = deriveAesKey(keyMaterial);
  const iv = Buffer.from(payload.iv, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  if (iv.length !== 12 || authTag.length !== 16) {
    throw new Error('Malformed encrypted payload.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function computeCodeDigest(code: string): string {
  const normalized = code.replace(/[\s\-_]+/g, '').toUpperCase();
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function maskCodeHint(code: string): string {
  const trimmed = code.trim();
  if (trimmed.length <= 4) {
    return '••••';
  }
  return `••••-${trimmed.slice(-4).toUpperCase()}`;
}

export function signSessionToken(
  params: {
    scope: 'pin' | 'admin';
    uid: string;
    email: string;
    ttlMs?: number;
    now?: number;
  },
  signingSecret: string | Buffer
): string {
  const now = params.now ?? Date.now();
  const ttlMs = params.ttlMs ?? (params.scope === 'pin' ? PIN_SESSION_TTL_MS : ADMIN_SESSION_TTL_MS);
  const payload: SessionTokenPayload = {
    scope: params.scope,
    uid: params.uid,
    email: normalizeEmail(params.email),
    iat: now,
    exp: now + ttlMs,
    nonce: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', signingSecret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  expectedScope: 'pin' | 'admin',
  signingSecret: string | Buffer,
  options?: { expectedUid?: string; now?: number }
): { valid: true; payload: SessionTokenPayload } | { valid: false; reason: string } {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Missing session token.' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Malformed session token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto.createHmac('sha256', signingSecret).update(encoded).digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid token signature.' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (parsed.scope !== expectedScope) {
      return { valid: false, reason: 'Token scope mismatch.' };
    }
    const now = options?.now ?? Date.now();
    if (typeof parsed.exp !== 'number' || now >= parsed.exp) {
      return { valid: false, reason: 'Session token expired.' };
    }
    if (options?.expectedUid && parsed.uid !== options.expectedUid) {
      return { valid: false, reason: 'Token owner mismatch.' };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: 'Corrupt session payload.' };
  }
}
