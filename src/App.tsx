import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { CuttingMatBackdrop } from './components/CuttingMatBackdrop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OpenPassportBook } from './components/OpenPassportBook';
import { BrandLogoMark } from './components/PassportPageChrome';
import { PassportUserInfo } from './components/PassportSpreads';
import { SunlitLeafShadowOverlay } from './components/SunlitLeafShadowOverlay';
import { ApiError, GiftCardItem, UserSecurityStatus, passportApi } from './lib/api';
import { BRAND } from './lib/brand';
import {
  auth,
  googleProvider,
  mirrorRedemptionToFirestore,
  syncUserProfileToFirestore,
  testConnection,
} from './lib/firebase';
import { SpreadIndex } from './lib/passportNavigation';

function toPassportUserInfo(fbUser: User | null): PassportUserInfo | null {
  if (!fbUser || !fbUser.email) return null;
  const displayName =
    fbUser.displayName?.trim() || fbUser.email.split('@')[0] || 'Member';
  const firstName = displayName.split(/\s+/)[0] || 'MEMBER';
  return {
    uid: fbUser.uid,
    email: fbUser.email.toLowerCase(),
    displayName,
    firstName,
  };
}

function getRouteMode(): 'passport' | 'admin' {
  if (typeof window === 'undefined') return 'passport';
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'passport';
}

