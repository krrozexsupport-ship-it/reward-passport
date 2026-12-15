import express, { type NextFunction, type Request, type Response } from 'express';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './firebaseVerify';
import { VaultError, VaultService } from './vault';

export interface ApiRouterOptions {
  vault: VaultService;
  firebaseProjectId: string;
  tokenVerifier?: (idToken: string, projectId: string) => Promise<VerifiedFirebaseUser>;
}

interface AuthenticatedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
  adminEmail?: string;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice('Bearer '.length).trim() || null;
}

export function createApiRouter(options: ApiRouterOptions): express.Router {
  const router = express.Router();
  const { vault, firebaseProjectId } = options;
  const verifyToken = options.tokenVerifier || verifyFirebaseIdToken;

  router.use(express.json({ limit: '1mb' }));

  const requireFirebaseUser = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        res.status(401).json({ error: 'Google sign-in is required.' });
        return;
      }
      req.firebaseUser = await verifyToken(token, firebaseProjectId);
      next();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid authentication token.';
      res.status(401).json({ error: message });
    }
  };

  const requireAdmin = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    // 1. Check server-issued Admin Bearer session token (from passcode login/claim)
    const adminHeader = req.headers['x-admin-session'];
    if (typeof adminHeader === 'string' && adminHeader.trim()) {
      const verifiedAdmin = vault.verifyAdminSessionToken(adminHeader.trim());
      if (verifiedAdmin) {
        req.adminEmail = verifiedAdmin.email;
        next();
        return;
      }
    }

    // 2. Check verified Firebase Google ID token against RBAC admin list
    const bearer = extractBearerToken(req);
    if (bearer) {
      const adminSession = vault.verifyAdminSessionToken(bearer);
      if (adminSession) {
        req.adminEmail = adminSession.email;
        next();
        return;
      }
      try {
        const fbUser = await verifyToken(bearer, firebaseProjectId);
        vault.syncAuthenticatedUser(fbUser);
        if (vault.isEmailAdmin(fbUser.email)) {
          req.firebaseUser = fbUser;
          req.adminEmail = fbUser.email;
          next();
          return;
        }
        res.status(403).json({
          error: `Account ${fbUser.email} does not have GigBounty administrator privileges.`,
        });
        return;
      } catch {
        // fall through to 401
      }
    }

    res.status(401).json({ error: 'Administrator authentication is required.' });
  };

  const handleRouteError = (error: unknown, res: Response): void => {
    if (error instanceof VaultError) {
      res.status(error.statusCode).json({ error: error.message, ...(error.details || {}) });
      return;
    }
    const message = error instanceof Error ? error.message : 'Unexpected server error.';
    res.status(500).json({ error: message });
  };

  // Health check
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'gigbounty-passport-vault' });
  });

  // ==================== USER AUTH & PIN ROUTES ====================

  router.post('/auth/session', requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    try {
      const status = vault.syncAuthenticatedUser(req.firebaseUser!);
      res.json(status);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/pin/setup', requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    try {
      const { pin, confirmPin } = req.body as { pin?: string; confirmPin?: string };
      const result = vault.setupUserPin(req.firebaseUser!, pin || '', confirmPin || '');
      res.status(201).json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/pin/verify', requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    try {
      const { pin } = req.body as { pin?: string };
      const result = vault.verifyUserPin(req.firebaseUser!, pin || '');
      res.json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // ==================== USER REWARDS ROUTES (STRICTLY PIN-GATED) ====================

  router.get('/rewards/mine', requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    try {
      const pinSession = req.headers['x-pin-session'] as string | undefined;
      const result = vault.getUserRewards(req.firebaseUser!, pinSession);
      res.json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/rewards/:giftCardId/reveal', requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    try {
      const pinSession = req.headers['x-pin-session'] as string | undefined;
      const revealed = vault.revealUserGiftCard(
        req.firebaseUser!,
        pinSession,
        String(req.params.giftCardId || ''),
      );
      res.json(revealed);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  // ==================== ADMIN AUTH & MANAGEMENT ROUTES ====================

  router.get('/admin/status', (_req, res) => {
    res.json(vault.getAdminBootstrapStatus());
  });

  router.post('/admin/claim', (req, res) => {
    try {
      const { passcode, email } = req.body as { passcode?: string; email?: string };
      const result = vault.claimFirstRunAdminPasscode(passcode || '', email);
      res.status(201).json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/admin/login', (req, res) => {
    try {
      const { passcode } = req.body as { passcode?: string };
      const result = vault.verifyAdminPasscodeLogin(passcode || '');
      res.json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.get('/admin/overview', requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const overview = vault.getAdminOverview(q);
      res.json({ ...overview, adminEmail: req.adminEmail });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/admin/gift-cards', requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as {
        brand?: string;
        country?: string;
        currency?: string;
        amount?: number;
        code?: string;
        userEmail?: string;
        userId?: string;
        imageUrl?: string;
        expiryDate?: string;
      };
      const result = vault.assignGiftCard({
        brand: body.brand || '',
        country: body.country || '',
        currency: body.currency || '',
        amount: Number(body.amount),
        code: body.code || '',
        userEmail: body.userEmail || '',
        userId: body.userId,
        imageUrl: body.imageUrl,
        expiryDate: body.expiryDate,
      });
      res.status(201).json(result);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.delete('/admin/gift-cards/:giftCardId', requireAdmin, (req: AuthenticatedRequest, res) => {
    try {
      vault.removeUnclaimedGiftCard(String(req.params.giftCardId || ''));
      res.json({ removed: true, giftCardId: req.params.giftCardId });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  return router;
}
