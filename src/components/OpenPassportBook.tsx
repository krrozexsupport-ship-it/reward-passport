import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import {
  generateBackCoverDataUrl,
  generateFrontCoverDataUrl,
  loadBrandLogoImage,
} from '../lib/coverArtwork';
import { playCoverTurnSound, playPageTurnSound } from '../lib/pageTurnSound';
import {
  PassportAccessState,
  SPREAD_TABS,
  SpreadIndex,
  canAccessSpread,
  computeDragProgress,
  computeStageTranslateXPercent,
  getNextSpreadTarget,
  isCoverTransition,
} from '../lib/passportNavigation';
import { CenterSpineBinding } from './PassportPageChrome';
import { PassportSpreadContentProps, renderSpreadHalf } from './PassportSpreads';
import { PeekingBookEphemera } from './PeekingBookEphemera';

interface OpenPassportBookProps {
  spread: SpreadIndex;
  onChangeSpread: (next: SpreadIndex) => void;
  access: PassportAccessState;
  contentProps: PassportSpreadContentProps;
  statusNotice: string | null;
  onStatusNotice: (msg: string | null) => void;
}

interface ActiveTurn {
  from: SpreadIndex;
  to: SpreadIndex;
  direction: 'next' | 'prev';
  progress: number;
  animating: boolean;
}

interface LiveDrag {
  pointerId: number;
  startX: number;
  direction: 'next' | 'prev' | null;
  target: SpreadIndex | null;
  progress: number;
  blocked: boolean;
  blockedReason: string | null;
  moved: boolean;
}

const TURN_DURATION_MS = 540;
const DRAG_DISTANCE_PX = 240;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, label, code, [data-no-page-drag="true"]'
    )
  );
}

