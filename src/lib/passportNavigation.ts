export type SpreadIndex = 0 | 1 | 2 | 3 | 4 | 5;

export interface PassportAccessState {
  isSignedIn: boolean;
  isPinVerified: boolean;
}

export interface SpreadGateResult {
  allowed: boolean;
  reason: string | null;
  requiredSpread?: SpreadIndex;
}

export const LOCKED_DRAG_MAX_PROGRESS = 0.14;

export const SPREAD_TABS: ReadonlyArray<{
  spread: 1 | 2 | 3 | 4;
  pages: string;
  label: string;
}> = [
  { spread: 1, pages: '01–02', label: 'Sign In' },
  { spread: 2, pages: '03–04', label: 'PIN' },
  { spread: 3, pages: '05–06', label: 'Rewards' },
  { spread: 4, pages: '07–08', label: 'Archive' },
];

export function canAccessSpread(
  target: SpreadIndex,
  access: PassportAccessState
): SpreadGateResult {
  if (target === 0 || target === 1) {
    return { allowed: true, reason: null };
  }
  if (target === 2) {
    if (!access.isSignedIn) {
      return {
        allowed: false,
        reason: 'Sign in with Google on Page 02 to unlock your 6-digit PIN security vault.',
        requiredSpread: 1,
      };
    }
    return { allowed: true, reason: null };
  }
  if (target === 3 || target === 4) {
    if (!access.isSignedIn) {
      return {
        allowed: false,
        reason: 'Sign in with Google on Page 02 first to access your rewards passport.',
        requiredSpread: 1,
      };
    }
    if (!access.isPinVerified) {
      return {
        allowed: false,
        reason: 'Verify your 6-digit PIN on Page 04 to unseal your encrypted gift card vault.',
        requiredSpread: 2,
      };
    }
    return { allowed: true, reason: null };
  }
  // Back cover (spread 5) is always accessible from spread 4, or if unlocked
  if (target === 5) {
    if (!access.isSignedIn || !access.isPinVerified) {
      return {
        allowed: false,
        reason: 'Complete Google Sign-In and 6-digit PIN verification to reach the back cover.',
        requiredSpread: access.isSignedIn ? 2 : 1,
      };
    }
    return { allowed: true, reason: null };
  }
  return { allowed: false, reason: 'Invalid spread.' };
}

export function getMaxUnlockedSpread(access: PassportAccessState): SpreadIndex {
  if (!access.isSignedIn) return 1;
  if (!access.isPinVerified) return 2;
  return 5;
}

export function getNextSpreadTarget(
  current: SpreadIndex,
  direction: 'next' | 'prev'
): SpreadIndex | null {
  if (direction === 'next') {
    if (current >= 5) return null;
    return (current + 1) as SpreadIndex;
  }
  if (current <= 0) return null;
  return (current - 1) as SpreadIndex;
}

/**
 * Computes live drag progress in [0, 1].
 * When the target spread is locked, applies smooth physical peel resistance capped at ~14%.
 */
export function computeDragProgress(
  rawFraction: number,
  isTargetLocked: boolean
): number {
  const clamped = Math.max(0, Math.min(1, rawFraction));
  if (!isTargetLocked) return clamped;
  // Soft rubber-band resistance asymptotic to LOCKED_DRAG_MAX_PROGRESS (0.14)
  return LOCKED_DRAG_MAX_PROGRESS * (1 - Math.exp(-clamped * 3.2));
}

/**
 * Computes the desktop horizontal translateX percentage for the unified 3D book stage.
 * - Closed Front Cover (0): -25% (so right-half cover sits dead-center)
 * - Open Spreads (1..4): 0% (full 2-page spread centered)
 * - Closed Back Cover (5): +25% (so left-half back cover sits dead-center)
 * Interpolates 1:1 with live drag progress during cover lifts (0 <-> 1 and 4 <-> 5).
 */
export function computeStageTranslateXPercent(params: {
  spread: SpreadIndex;
  isDesktop: boolean;
  dragDirection: 'next' | 'prev' | null;
  dragProgress: number;
  dragBlocked: boolean;
}): number {
  if (!params.isDesktop) return 0;

  const baseShift =
    params.spread === 0 ? -25 : params.spread === 5 ? 25 : 0;

  if (!params.dragDirection || params.dragBlocked) {
    return baseShift;
  }

  const p = Math.max(0, Math.min(1, params.dragProgress));

  // Opening Front Cover: 0 -> 1 (-25% -> 0%)
  if (params.spread === 0 && params.dragDirection === 'next') {
    return -25 * (1 - p);
  }
  // Closing Front Cover: 1 -> 0 (0% -> -25%)
  if (params.spread === 1 && params.dragDirection === 'prev') {
    return -25 * p;
  }
  // Closing to Back Cover: 4 -> 5 (0% -> +25%)
  if (params.spread === 4 && params.dragDirection === 'next') {
    return 25 * p;
  }
  // Reopening from Back Cover: 5 -> 4 (+25% -> 0%)
  if (params.spread === 5 && params.dragDirection === 'prev') {
    return 25 * (1 - p);
  }

  return baseShift;
}

export function isCoverTransition(from: SpreadIndex, to: SpreadIndex): boolean {
  return (
    (from === 0 && to === 1) ||
    (from === 1 && to === 0) ||
    (from === 4 && to === 5) ||
    (from === 5 && to === 4)
  );
}
