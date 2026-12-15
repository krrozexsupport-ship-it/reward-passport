import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  EncryptedPayload,
  MAX_PIN_ATTEMPTS,
  PIN_LOCKOUT_MS,
  computeCodeDigest,
  constantTimeStringEqual,
  decryptGiftCode,
  encryptGiftCode,
  hashSecret,
  isValidEmail,
  maskCodeHint,
  normalizeEmail,
  validatePinFormat,
  verifySecret,
} from './security';

export type GiftCardStatus = 'ASSIGNED' | 'REDEEMED';

export interface StoredUserRecord {
  uid: string;
  email: string;
  displayName: string;
  pinHash: string | null;
  pinSalt: string | null;
  failedPinAttempts: number;
  pinLockedUntil: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredGiftCardRecord {
  id: string;
  recipientEmail: string;
  brand: string;
  amount: number;
  currency: string;
  note: string;
  encryptedCode: EncryptedPayload;
  codeDigest: string;
  codeHint: string;
  status: GiftCardStatus;
  assignedAt: string;
  assignedBy: string;
  redeemedAt: string | null;
  redeemedByUid: string | null;
}

export interface StoredAdminAuth {
  passcodeHash: string | null;
  passcodeSalt: string | null;
  claimedAt: string | null;
  claimedByEmail: string | null;
}

export interface VaultState {
  version: 1;
  users: Record<string, StoredUserRecord>;
  cards: StoredGiftCardRecord[];
  adminAuth: StoredAdminAuth;
}

export interface SanitizedGiftCard {
  id: string;
  recipientEmail: string;
  brand: string;
  amount: number;
  currency: string;
  note: string;
  codeHint: string;
  status: GiftCardStatus;
  assignedAt: string;
  assignedBy: string;
  redeemedAt: string | null;
}

export interface UserSecurityStatus {
  uid: string;
  email: string;
  displayName: string;
  hasPin: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  isLocked: boolean;
  lockedUntil: number | null;
}

export interface AdminUserOverview extends UserSecurityStatus {
  assignedCardCount: number;
  redeemedCardCount: number;
  createdAt: string;
  updatedAt: string;
}

export class VaultError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, statusCode = 400, code = 'VAULT_ERROR', details?: Record<string, unknown>) {
    super(message);
    this.name = 'VaultError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function createEmptyState(): VaultState {
  return {
    version: 1,
    users: {},
    cards: [],
    adminAuth: {
      passcodeHash: null,
      passcodeSalt: null,
      claimedAt: null,
      claimedByEmail: null,
    },
  };
}

function sanitizeCard(card: StoredGiftCardRecord): SanitizedGiftCard {
  return {
    id: card.id,
    recipientEmail: card.recipientEmail,
    brand: card.brand,
    amount: card.amount,
    currency: card.currency,
    note: card.note,
    codeHint: card.codeHint,
    status: card.status,
    assignedAt: card.assignedAt,
    assignedBy: card.assignedBy,
    redeemedAt: card.redeemedAt,
  };
}

export class PassportVault {
  private readonly filePath: string | null;
  private readonly encryptionKey: string | Buffer;
  private state: VaultState;