export const OpenPassportBook: React.FC<OpenPassportBookProps> = ({
  spread,
  onChangeSpread,
  access,
  contentProps,
  statusNotice,
  onStatusNotice,
}) => {
  const bookRef = useRef<HTMLDivElement | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobileSide, setMobileSide] = useState<'left' | 'right'>('left');
  const [logoLoadedTick, setLogoLoadedTick] = useState(0);

  // Synchronous outgoing spread snapshot to guarantee ZERO refresh/flash on flip
  const [trackedSpread, setTrackedSpread] = useState<SpreadIndex>(spread);
  const [activeTurn, setActiveTurn] = useState<ActiveTurn | null>(null);
  const [liveDrag, setLiveDrag] = useState<LiveDrag | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  // Responsive desktop/mobile detector
  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Load attached Rose X image once so canvas covers upgrade seamlessly to exact bitmap halftone
  useEffect(() => {
    void loadBrandLogoImage().then((img) => {
      if (img) setLogoLoadedTick((n) => n + 1);
    });
  }, []);

  // Generate & cache procedural Voronoi pebble-grain leather covers
  const covers = useMemo(() => {
    void logoLoadedTick;
    return {
      frontCoverUrl: generateFrontCoverDataUrl(contentProps.user?.displayName),
      backCoverUrl: generateBackCoverDataUrl(),
    };
  }, [contentProps.user?.displayName, logoLoadedTick]);

  const startTurnAnimation = useCallback(
    (from: SpreadIndex, to: SpreadIndex, initialProgress = 0) => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);

      const direction: 'next' | 'prev' = to > from ? 'next' : 'prev';
      if (isCoverTransition(from, to)) {
        playCoverTurnSound(to === 1 || to === 4);
      } else {
        playPageTurnSound();
      }

      setActiveTurn({
        from,
        to,
        direction,
        progress: initialProgress,
        animating: false,
      });

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setActiveTurn((prev) => (prev ? { ...prev, progress: 1, animating: true } : null));
        });
      });

      const remainingDuration = Math.max(180, Math.round(TURN_DURATION_MS * (1 - initialProgress)));
      turnTimerRef.current = window.setTimeout(() => {
        setActiveTurn(null);
      }, remainingDuration + 30);
    },
    []
  );

  // Capture outgoing spread synchronously before paint when `spread` prop changes externally
  if (trackedSpread !== spread) {
    const prevSpread = trackedSpread;
    setTrackedSpread(spread);
    if (isDesktop && !activeTurn) {
      const direction: 'next' | 'prev' = spread > prevSpread ? 'next' : 'prev';
      setActiveTurn({
        from: prevSpread,
        to: spread,
        direction,
        progress: 0,
        animating: false,
      });
    }
    if (!isDesktop) {
      setMobileSide('left');
    }
  }

  // Trigger the smooth sweep whenever a synchronous turn snapshot was mounted
  useEffect(() => {
    if (activeTurn && !activeTurn.animating) {
      if (isCoverTransition(activeTurn.from, activeTurn.to)) {
        playCoverTurnSound(activeTurn.to === 1 || activeTurn.to === 4);
      } else {
        playPageTurnSound();
      }

      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);

      const initial = activeTurn.progress;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setActiveTurn((prev) => (prev ? { ...prev, progress: 1, animating: true } : null));
        });
      });

      const remainingDuration = Math.max(180, Math.round(TURN_DURATION_MS * (1 - initial)));
      turnTimerRef.current = window.setTimeout(() => {
        setActiveTurn(null);
      }, remainingDuration + 30);
    }
  }, [activeTurn]);

  useEffect(() => {
    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const attemptNavigate = useCallback(
    (target: SpreadIndex, initialProgress = 0) => {
      if (target === spread) return;
      const gate = canAccessSpread(target, access);
      if (!gate.allowed) {
        onStatusNotice(gate.reason);
        return;
      }
      onStatusNotice(null);
      const from = spread;
      setTrackedSpread(target);
      if (isDesktop) {
        startTurnAnimation(from, target, initialProgress);
      } else {
        if (isCoverTransition(from, target)) {
          playCoverTurnSound(target === 1 || target === 4);
        } else {
          playPageTurnSound();
        }
        setMobileSide('left');
      }
      onChangeSpread(target);
    },
    [access, isDesktop, onChangeSpread, onStatusNotice, spread, startTurnAnimation]
  );

  // Keyboard navigation: ArrowLeft, ArrowRight, Enter, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        const next = getNextSpreadTarget(spread, 'next');
        if (next !== null) {
          e.preventDefault();
          attemptNavigate(next);
        }
      } else if (e.key === 'ArrowLeft') {
        const prev = getNextSpreadTarget(spread, 'prev');
        if (prev !== null) {
          e.preventDefault();
          attemptNavigate(prev);
        }
      } else if (e.key === 'Enter' && spread === 0) {
        e.preventDefault();
        attemptNavigate(1);
      } else if (e.key === 'Escape' && spread > 0) {
        e.preventDefault();
        attemptNavigate(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attemptNavigate, spread]);

  // --- Pointer Drag & Cover Click Support ---
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || activeTurn || isInteractiveTarget(e.target)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setLiveDrag({
      pointerId: e.pointerId,
      startX: e.clientX,
      direction: null,
      target: null,
      progress: 0,
      blocked: false,
      blockedReason: null,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liveDrag || liveDrag.pointerId !== e.pointerId) return;
    const dx = e.clientX - liveDrag.startX;
    if (Math.abs(dx) < 8 && !liveDrag.moved) return;

    // Dragging left (dx < 0) turns forward ('next'); dragging right (dx > 0) turns backward ('prev')
    const direction: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
    const target = getNextSpreadTarget(spread, direction);
    if (target === null) {
      setLiveDrag({
        ...liveDrag,
        direction: null,
        target: null,
        progress: 0,
        moved: true,
      });
      return;
    }

    const gate = canAccessSpread(target, access);
    const rawFrac = Math.min(1, Math.abs(dx) / DRAG_DISTANCE_PX);
    const progress = computeDragProgress(rawFrac, !gate.allowed);

    setLiveDrag({
      ...liveDrag,
      direction,
      target,
      progress,
      blocked: !gate.allowed,
      blockedReason: gate.reason,
      moved: true,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!liveDrag || liveDrag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }

    const drag = liveDrag;
    setLiveDrag(null);

    if (!drag.moved) {
      // Click on closed Front Cover opens to Spread 1; click on closed Back Cover reopens to Spread 4
      if (spread === 0) {
        attemptNavigate(1);
      } else if (spread === 5) {
        attemptNavigate(4);
      }
      return;
    }

    if (drag.blocked && drag.blockedReason) {
      onStatusNotice(drag.blockedReason);
      return;
    }

    if (drag.target !== null && drag.progress >= 0.24) {
      attemptNavigate(drag.target, drag.progress);
    }
  };

  // --- Determine Visual State of Static Halves, Outer Leather Rim, and Turning Leaf ---
  const turnState: {
    kind: 'live' | 'animated';
    from: SpreadIndex;
    to: SpreadIndex;
    direction: 'next' | 'prev';
    progress: number;
    animating: boolean;
  } | null =
    liveDrag && liveDrag.direction && liveDrag.target !== null && liveDrag.progress > 0.005
      ? {
          kind: 'live',
          from: spread,
          to: liveDrag.target,
          direction: liveDrag.direction,
          progress: liveDrag.progress,
          animating: false,
        }
      : activeTurn
        ? {
            kind: 'animated',
            from: activeTurn.from,
            to: activeTurn.to,
            direction: activeTurn.direction,
            progress: activeTurn.progress,
            animating: activeTurn.animating,
          }
        : null;

  // Which spread rests under the left & right static halves?
  let staticLeftSpread: SpreadIndex | null = spread === 0 ? null : spread;
  let staticRightSpread: SpreadIndex | null = spread === 5 ? null : spread;

  if (turnState) {
    const { from, to, direction } = turnState;
    if (direction === 'next') {
      // Right leaf swings leftward (0deg -> -180deg)
      staticLeftSpread = from === 0 ? null : from;
      staticRightSpread = to === 5 ? null : to;
    } else {
      // Left leaf swings rightward (0deg -> +180deg)
      staticLeftSpread = to === 0 ? null : to;
      staticRightSpread = from === 5 ? null : from;
    }
  }

  // Outer royal-indigo leather rim shrinks strictly to the resting half during cover lifts
  // so the real green cutting mat shows cleanly underneath the lifting cover!
  const isFrontCoverLift =
    turnState !== null &&
    ((turnState.from === 0 && turnState.to === 1) ||
      (turnState.from === 1 && turnState.to === 0));
  const isBackCoverLift =
    turnState !== null &&
    ((turnState.from === 4 && turnState.to === 5) ||
      (turnState.from === 5 && turnState.to === 4));

  const rimBoundsClass = !isDesktop
    ? '-inset-[7px] rounded-[18px]'
    : spread === 0 && !turnState
      ? '-top-[7px] -bottom-[7px] left-1/2 -right-[7px] rounded-r-[18px] rounded-l-[7px]'
      : spread === 5 && !turnState
        ? '-top-[7px] -bottom-[7px] -left-[7px] right-1/2 rounded-l-[18px] rounded-r-[7px]'
        : isFrontCoverLift
          ? '-top-[7px] -bottom-[7px] left-1/2 -right-[7px] rounded-r-[18px] rounded-l-[7px]'
          : isBackCoverLift
            ? '-top-[7px] -bottom-[7px] -left-[7px] right-1/2 rounded-l-[18px] rounded-r-[7px]'
            : '-inset-[8px] rounded-[18px]';

  // Compute smooth horizontal centering glide (-25% front cover, 0% open, +25% back cover)
  const translateXPercent = computeStageTranslateXPercent({
    spread: activeTurn ? activeTurn.to : spread,
    isDesktop,
    dragDirection: liveDrag?.direction ?? null,
    dragProgress: liveDrag?.progress ?? 0,
    dragBlocked: Boolean(liveDrag?.blocked),
  });

  // Ephemera anchor follows resting cover half when closed
  const ephemeraSpread: SpreadIndex =
    isFrontCoverLift ? 0 : isBackCoverLift ? 5 : activeTurn ? activeTurn.to : spread;

  // Turning leaf faces (real outgoing and incoming pages/covers — never blank)
  const leafNode = (() => {
    if (!isDesktop || !turnState) return null;
    const { kind, from, to, direction, progress, animating } = turnState;

    const isNext = direction === 'next';
    const angleDeg = isNext ? -180 * progress : 180 * progress;
    const frontContent = renderSpreadHalf(from, isNext ? 'right' : 'left', {
      ...contentProps,
      interactive: false,
    }, covers);
    const backContent = renderSpreadHalf(to, isNext ? 'left' : 'right', {
      ...contentProps,
      interactive: false,
    }, covers);

    const shadowOpacity = Math.sin(progress * Math.PI) * 0.28;
    const isCoverLeaf = isCoverTransition(from, to);

    return (
      <div
        data-testid={kind === 'live' ? 'live-page-leaf' : 'active-page-turn-leaf'}
        className={`passport-leaf-transition pointer-events-none absolute top-0 bottom-0 z-35 w-1/2 preserve-3d ${
          isNext ? 'left-1/2 origin-left' : 'left-0 origin-right'
        }`}
        style={{
          transform: `rotateY(${angleDeg}deg)`,
          transition:
            kind === 'live'
              ? 'none'
              : animating
                ? `transform ${TURN_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : 'none',
          willChange: 'transform',
        }}
      >
        {/* Front face of turning leaf */}
        <div
          className={`absolute inset-0 overflow-hidden backface-hidden ${
            isNext
              ? isCoverLeaf
                ? 'rounded-r-[16px] rounded-l-[5px]'
                : 'rounded-r-[10px]'
              : isCoverLeaf
                ? 'rounded-l-[16px] rounded-r-[5px]'
                : 'rounded-l-[10px]'
          } shadow-[0_14px_34px_rgba(8,22,16,0.34)]`}
        >
          {frontContent}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isNext
                ? `linear-gradient(90deg, rgba(0,0,0,${shadowOpacity}) 0%, transparent 45%)`
                : `linear-gradient(270deg, rgba(0,0,0,${shadowOpacity}) 0%, transparent 45%)`,
            }}
          />
        </div>

        {/* Back face of turning leaf */}
        <div
          className={`absolute inset-0 overflow-hidden backface-hidden ${
            isNext
              ? isCoverLeaf
                ? 'rounded-l-[16px] rounded-r-[5px]'
                : 'rounded-l-[10px]'
              : isCoverLeaf
                ? 'rounded-r-[16px] rounded-l-[5px]'
                : 'rounded-r-[10px]'
          } shadow-[0_14px_34px_rgba(8,22,16,0.34)]`}
          style={{ transform: 'rotateY(180deg)' }}
        >
          {backContent}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: isNext
                ? `linear-gradient(270deg, rgba(0,0,0,${shadowOpacity}) 0%, transparent 45%)`
                : `linear-gradient(90deg, rgba(0,0,0,${shadowOpacity}) 0%, transparent 45%)`,
            }}
          />
        </div>
      </div>
    );
  })();

  const showCenterSpine =
    isDesktop &&
    staticLeftSpread !== null &&
    staticRightSpread !== null &&
    !isFrontCoverLift &&
    !isBackCoverLift;

  const mobilePageNumbers: [string, string] =
    spread === 1
      ? ['Page 01', 'Page 02']
      : spread === 2
        ? ['Page 03', 'Page 04']
        : spread === 3
          ? ['Page 05', 'Page 06']
          : ['Page 07', 'Page 08'];

  return (
    <div className="relative z-20 flex w-full flex-col items-center justify-center overflow-visible px-3 sm:px-6">
      {/* Mobile Page 01 | Page 02 Switcher for Open Spreads */}
      {!isDesktop && spread >= 1 && spread <= 4 && (
        <div
          role="tablist"
          aria-label="Passport page toggle"
          className="mb-3 inline-flex items-center gap-1 rounded-[8px] border border-white/20 bg-[#1c4d32]/85 p-1 shadow-md backdrop-blur-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileSide === 'left'}
            onClick={() => setMobileSide('left')}
            className={`cursor-pointer rounded-[6px] px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
              mobileSide === 'left'
                ? 'bg-[#f5f2ea] text-[#17234d] shadow-xs'
                : 'text-[#d9f0e2] hover:text-white'
            }`}
          >
            {mobilePageNumbers[0]}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileSide === 'right'}
            onClick={() => setMobileSide('right')}
            className={`cursor-pointer rounded-[6px] px-3.5 py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap ${
              mobileSide === 'right'
                ? 'bg-[#f5f2ea] text-[#17234d] shadow-xs'
                : 'text-[#d9f0e2] hover:text-white'
            }`}
          >
            {mobilePageNumbers[1]}
          </button>
        </div>
      )}

      {/* Unclipped 3D Passport Book Stage (overflow-visible + perspective: 1900px) */}
      <div className="passport-perspective relative flex w-full items-center justify-center overflow-visible py-4 sm:py-5">
        <div
          ref={bookRef}
          data-testid="passport-book-stage"
          data-spread={spread}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`passport-glide-transition relative preserve-3d overflow-visible select-none ${
            isDesktop
              ? 'h-[560px] w-[820px] xl:h-[600px] xl:w-[880px]'
              : 'h-[472px] w-full max-w-[348px]'
          } ${spread === 0 || spread === 5 ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
          style={{
            transform: `translate3d(${translateXPercent}%, 0, 0)`,
            transition: liveDrag
              ? 'none'
              : `transform ${TURN_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        >
          {/* Peeking physical ephemera anchored strictly behind occupied book half */}
          <PeekingBookEphemera spread={ephemeraSpread} isDesktop={isDesktop} />

          {/* Outer royal-indigo leather cover rim (shrinks to resting half on cover lifts) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute z-10 border border-[#3a52a8]/45 bg-gradient-to-br from-[#23377f] via-[#1b2c6b] to-[#121f4e] shadow-[0_24px_48px_rgba(7,26,16,0.52),0_8px_18px_rgba(7,26,16,0.34)] ${rimBoundsClass}`}
          />

          {/* Book Interior & Static Halves */}
          {isDesktop ? (
            <div className="relative z-20 flex h-full w-full preserve-3d overflow-visible">
              {/* Left Static Half */}
              <div
                className={`relative h-full w-1/2 overflow-hidden ${
                  staticLeftSpread === 5
                    ? 'rounded-l-[16px] rounded-r-[5px]'
                    : 'rounded-l-[10px]'
                }`}
              >
                {staticLeftSpread !== null &&
                  renderSpreadHalf(staticLeftSpread, 'left', contentProps, covers)}
              </div>

              {/* Right Static Half */}
              <div
                className={`relative h-full w-1/2 overflow-hidden ${
                  staticRightSpread === 0
                    ? 'rounded-r-[16px] rounded-l-[5px]'
                    : 'rounded-r-[10px]'
                }`}
              >
                {staticRightSpread !== null &&
                  renderSpreadHalf(staticRightSpread, 'right', contentProps, covers)}
              </div>

              {/* Center Saddle-Stitched Spine Valley (5 crisp white stitches) */}
              {showCenterSpine && <CenterSpineBinding />}

              {/* Real-Content 3D Turning Leaf (Live Drag or Click/Release Sweep) */}
              {leafNode}
            </div>
          ) : (
            /* Mobile Single-Page Centered Layout */
            <div className="relative z-20 h-full w-full overflow-hidden rounded-[12px] shadow-[0_18px_36px_rgba(7,26,16,0.42)]">
              {spread === 0
                ? renderSpreadHalf(0, 'right', contentProps, covers)
                : spread === 5
                  ? renderSpreadHalf(5, 'left', contentProps, covers)
                  : renderSpreadHalf(spread, mobileSide, contentProps, covers)}
            </div>
          )}
        </div>
      </div>

      {/* Clear Locked-Spread / Action Status Notice */}
      <div className="min-h-[24px] text-center">
        {statusNotice && (
          <p
            role="status"
            className="inline-block rounded-[6px] border border-[#f5e7bd]/40 bg-[#19462d]/90 px-3 py-1 font-mono text-[10.5px] font-medium text-[#fcf4db] shadow-sm sm:text-[11px]"
          >
            {statusNotice}
          </p>
        )}
      </div>

      {/* Adaptive Bottom Controls */}
      <div className="mt-1.5 flex w-full max-w-[360px] flex-wrap items-center justify-center gap-1.5 sm:mt-2 sm:max-w-none sm:gap-2">
        {spread === 0 ? (
          <button
            type="button"
            onClick={() => attemptNavigate(1)}
            className="cursor-pointer rounded-[8px] border border-[#e8dfc9] bg-[#f6f1e4] px-7 py-3 font-condensed text-lg font-extrabold tracking-[0.14em] text-[#17234d] shadow-[0_10px_24px_rgba(7,26,16,0.34)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6f1e4] whitespace-nowrap"
          >
            OPEN YOUR PASSPORT
          </button>
        ) : spread === 5 ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => attemptNavigate(4)}
              className="cursor-pointer rounded-[8px] border border-[#e8dfc9] bg-[#f6f1e4] px-6 py-2.5 font-condensed text-base font-extrabold tracking-[0.12em] text-[#17234d] shadow-md transition-colors hover:bg-white whitespace-nowrap"
            >
              REOPEN LAST PAGE
            </button>
            <button
              type="button"
              onClick={() => attemptNavigate(0)}
              className="cursor-pointer rounded-[8px] border border-white/25 bg-[#1b4e32]/90 px-5 py-2.5 font-condensed text-base font-bold tracking-[0.12em] text-[#eef7f1] shadow-md transition-colors hover:bg-[#153e28] whitespace-nowrap"
            >
              FRONT COVER
            </button>
          </div>
        ) : (
          <nav
            aria-label="Passport spread navigation"
            className="flex flex-wrap items-center justify-center gap-1 rounded-[10px] border border-[#d6efe0]/25 bg-[#1b4c31]/92 p-1.5 shadow-[0_12px_28px_rgba(7,26,16,0.36)] backdrop-blur-sm sm:gap-1.5"
          >
            {/* Previous / Close Cover */}
            <button
              type="button"
              onClick={() => attemptNavigate((spread - 1) as SpreadIndex)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[7px] px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#e6f6ec] transition-colors hover:bg-white/10 sm:px-3 sm:py-2 sm:text-[11px] whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{spread === 1 ? 'Close Cover' : 'Previous'}</span>
            </button>

            <span aria-hidden="true" className="hidden h-5 w-px bg-white/15 sm:block" />

            {/* 4 Spread Tabs */}
            <div className="flex flex-wrap items-center justify-center gap-1">
              {SPREAD_TABS.map((tab) => {
                const gate = canAccessSpread(tab.spread, access);
                const isActive = spread === tab.spread;
                return (
                  <button
                    key={tab.spread}
                    type="button"
                    onClick={() => attemptNavigate(tab.spread)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-[7px] px-2 py-1.5 font-mono text-[10px] font-semibold transition-colors sm:gap-1.5 sm:px-3 sm:py-2 sm:text-[11px] whitespace-nowrap ${
                      isActive
                        ? 'bg-[#f5f2ea] text-[#17234d] shadow-xs'
                        : gate.allowed
                          ? 'text-[#d9f0e2] hover:bg-white/10 hover:text-white'
                          : 'text-[#b2d4bf]/75 hover:bg-white/8'
                    }`}
                  >
                    {!gate.allowed && <Lock className="h-2.5 w-2.5 shrink-0 opacity-80 sm:h-3 sm:w-3" />}
                    <span>
                      {tab.pages} {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <span aria-hidden="true" className="hidden h-5 w-px bg-white/15 sm:block" />

            {/* Close to Front Cover */}
            <button
              type="button"
              onClick={() => attemptNavigate(0)}
              className="cursor-pointer rounded-[7px] px-2 py-1.5 font-mono text-[10.5px] font-semibold text-[#cfe8d8] transition-colors hover:bg-white/10 hover:text-white sm:px-2.5 sm:py-2 sm:text-[11px] whitespace-nowrap"
            >
              Close
            </button>

            {/* Next Spread / Back Cover */}
            <button
              type="button"
              onClick={() => attemptNavigate((spread + 1) as SpreadIndex)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[7px] bg-[#f5f2ea]/15 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-white transition-colors hover:bg-[#f5f2ea]/25 sm:px-3 sm:py-2 sm:text-[11px] whitespace-nowrap"
            >
              <span>{spread === 4 ? 'Back Cover' : 'Next Spread'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
};
