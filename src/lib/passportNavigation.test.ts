import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCKED_DRAG_MAX_PROGRESS,
  canAccessSpread,
  computeDragProgress,
  computeStageTranslateXPercent,
  getMaxUnlockedSpread,
  isCoverTransition,
} from './passportNavigation';

test('spread access enforces Google Sign-In and PIN verification gates', () => {
  // Signed out: only cover (0) and identity spread (1) allowed
  const signedOut = { isSignedIn: false, isPinVerified: false };
  assert.equal(canAccessSpread(0, signedOut).allowed, true);
  assert.equal(canAccessSpread(1, signedOut).allowed, true);
  assert.equal(canAccessSpread(2, signedOut).allowed, false);
  assert.equal(canAccessSpread(3, signedOut).allowed, false);
  assert.equal(canAccessSpread(4, signedOut).allowed, false);
  assert.equal(canAccessSpread(5, signedOut).allowed, false);
  assert.equal(getMaxUnlockedSpread(signedOut), 1);

  // Signed in, PIN not verified: up to spread 2 allowed
  const signedInOnly = { isSignedIn: true, isPinVerified: false };
  assert.equal(canAccessSpread(2, signedInOnly).allowed, true);
  assert.equal(canAccessSpread(3, signedInOnly).allowed, false);
  assert.equal(canAccessSpread(4, signedInOnly).allowed, false);
  assert.equal(getMaxUnlockedSpread(signedInOnly), 2);

  // Signed in + PIN verified: all spreads (0..5) unlocked
  const unlocked = { isSignedIn: true, isPinVerified: true };
  for (const s of [0, 1, 2, 3, 4, 5] as const) {
    assert.equal(canAccessSpread(s, unlocked).allowed, true);
  }
  assert.equal(getMaxUnlockedSpread(unlocked), 5);
});

test('locked drag resistance stays softly capped at ~14% max peel', () => {
  assert.equal(computeDragProgress(0.5, false), 0.5);
  assert.equal(computeDragProgress(1.5, false), 1);

  const lockedHalf = computeDragProgress(0.5, true);
  const lockedFull = computeDragProgress(1.0, true);
  assert.ok(lockedHalf > 0 && lockedHalf < LOCKED_DRAG_MAX_PROGRESS);
  assert.ok(lockedFull > lockedHalf && lockedFull <= LOCKED_DRAG_MAX_PROGRESS);
});

test('desktop horizontal centering glide centers closed front (-25%) and back (+25%) covers and interpolates live drag', () => {
  assert.equal(
    computeStageTranslateXPercent({
      spread: 0,
      isDesktop: true,
      dragDirection: null,
      dragProgress: 0,
      dragBlocked: false,
    }),
    -25
  );
  assert.equal(
    computeStageTranslateXPercent({
      spread: 1,
      isDesktop: true,
      dragDirection: null,
      dragProgress: 0,
      dragBlocked: false,
    }),
    0
  );
  assert.equal(
    computeStageTranslateXPercent({
      spread: 5,
      isDesktop: true,
      dragDirection: null,
      dragProgress: 0,
      dragBlocked: false,
    }),
    25
  );

  // Mid-drag opening Front Cover (0 -> 1 at 50% progress => -12.5%)
  assert.equal(
    computeStageTranslateXPercent({
      spread: 0,
      isDesktop: true,
      dragDirection: 'next',
      dragProgress: 0.5,
      dragBlocked: false,
    }),
    -12.5
  );

  // Mid-drag closing to Back Cover (4 -> 5 at 40% progress => +10%)
  assert.equal(
    computeStageTranslateXPercent({
      spread: 4,
      isDesktop: true,
      dragDirection: 'next',
      dragProgress: 0.4,
      dragBlocked: false,
    }),
    10
  );

  // Mobile always stays at 0%
  assert.equal(
    computeStageTranslateXPercent({
      spread: 0,
      isDesktop: false,
      dragDirection: null,
      dragProgress: 0,
      dragBlocked: false,
    }),
    0
  );

  assert.equal(isCoverTransition(0, 1), true);
  assert.equal(isCoverTransition(1, 2), false);
  assert.equal(isCoverTransition(4, 5), true);
});