  constructor(options: { filePath?: string | null; encryptionKey: string | Buffer }) {
    this.encryptionKey = options.encryptionKey;
    if (options.filePath) {
      const baseDir = path.resolve(process.cwd(), 'data');
      const resolved = path.resolve(options.filePath);
      if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
        throw new Error('Vault storage path must remain inside the data directory.');
      }
      this.filePath = resolved;
      this.state = this.loadFromDisk();
    } else {
      this.filePath = null;
      this.state = createEmptyState();
    }
  }

  private loadFromDisk(): VaultState {
    if (!this.filePath || !fs.existsSync(this.filePath)) {
      return createEmptyState();
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<VaultState>;
      return {
        version: 1,
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        cards: Array.isArray(parsed.cards) ? parsed.cards : [],
        adminAuth: {
          passcodeHash: parsed.adminAuth?.passcodeHash ?? null,
          passcodeSalt: parsed.adminAuth?.passcodeSalt ?? null,
          claimedAt: parsed.adminAuth?.claimedAt ?? null,
          claimedByEmail: parsed.adminAuth?.claimedByEmail ?? null,
        },
      };
    } catch {
      return createEmptyState();
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(tempPath, this.filePath);
  }

  upsertUserProfile(params: { uid: string; email: string; displayName?: string }): UserSecurityStatus {
    const email = normalizeEmail(params.email);
    if (!params.uid || !isValidEmail(email)) {
      throw new VaultError('Valid user identity and email are required.', 400, 'INVALID_USER');
    }
    const nowIso = new Date().toISOString();
    const existing = this.state.users[params.uid];
    const cleanName = (params.displayName || existing?.displayName || email.split('@')[0] || 'Member')
      .trim()
      .slice(0, 120);

    if (!existing) {
      this.state.users[params.uid] = {
        uid: params.uid,
        email,
        displayName: cleanName,
        pinHash: null,
        pinSalt: null,
        failedPinAttempts: 0,
        pinLockedUntil: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    } else {
      existing.email = email;
      existing.displayName = cleanName;
      existing.updatedAt = nowIso;
    }

    this.saveToDisk();
    return this.getUserSecurityStatus(params.uid);
  }

  getUserSecurityStatus(uid: string, now = Date.now()): UserSecurityStatus {
    const user = this.state.users[uid];
    if (!user) {
      return {
        uid,
        email: '',
        displayName: '',
        hasPin: false,
        failedAttempts: 0,
        remainingAttempts: MAX_PIN_ATTEMPTS,
        isLocked: false,
        lockedUntil: null,
      };
    }

    let failedAttempts = user.failedPinAttempts;
    let lockedUntil = user.pinLockedUntil;
    if (lockedUntil && now >= lockedUntil) {
      failedAttempts = 0;
      lockedUntil = null;
      user.failedPinAttempts = 0;
      user.pinLockedUntil = null;
      this.saveToDisk();
    }

    const isLocked = Boolean(lockedUntil && now < lockedUntil);
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      hasPin: Boolean(user.pinHash && user.pinSalt),
      failedAttempts,
      remainingAttempts: Math.max(0, MAX_PIN_ATTEMPTS - failedAttempts),
      isLocked,
      lockedUntil,
    };
  }

  setupUserPin(params: { uid: string; email: string; displayName?: string; pin: string }): UserSecurityStatus {
    if (!validatePinFormat(params.pin)) {
      throw new VaultError('PIN must be exactly 6 numeric digits (0-9).', 400, 'INVALID_PIN_FORMAT');
    }
    this.upsertUserProfile({
      uid: params.uid,
      email: params.email,
      displayName: params.displayName,
    });
    const user = this.state.users[params.uid];
    if (user.pinHash && user.pinSalt) {
      throw new VaultError('A 6-digit PIN is already configured for this passport.', 409, 'PIN_ALREADY_SET');
    }
    const { hash, salt } = hashSecret(params.pin);
    user.pinHash = hash;
    user.pinSalt = salt;
    user.failedPinAttempts = 0;
    user.pinLockedUntil = null;
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return this.getUserSecurityStatus(params.uid);
  }

  verifyUserPin(params: {
    uid: string;
    pin: string;
    now?: number;
  }): { ok: boolean; status: UserSecurityStatus } {
    const now = params.now ?? Date.now();
    if (!validatePinFormat(params.pin)) {
      throw new VaultError('PIN must be exactly 6 numeric digits (0-9).', 400, 'INVALID_PIN_FORMAT');
    }
    const user = this.state.users[params.uid];
    if (!user || !user.pinHash || !user.pinSalt) {
      throw new VaultError('No PIN is configured yet. Create your 6-digit PIN first.', 404, 'PIN_NOT_SET');
    }

    if (user.pinLockedUntil && now < user.pinLockedUntil) {
      const status = this.getUserSecurityStatus(params.uid, now);
      throw new VaultError(
        'PIN vault is temporarily locked after too many failed attempts.',
        423,
        'PIN_LOCKED',
        { lockedUntil: status.lockedUntil, remainingAttempts: 0 }
      );
    }

    if (user.pinLockedUntil && now >= user.pinLockedUntil) {
      user.failedPinAttempts = 0;
      user.pinLockedUntil = null;
    }

    const matched = verifySecret(params.pin, user.pinHash, user.pinSalt);
    if (matched) {
      user.failedPinAttempts = 0;
      user.pinLockedUntil = null;
      user.updatedAt = new Date().toISOString();
      this.saveToDisk();
      return { ok: true, status: this.getUserSecurityStatus(params.uid, now) };
    }

    user.failedPinAttempts += 1;
    if (user.failedPinAttempts >= MAX_PIN_ATTEMPTS) {
      user.pinLockedUntil = now + PIN_LOCKOUT_MS;
    }
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();

    return { ok: false, status: this.getUserSecurityStatus(params.uid, now) };
  }

  unlockUserPin(uid: string): UserSecurityStatus {
    const user = this.state.users[uid];
    if (!user) {
      throw new VaultError('Passport holder not found.', 404, 'USER_NOT_FOUND');
    }
    user.failedPinAttempts = 0;
    user.pinLockedUntil = null;
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return this.getUserSecurityStatus(uid);
  }

  resetUserPin(uid: string): UserSecurityStatus {
    const user = this.state.users[uid];
    if (!user) {
      throw new VaultError('Passport holder not found.', 404, 'USER_NOT_FOUND');
    }
    user.pinHash = null;
    user.pinSalt = null;
    user.failedPinAttempts = 0;
    user.pinLockedUntil = null;
    user.updatedAt = new Date().toISOString();
    this.saveToDisk();
    return this.getUserSecurityStatus(uid);
  }

  getAdminAuthStatus(envPasscode?: string): {
    configured: boolean;
    mode: 'env' | 'claimed' | 'unclaimed';
    claimedAt: string | null;
  } {
    const trimmedEnv = envPasscode?.trim() || '';
    if (trimmedEnv.length > 0) {
      return { configured: true, mode: 'env', claimedAt: this.state.adminAuth.claimedAt };
    }
    if (this.state.adminAuth.passcodeHash && this.state.adminAuth.passcodeSalt) {
      return { configured: true, mode: 'claimed', claimedAt: this.state.adminAuth.claimedAt };
    }
    return { configured: false, mode: 'unclaimed', claimedAt: null };
  }

  claimAdminPasscode(passcode: string, claimedByEmail: string | null, envPasscode?: string): void {
    const status = this.getAdminAuthStatus(envPasscode);
    if (status.configured) {
      throw new VaultError('Admin passcode has already been configured and setup is permanently locked.', 409, 'ADMIN_ALREADY_CLAIMED');
    }
    const clean = passcode.trim();
    if (clean.length < 8 || clean.length > 128) {
      throw new VaultError('Admin passcode must be between 8 and 128 characters.', 400, 'INVALID_ADMIN_PASSCODE');
    }
    const { hash, salt } = hashSecret(clean);
    this.state.adminAuth = {
      passcodeHash: hash,
      passcodeSalt: salt,
      claimedAt: new Date().toISOString(),
      claimedByEmail: claimedByEmail ? normalizeEmail(claimedByEmail) : null,
    };
    this.saveToDisk();
  }

  verifyAdminPasscode(passcode: string, envPasscode?: string): boolean {
    const clean = passcode.trim();
    if (!clean) return false;
    const trimmedEnv = envPasscode?.trim() || '';
    if (trimmedEnv.length > 0) {
      return constantTimeStringEqual(clean, trimmedEnv);
    }
    if (!this.state.adminAuth.passcodeHash || !this.state.adminAuth.passcodeSalt) {
      return false;
    }
    return verifySecret(clean, this.state.adminAuth.passcodeHash, this.state.adminAuth.passcodeSalt);
  }

  assignGiftCard(params: {
    recipientEmail: string;
    brand: string;
    amount: number;
    currency: string;
    note?: string;
    secretCode: string;
    assignedBy: string;
  }): SanitizedGiftCard {
    const recipientEmail = normalizeEmail(params.recipientEmail);
    if (!isValidEmail(recipientEmail)) {
      throw new VaultError('Enter a valid recipient email address.', 400, 'INVALID_EMAIL');
    }
    const brand = params.brand.trim().slice(0, 80);
    if (!brand) {
      throw new VaultError('Brand name is required.', 400, 'INVALID_BRAND');
    }
    const amount = Number(params.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      throw new VaultError('Amount must be a positive number.', 400, 'INVALID_AMOUNT');
    }
    const currency = (params.currency || 'USD').trim().toUpperCase().slice(0, 8);
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new VaultError('Currency must be a valid 3-letter ISO code (e.g. USD, EUR, GBP).', 400, 'INVALID_CURRENCY');
    }
    const secretCode = params.secretCode.trim();
    if (secretCode.length < 4 || secretCode.length > 256) {
      throw new VaultError('Secret redeem code must be between 4 and 256 characters.', 400, 'INVALID_CODE');
    }

    const digest = computeCodeDigest(secretCode);
    const duplicate = this.state.cards.find((c) => c.codeDigest === digest);
    if (duplicate) {
      throw new VaultError(
        'This gift card redeem code has already been issued in the vault.',
        409,
        'DUPLICATE_CODE'
      );
    }

    const encryptedCode = encryptGiftCode(secretCode, this.encryptionKey);
    const record: StoredGiftCardRecord = {
      id: `rc_${crypto.randomBytes(9).toString('hex')}`,
      recipientEmail,
      brand,
      amount: Math.round(amount * 100) / 100,
      currency,
      note: (params.note || '').trim().slice(0, 240),
      encryptedCode,
      codeDigest: digest,
      codeHint: maskCodeHint(secretCode),
      status: 'ASSIGNED',
      assignedAt: new Date().toISOString(),
      assignedBy: normalizeEmail(params.assignedBy || 'admin'),
      redeemedAt: null,
      redeemedByUid: null,
    };

    this.state.cards.unshift(record);
    this.saveToDisk();
    return sanitizeCard(record);
  }

  listCardsForUser(email: string): SanitizedGiftCard[] {
    const normalized = normalizeEmail(email);
    if (!normalized) return [];
    return this.state.cards
      .filter((card) => card.recipientEmail === normalized)
      .map(sanitizeCard);
  }

  revealCardForUser(params: {
    cardId: string;
    uid: string;
    email: string;
  }): { card: SanitizedGiftCard; redeemCode: string } {
    const normalized = normalizeEmail(params.email);
    const card = this.state.cards.find((c) => c.id === params.cardId);
    if (!card) {
      throw new VaultError('Gift card reward not found.', 404, 'CARD_NOT_FOUND');
    }
    if (card.recipientEmail !== normalized) {
      throw new VaultError('You are not authorized to access this gift card.', 403, 'FORBIDDEN_CARD');
    }

    const redeemCode = decryptGiftCode(card.encryptedCode, this.encryptionKey);
    if (card.status !== 'REDEEMED') {
      card.status = 'REDEEMED';
      card.redeemedAt = new Date().toISOString();
      card.redeemedByUid = params.uid;
      this.saveToDisk();
    }

    return {
      card: sanitizeCard(card),
      redeemCode,
    };
  }

  listAllCardsForAdmin(filters?: { search?: string; status?: string }): SanitizedGiftCard[] {
    const q = (filters?.search || '').trim().toLowerCase();
    const status = (filters?.status || 'ALL').toUpperCase();
    return this.state.cards
      .filter((card) => {
        if (status !== 'ALL' && card.status !== status) return false;
        if (!q) return true;
        return (
          card.recipientEmail.includes(q) ||
          card.brand.toLowerCase().includes(q) ||
          card.note.toLowerCase().includes(q) ||
          card.id.toLowerCase().includes(q)
        );
      })
      .map(sanitizeCard);
  }

  revokeCard(cardId: string): SanitizedGiftCard {
    const idx = this.state.cards.findIndex((c) => c.id === cardId);
    if (idx === -1) {
      throw new VaultError('Gift card not found.', 404, 'CARD_NOT_FOUND');
    }
    const card = this.state.cards[idx];
    if (card.status === 'REDEEMED') {
      throw new VaultError('Redeemed gift cards cannot be revoked from the audit ledger.', 409, 'CANNOT_REVOKE_REDEEMED');
    }
    const [removed] = this.state.cards.splice(idx, 1);
    this.saveToDisk();
    return sanitizeCard(removed);
  }

  listUsersForAdmin(now = Date.now()): AdminUserOverview[] {
    return Object.values(this.state.users)
      .map((u) => {
        const status = this.getUserSecurityStatus(u.uid, now);
        const userCards = this.state.cards.filter((c) => c.recipientEmail === u.email);
        const redeemedCount = userCards.filter((c) => c.status === 'REDEEMED').length;
        return {
          ...status,
          assignedCardCount: userCards.length,
          redeemedCardCount: redeemedCount,
          createdAt: u.createdAt,
          updatedAt: u.updatedAt,
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}