export default function App() {
  const [route, setRoute] = useState<'passport' | 'admin'>(getRouteMode);
  const [spread, setSpread] = useState<SpreadIndex>(0);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Firebase Auth state
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server PIN Security state (pinSessionToken stays strictly in React memory!)
  const [pinStatus, setPinStatus] = useState<UserSecurityStatus | null>(null);
  const [pinSessionToken, setPinSessionToken] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Hidden Admin session token (strictly in React memory!)
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);

  // Rewards vault state
  const [rewards, setRewards] = useState<GiftCardItem[]>([]);
  const [rewardsLoading, setRewardsLoading] = useState(false);
  const [rewardsError, setRewardsError] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [revealedCodes, setRevealedCodes] = useState<Record<string, string>>({});
  const [revealingCardId, setRevealingCardId] = useState<string | null>(null);

  const user = toPassportUserInfo(fbUser);

  // Startup Firestore connectivity check
  useEffect(() => {
    void testConnection();
  }, []);

  // Browser popstate sync for / and /admin
  useEffect(() => {
    const onPopState = () => setRoute(getRouteMode());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateRoute = useCallback((next: 'passport' | 'admin') => {
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(next);
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  // Subscribe to Firebase Auth changes & sync with backend + Firestore
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setFbUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setPinStatus(null);
        setPinSessionToken(null);
        setRewards([]);
        setRevealedCodes({});
        setSelectedCardId(null);
        setSpread((prev) => (prev > 1 ? 1 : prev));
        return;
      }

      try {
        const idToken = await nextUser.getIdToken();
        const { status } = await passportApi.syncAuth(idToken);
        setPinStatus(status);
        const info = toPassportUserInfo(nextUser);
        if (info) {
          void syncUserProfileToFirestore({
            uid: info.uid,
            email: info.email,
            displayName: info.displayName,
            pinConfigured: status.hasPin,
          });
        }
      } catch (err) {
        console.warn('Auth sync warning:', err);
      }
    });
    return unsub;
  }, []);

  const loadRewards = useCallback(
    async (overrideToken?: string) => {
      const token = overrideToken ?? pinSessionToken;
      if (!auth.currentUser || !token) return;
      setRewardsLoading(true);
      setRewardsError(null);
      try {
        const idToken = await auth.currentUser.getIdToken();
        const { cards } = await passportApi.getRewards(idToken, token);
        setRewards(cards);
        setSelectedCardId((prev) =>
          prev && cards.some((c) => c.id === prev) ? prev : cards[0]?.id ?? null
        );
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setPinSessionToken(null);
          setSpread(2);
          setStatusNotice('Your PIN vault session expired. Re-enter your 6-digit PIN.');
        } else {
          setRewardsError(err instanceof Error ? err.message : 'Unable to load rewards.');
        }
      } finally {
        setRewardsLoading(false);
      }
    },
    [pinSessionToken]
  );

  // Fetch rewards whenever PIN session unlocks
  useEffect(() => {
    if (fbUser && pinSessionToken) {
      void loadRewards(pinSessionToken);
    }
  }, [fbUser, pinSessionToken, loadRewards]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    setStatusNotice(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const { status } = await passportApi.syncAuth(idToken);
      setPinStatus(status);
      const info = toPassportUserInfo(cred.user);
      if (info) {
        void syncUserProfileToFirestore({
          uid: info.uid,
          email: info.email,
          displayName: info.displayName,
          pinConfigured: status.hasPin,
        });
      }
      setStatusNotice('Google account verified. Flip to Page 03–04 for your 6-digit PIN.');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not yet allowlisted in Firebase Authentication > Settings > Authorized domains.'
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setPinSessionToken(null);
    setPinStatus(null);
    setRewards([]);
    setRevealedCodes({});
    setSelectedCardId(null);
    setStatusNotice(null);
    await signOut(auth);
    setSpread(0);
  }, []);

  const handleSetupPin = useCallback(
    async (pin: string) => {
      if (!auth.currentUser) return;
      setPinBusy(true);
      setPinError(null);
      try {
        const idToken = await auth.currentUser.getIdToken();
        const res = await passportApi.setupPin(idToken, pin);
        setPinStatus(res.status);
        setPinSessionToken(res.pinSessionToken);
        const info = toPassportUserInfo(auth.currentUser);
        if (info) {
          void syncUserProfileToFirestore({
            uid: info.uid,
            email: info.email,
            displayName: info.displayName,
            pinConfigured: true,
          });
        }
        setStatusNotice('6-digit PIN configured and vault unsealed.');
        setSpread(3);
      } catch (err) {
        setPinError(err instanceof Error ? err.message : 'Failed to configure PIN.');
      } finally {
        setPinBusy(false);
      }
    },
    []
  );

  const handleVerifyPin = useCallback(async (pin: string) => {
    if (!auth.currentUser) return;
    setPinBusy(true);
    setPinError(null);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await passportApi.verifyPin(idToken, pin);
      setPinStatus(res.status);
      setPinSessionToken(res.pinSessionToken);
      setStatusNotice('Vault unsealed for this session.');
      setSpread(3);
    } catch (err) {
      if (err instanceof ApiError && err.data?.status) {
        setPinStatus(err.data.status as UserSecurityStatus);
      }
      setPinError(err instanceof Error ? err.message : 'Incorrect PIN.');
    } finally {
      setPinBusy(false);
    }
  }, []);

  const handleLockPinVault = useCallback(() => {
    setPinSessionToken(null);
    setRewards([]);
    setRevealedCodes({});
    setSelectedCardId(null);
    setSpread(2);
    setStatusNotice('PIN vault locked. Enter your 6-digit PIN to unseal again.');
  }, []);

  const handleRevealCard = useCallback(
    async (cardId: string) => {
      if (!auth.currentUser || !pinSessionToken) return;
      setRevealingCardId(cardId);
      setRewardsError(null);
      try {
        const idToken = await auth.currentUser.getIdToken();
        const { card, redeemCode } = await passportApi.revealReward(
          idToken,
          pinSessionToken,
          cardId
        );
        setRevealedCodes((prev) => ({ ...prev, [card.id]: redeemCode }));
        setRewards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
        void mirrorRedemptionToFirestore({
          uid: auth.currentUser.uid,
          cardId: card.id,
          brand: card.brand,
          amount: card.amount,
          currency: card.currency,
        });
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setPinSessionToken(null);
          setSpread(2);
          setStatusNotice('PIN session expired. Verify your 6-digit PIN again.');
        } else {
          setRewardsError(err instanceof Error ? err.message : 'Could not decrypt gift card.');
        }
      } finally {
        setRevealingCardId(null);
      }
    },
    [pinSessionToken]
  );

  return (
    <ErrorBoundary>
      <div className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden">
        {/* Layer 0: Green Self-Healing Cutting Mat */}
        <CuttingMatBackdrop />

        {route === 'admin' ? (
          <AdminDashboard
            user={user}
            getIdToken={getIdToken}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            authBusy={authBusy}
            adminSessionToken={adminSessionToken}
            onSetAdminSessionToken={setAdminSessionToken}
            onReturnToPassport={() => navigateRoute('passport')}
          />
        ) : (
          <>
            {/* Minimal Studio Top Bar */}
            <header className="relative z-30 flex items-center justify-between px-7 pt-6 sm:px-10 sm:pt-8">
              {/* Top-left Brand Logo + Label: Secret Admin Trigger (no visible "Admin" wording) */}
              <button
                type="button"
                onClick={() => navigateRoute('admin')}
                aria-label={`${BRAND.name} Studio`}
                className="group inline-flex cursor-pointer items-center gap-2.5 rounded-[7px] py-1 pr-2 text-left transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6f6ec]"
              >
                <BrandLogoMark size={26} />
                <span className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-[#edf7f0] whitespace-nowrap">
                  {BRAND.name}
                </span>
              </button>

              {/* Top-right: Signed-in user email ONLY when signed in */}
              <div className="min-w-0">
                {user && (
                  <span className="block max-w-[220px] truncate font-mono text-[11px] font-medium tracking-[0.06em] text-[#dff2e6]/90 sm:max-w-xs">
                    {user.email}
                  </span>
                )}
              </div>
            </header>

            {/* Center Stage: Single Unified 3D Interactive Passport Book */}
            <main className="relative z-20 flex flex-1 items-center justify-center overflow-visible py-2">
              <OpenPassportBook
                spread={spread}
                onChangeSpread={setSpread}
                access={{
                  isSignedIn: Boolean(user),
                  isPinVerified: Boolean(user && pinSessionToken),
                }}
                statusNotice={statusNotice}
                onStatusNotice={setStatusNotice}
                contentProps={{
                  user,
                  authBusy,
                  authError,
                  pinStatus,
                  isPinVerified: Boolean(user && pinSessionToken),
                  pinBusy,
                  pinError,
                  rewards,
                  rewardsLoading,
                  rewardsError,
                  selectedCardId,
                  revealedCodes,
                  revealingCardId,
                  onGoogleSignIn: () => void handleGoogleSignIn(),
                  onSignOut: () => void handleSignOut(),
                  onNavigateSpread: setSpread,
                  onSetupPin: handleSetupPin,
                  onVerifyPin: handleVerifyPin,
                  onLockPinVault: handleLockPinVault,
                  onRefreshRewards: () => loadRewards(),
                  onSelectCard: setSelectedCardId,
                  onRevealCard: handleRevealCard,
                }}
              />
            </main>

            {/* Minimal Studio Desk Footer */}
            <footer className="relative z-30 flex items-center justify-between px-7 pb-6 sm:px-10 sm:pb-8">
              <div className="inline-flex items-center gap-2">
                <BrandLogoMark size={20} />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#dff2e6]/85 whitespace-nowrap">
                  {BRAND.name}
                </span>
              </div>
              <span className="font-mono text-[11px] font-medium tracking-[0.16em] text-[#dff2e6]/80 whitespace-nowrap">
                {BRAND.imprint}
              </span>
            </footer>
          </>
        )}

        {/* Layer 40: Dappled Sunlight & Blurred Tree-Leaf Shadows */}
        <SunlitLeafShadowOverlay />
      </div>
    </ErrorBoundary>
  );
}
