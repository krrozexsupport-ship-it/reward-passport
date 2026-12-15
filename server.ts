import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  ADMIN_SESSION_TTL_MS,
  PIN_SESSION_TTL_MS,
  normalizeEmail,
  signSessionToken,
  verifySessionToken,
} from './server/security';
import { PassportVault, VaultError } from './server/vault';

const PORT = Number(process.env.PORT || 3000);
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'rose-x-passport';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: FIREBASE_PROJECT_ID });
const firebaseAdminAuth = getAuth(adminApp);

const SESSION_SECRET =
  process.env.SESSION_SIGNING_SECRET?.trim() || crypto.randomBytes(32);
const ENCRYPTION_KEY =
  process.env.VAULT_ENCRYPTION_KEY?.trim() || crypto.randomBytes(32);

if (!process.env.VAULT_ENCRYPTION_KEY?.trim()) {
  console.warn(
    '[vault] VAULT_ENCRYPTION_KEY is not set; using an ephemeral in-memory key for this process.'
  );
}

const vault = new PassportVault({
  filePath: path.resolve(process.cwd(), 'data', 'passport-vault.json'),
  encryptionKey: ENCRYPTION_KEY,
});

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  displayName: string;
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
  adminSession?: { uid: string; email: string };
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

async function verifyOptionalFirebaseUser(req: Request): Promise<VerifiedFirebaseUser | null> {
  const token = getBearerToken(req);
  if (!token) return null;
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    if (!decoded.uid || !decoded.email) return null;
    return {
      uid: decoded.uid,
      email: normalizeEmail(decoded.email),
      displayName: typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim()
        : decoded.email.split('@')[0],
    };
  } catch {
    return null;
  }
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sign in with Google to continue.', code: 'AUTH_REQUIRED' });
    return;
  }
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    if (!decoded.uid || !decoded.email) {
      res.status(401).json({ error: 'Verified Google account email is required.', code: 'EMAIL_REQUIRED' });
      return;
    }
    req.firebaseUser = {
      uid: decoded.uid,
      email: normalizeEmail(decoded.email),
      displayName:
        typeof decoded.name === 'string' && decoded.name.trim()
          ? decoded.name.trim()
          : decoded.email.split('@')[0],
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Google session. Please sign in again.', code: 'INVALID_TOKEN' });
  }
}

function requirePinSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = req.firebaseUser;
  if (!user) {
    res.status(401).json({ error: 'Google sign-in required.', code: 'AUTH_REQUIRED' });
    return;
  }
  const pinToken = String(req.headers['x-pin-session'] || '').trim();
  const check = verifySessionToken(pinToken, 'pin', SESSION_SECRET, { expectedUid: user.uid });
  if (!check.valid) {
    res.status(403).json({
      error: 'Enter your 6-digit PIN to unlock the rewards vault.',
      code: 'PIN_SESSION_REQUIRED',
      reason: check.reason,
    });
    return;
  }
  next();
}

function requireAdminSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const adminToken = String(req.headers['x-admin-session'] || '').trim();
  const check = verifySessionToken(adminToken, 'admin', SESSION_SECRET);
  if (!check.valid) {
    res.status(401).json({
      error: 'Admin session expired or missing. Unlock the admin console.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }
  req.adminSession = {
    uid: check.payload.uid,
    email: check.payload.email,
  };
  next();
}

function getAllowedAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || '';
  const list = raw
    .split(',')
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
  return new Set(list);
}

function handleRouteError(err: unknown, res: Response): void {
  if (err instanceof VaultError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details || {}),
    });
    return;
  }
  console.error('[api] unexpected error:', err);
  res.status(500).json({ error: 'Internal server error.', code: 'INTERNAL_ERROR' });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Basic security headers (iframe-safe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'rose-x-reward-passport', edition: '2027' });
  });

  // --- Passport Holder Auth & PIN Endpoints ---
  app.post('/api/auth/sync', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.firebaseUser!;
      const status = vault.upsertUserProfile({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
      res.json({ status });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.get('/api/pin/status', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.firebaseUser!;
      vault.upsertUserProfile(user);
      const status = vault.getUserSecurityStatus(user.uid);
      res.json({ status });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/pin/setup', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.firebaseUser!;
      const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
      const status = vault.setupUserPin({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        pin,
      });
      const pinSessionToken = signSessionToken(
        {
          scope: 'pin',
          uid: user.uid,
          email: user.email,
          ttlMs: PIN_SESSION_TTL_MS,
        },
        SESSION_SECRET
      );
      res.status(201).json({ status, pinSessionToken, expiresInMs: PIN_SESSION_TTL_MS });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/pin/verify', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.firebaseUser!;
      const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
      const result = vault.verifyUserPin({ uid: user.uid, pin });
      if (!result.ok) {
        res.status(result.status.isLocked ? 423 : 401).json({
          error: result.status.isLocked
            ? 'Vault locked for 15 minutes after 5 incorrect PIN attempts.'
            : `Incorrect PIN. ${result.status.remainingAttempts} ${
                result.status.remainingAttempts === 1 ? 'attempt' : 'attempts'
              } remaining.`,
          code: result.status.isLocked ? 'PIN_LOCKED' : 'PIN_INVALID',
          status: result.status,
        });
        return;
      }
      const pinSessionToken = signSessionToken(
        {
          scope: 'pin',
          uid: user.uid,
          email: user.email,
          ttlMs: PIN_SESSION_TTL_MS,
        },
        SESSION_SECRET
      );
      res.json({ status: result.status, pinSessionToken, expiresInMs: PIN_SESSION_TTL_MS });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  // --- Encrypted Gift Card Vault Endpoints (Google Auth + In-Memory PIN Session) ---
  app.get('/api/rewards', requireFirebaseAuth, requirePinSession, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.firebaseUser!;
      const cards = vault.listCardsForUser(user.email);
      res.json({ cards });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post(
    '/api/rewards/:id/reveal',
    requireFirebaseAuth,
    requirePinSession,
    (req: AuthedRequest, res: Response) => {
      try {
        const user = req.firebaseUser!;
        const cardId = String(req.params.id || '').trim();
        const result = vault.revealCardForUser({
          cardId,
          uid: user.uid,
          email: user.email,
        });
        res.json(result);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  // --- Hidden Admin Dashboard Endpoints ---
  app.get('/api/admin/status', async (req: AuthedRequest, res: Response) => {
    try {
      const googleUser = await verifyOptionalFirebaseUser(req);
      const authStatus = vault.getAdminAuthStatus(process.env.ADMIN_PASSCODE);
      const allowlist = getAllowedAdminEmails();
      const googleAdminAllowed =
        Boolean(googleUser) && (allowlist.size === 0 || allowlist.has(googleUser!.email));

      res.json({
        ...authStatus,
        googleSignedIn: Boolean(googleUser),
        googleEmail: googleUser?.email || null,
        googleAdminAllowed,
      });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/admin/claim', async (req: AuthedRequest, res: Response) => {
    try {
      const googleUser = await verifyOptionalFirebaseUser(req);
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      const confirmPasscode =
        typeof req.body?.confirmPasscode === 'string' ? req.body.confirmPasscode : '';

      if (passcode !== confirmPasscode) {
        res.status(400).json({ error: 'Passcodes do not match.', code: 'PASSCODE_MISMATCH' });
        return;
      }

      vault.claimAdminPasscode(passcode, googleUser?.email || null, process.env.ADMIN_PASSCODE);
      const adminSessionToken = signSessionToken(
        {
          scope: 'admin',
          uid: googleUser?.uid || 'admin-passcode-owner',
          email: googleUser?.email || 'admin@rose-x.local',
          ttlMs: ADMIN_SESSION_TTL_MS,
        },
        SESSION_SECRET
      );
      res.status(201).json({
        adminSessionToken,
        expiresInMs: ADMIN_SESSION_TTL_MS,
        mode: 'claimed',
      });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/admin/unlock', async (req: AuthedRequest, res: Response) => {
    try {
      const googleUser = await verifyOptionalFirebaseUser(req);
      const allowlist = getAllowedAdminEmails();
      if (allowlist.size > 0 && googleUser && !allowlist.has(googleUser.email)) {
        res.status(403).json({
          error: 'This Google account is not on the administrator allowlist.',
          code: 'ADMIN_EMAIL_FORBIDDEN',
        });
        return;
      }

      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      const status = vault.getAdminAuthStatus(process.env.ADMIN_PASSCODE);
      if (!status.configured) {
        res.status(412).json({
          error: 'Admin passcode is not configured yet. Complete first-run setup.',
          code: 'ADMIN_UNCLAIMED',
        });
        return;
      }

      const ok = vault.verifyAdminPasscode(passcode, process.env.ADMIN_PASSCODE);
      if (!ok) {
        res.status(401).json({ error: 'Invalid administrator passcode.', code: 'ADMIN_INVALID_PASSCODE' });
        return;
      }

      const adminSessionToken = signSessionToken(
        {
          scope: 'admin',
          uid: googleUser?.uid || 'admin-passcode-owner',
          email: googleUser?.email || 'admin@rose-x.local',
          ttlMs: ADMIN_SESSION_TTL_MS,
        },
        SESSION_SECRET
      );

      res.json({
        adminSessionToken,
        expiresInMs: ADMIN_SESSION_TTL_MS,
        adminEmail: googleUser?.email || 'Admin Passcode Session',
      });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.get('/api/admin/cards', requireAdminSession, (req: AuthedRequest, res: Response) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
      const cards = vault.listAllCardsForAdmin({ search, status });
      res.json({ cards });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/admin/cards', requireAdminSession, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body || {};
      const card = vault.assignGiftCard({
        recipientEmail: String(body.recipientEmail || ''),
        brand: String(body.brand || ''),
        amount: Number(body.amount),
        currency: String(body.currency || 'USD'),
        note: typeof body.note === 'string' ? body.note : '',
        secretCode: String(body.secretCode || ''),
        assignedBy: req.adminSession?.email || 'admin',
      });
      res.status(201).json({ card });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.delete('/api/admin/cards/:id', requireAdminSession, (req: AuthedRequest, res: Response) => {
    try {
      const cardId = String(req.params.id || '').trim();
      const removed = vault.revokeCard(cardId);
      res.json({ removed });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.get('/api/admin/users', requireAdminSession, (_req: AuthedRequest, res: Response) => {
    try {
      const users = vault.listUsersForAdmin();
      res.json({ users });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/admin/users/:uid/unlock-pin', requireAdminSession, (req: AuthedRequest, res: Response) => {
    try {
      const uid = String(req.params.uid || '').trim();
      const status = vault.unlockUserPin(uid);
      res.json({ status });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/admin/users/:uid/reset-pin', requireAdminSession, (req: AuthedRequest, res: Response) => {
    try {
      const uid = String(req.params.uid || '').trim();
      const status = vault.resetUserPin(uid);
      res.json({ status });
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  // Unknown API routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // --- Frontend Serving (Vite dev middleware or static dist) ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rose X Reward Passport listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
