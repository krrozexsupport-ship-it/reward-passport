import React from 'react';

export const GIGBOUNTY_LOGO_SRC = '/assets/aistudio/Purple_Gradient_Geometric_G_Logo_f73af2af.png';

/**
 * User's official GigBounty Geometric G Logo badge
 */
export function GigBountyLogoImage({
  className = 'w-9 h-9',
  rounded = 'rounded-lg',
}: {
  className?: string;
  rounded?: string;
}) {
  return (
    <img
      src={GIGBOUNTY_LOGO_SRC}
      alt="GigBounty"
      className={`${className} ${rounded} object-cover select-none shadow-xs`}
    />
  );
}

export function GigBountyEmblem({ className = 'w-10 h-10' }: { className?: string }) {
  return <GigBountyLogoImage className={className} rounded="rounded-lg" />;
}

/**
 * Iconic Halftone / Geometric Cobalt Blue "G" Block with Coral Offset Shadow
 * Directly matches the signature Page 01 hero stamp of the 2026 Wrapped Passport
 * using the user's exact Geometric G silhouette!
 */
export function GigBountyHalftoneG({ className = 'w-44 h-44' }: { className?: string }) {
  return (
    <div className={`relative inline-block select-none ${className}`} aria-hidden="true">
      {/* Coral offset drop shadow plate */}
      <div className="absolute top-[7px] left-[7px] inset-0 bg-[#f06d6c]" />
      {/* Main royal cobalt square with dot-halftone texture + crisp Geometric G */}
      <div
        className="relative w-full h-full bg-[#4560f0] flex items-center justify-center overflow-hidden"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.22) 1.25px, transparent 1.25px)',
          backgroundSize: '6px 6px',
        }}
      >
        <svg viewBox="0 0 100 100" className="w-[74%] h-[74%]" fill="none">
          {/* Exact user Geometric G shape */}
          <path
            d="M16 14 H84 V32 H35 V68 H65 V56 H49 V40 H84 V86 H16 Z"
            fill="#f7f4ec"
          />
        </svg>
      </div>
    </div>
  );
}

/**
 * Perforated Dot-Matrix Vertical Margin Punch ("GIGBOUNTY")
 * Matches the vertical perforated dot-punched "AISTUDIO" along the right margin of every open spread.
 */
export function PerforatedMarginPunch({
  word = 'GIGBOUNTY',
  darkText = true,
}: {
  word?: string;
  darkText?: boolean;
}) {
  return (
    <div
      className={`hidden sm:flex flex-col items-center justify-center gap-[3px] pointer-events-none select-none absolute right-2.5 top-14 z-10 font-mono text-[10px] font-bold leading-none tracking-tight ${
        darkText ? 'text-[#202634]/35' : 'text-white/35'
      }`}
      style={{
        textShadow: darkText
          ? '0 0.5px 0 rgba(255,255,255,0.6)'
          : '0 0.5px 0 rgba(0,0,0,0.35)',
      }}
      aria-hidden="true"
    >
      {word.split('').map((ch, idx) => (
        <span
          key={`${ch}-${idx}`}
          className="inline-block"
          style={{
            letterSpacing: '0.02em',
            borderBottom: `1px dotted ${darkText ? 'rgba(32,38,52,0.22)' : 'rgba(255,255,255,0.25)'}`,
            paddingBottom: '1px',
          }}
        >
          {ch}
        </span>
      ))}
    </div>
  );
}

/**
 * Iconic Red-Bordered "HELLO my name is" Sticker (Spread 1 bottom-right corner)
 */
export function HelloNameSticker({
  name,
  subtitle = 'GIGBOUNTY · CLASS OF 2026',
  className = '',
}: {
  name: string;
  subtitle?: string;
  className?: string;
}) {
  const shortName = (name || 'MEMBER').trim().split(/\s+/)[0].slice(0, 14).toUpperCase();
  return (
    <div
      className={`inline-block w-[164px] rounded-[9px] bg-[#dd5456] p-[5px] shadow-[0_8px_18px_rgba(12,18,32,0.24)] select-none pointer-events-none ${className}`}
      style={{ transform: 'rotate(-10deg)' }}
      aria-hidden="true"
    >
      <div className="text-center text-white leading-none pt-0.5 pb-1">
        <div className="font-display text-[19px] font-extrabold tracking-[0.06em]">HELLO</div>
        <div className="font-editorial text-[9px] italic opacity-95 -mt-0.5">my name is</div>
      </div>
      <div className="bg-[#f9f6ef] rounded-[4px] py-2.5 px-2 text-center">
        <div
          className="text-[19px] text-[#171717] leading-none truncate"
          style={{ fontFamily: 'var(--font-marker)' }}
        >
          {shortName}
        </div>
      </div>
      <div className="text-center font-mono text-[6.5px] tracking-[0.14em] text-white/90 uppercase pt-1">
        {subtitle}
      </div>
    </div>
  );
}

/**
 * Embossed Gold Scalloped Foil Seal (Spread 4 right page — homage to "RENEWED 2027")
 */
export function GoldFoilSeal({
  topText = 'VERIFIED',
  yearText = '2026',
}: {
  topText?: string;
  yearText?: string;
}) {
  return (
    <div className="relative inline-flex items-center justify-center w-[76px] h-[76px] select-none pointer-events-none" aria-hidden="true">
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_4px_8px_rgba(32,20,4,0.28)]">
        <defs>
          <radialGradient id="goldSealGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff3c4" />
            <stop offset="40%" stopColor="#e5be5e" />
            <stop offset="75%" stopColor="#c49430" />
            <stop offset="100%" stopColor="#8d6516" />
          </radialGradient>
        </defs>
        {/* Scalloped 24-tooth starburst seal */}
        <path
          fill="url(#goldSealGrad)"
          stroke="#9c701b"
          strokeWidth="1"
          d={Array.from({ length: 48 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 48;
            const r = i % 2 === 0 ? 48 : 43.5;
            const x = 50 + Math.cos(ang) * r;
            const y = 50 + Math.sin(ang) * r;
            return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(' ') + ' Z'}
        />
        <circle cx="50" cy="50" r="37" fill="none" stroke="#fff4cc" strokeWidth="1.2" strokeDasharray="2 2" opacity="0.85" />
        <circle cx="50" cy="50" r="32" fill="none" stroke="#805810" strokeWidth="0.9" opacity="0.65" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-[#5c3d06] leading-tight">
        <span className="font-mono text-[7px] font-bold tracking-[0.14em] uppercase">
          {topText}
        </span>
        <span className="font-display text-[20px] font-extrabold tracking-tight -mt-0.5">
          {yearText}
        </span>
      </div>
    </div>
  );
}

/**
 * Peeking Physical Ephemera Cards tucked behind BOTH the closed & open passport book!
 * Exact homage to the postcards, stickers, and barcode ticket stubs peeking out in Images 1-9.
 */
export function PeekingBookEphemera({
  mode = 'open',
  hideLeftEdge = false,
  hideRightEdge = false,
}: {
  mode?: 'closed' | 'open' | 'closed-front' | 'closed-back';
  hideLeftEdge?: boolean;
  hideRightEdge?: boolean;
}) {
  const showRightHalfCards = mode !== 'closed-back' && !hideRightEdge;
  const showLeftBackCards = mode === 'closed-back';

  return (
    <div className="pointer-events-none select-none" aria-hidden="true">
      {/* Top peeking vintage postcard: "Greetings from" */}
      {showRightHalfCards && (
        <div
          className={`hidden sm:block absolute z-0 rounded-[6px] bg-[#f7f3ea] p-[4px] shadow-[0_6px_16px_rgba(5,26,15,0.34)] border border-black/10 ${
            mode === 'closed'
              ? '-top-6 left-[42%] -translate-x-1/2 w-[112px] h-[54px]'
              : mode === 'closed-front'
                ? '-top-6 left-[72%] -translate-x-1/2 w-[112px] h-[54px]'
                : '-top-6 left-[57%] -translate-x-1/2 w-[118px] h-[56px]'
          }`}
          style={{ transform: 'rotate(-3deg)' }}
        >
          <div className="w-full h-full rounded-[3px] bg-gradient-to-b from-[#5d4252] via-[#8c5a5c] to-[#d9946b] px-2 pt-1.5">
            <span className="font-editorial text-[11px] font-medium text-[#fff6e6] tracking-tight">
              Greetings from
            </span>
          </div>
        </div>
      )}

      {/* Bottom peeking cream & gold barcode reward ticket stub */}
      {showRightHalfCards && (
        <div
          className={`hidden sm:block absolute z-0 rounded-[7px] bg-[#f4efe4] px-2.5 py-2 shadow-[0_8px_18px_rgba(5,26,15,0.36)] border border-[#c7a24e]/55 ${
            mode === 'closed'
              ? '-bottom-7 left-[54%] -translate-x-1/2 w-[112px] h-[56px]'
              : mode === 'closed-front'
                ? '-bottom-7 left-[76%] -translate-x-1/2 w-[112px] h-[56px]'
                : '-bottom-7 left-[63%] -translate-x-1/2 w-[118px] h-[58px]'
          }`}
          style={{ transform: 'rotate(2.2deg)' }}
        >
          <div className="flex items-center justify-between font-mono text-[6.5px] tracking-[0.1em] text-[#5e523a] uppercase">
            <span>GB-2026</span>
            <span>VERIFIED</span>
          </div>
          <div
            className="mt-1.5 h-5 w-full opacity-80"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to right, #23201b 0px, #23201b 1.5px, transparent 1.5px, transparent 3.2px, #23201b 3.2px, #23201b 4px, transparent 4px, transparent 6px)',
            }}
          />
          <div className="mt-0.5 text-center font-mono text-[5.5px] tracking-[0.18em] text-[#6d624d]">
            GB-2026-VERIFIED
          </div>
        </div>
      )}

      {/* Closed Back Cover (left half) subtle peeking cream card edges */}
      {showLeftBackCards && (
        <>
          <div
            className="hidden sm:block absolute z-0 -top-6 left-[30%] -translate-x-1/2 w-[110px] h-[52px] rounded-[6px] bg-[#f6f3eb] shadow-[0_6px_16px_rgba(5,26,15,0.3)] border border-black/10"
            style={{ transform: 'rotate(2.5deg)' }}
          />
          <div
            className="hidden sm:block absolute z-0 -bottom-7 left-[24%] -translate-x-1/2 w-[110px] h-[54px] rounded-[7px] bg-[#f4efe4] shadow-[0_8px_18px_rgba(5,26,15,0.32)] border border-black/10"
            style={{ transform: 'rotate(-2deg)' }}
          />
        </>
      )}

      {/* Lower-left peeking rounded cream souvenir card edge */}
      {(mode === 'open' || mode === 'closed-back') && !hideLeftEdge && (
        <div
          className="hidden md:block absolute z-0 bottom-[10%] -left-5 w-10 h-24 rounded-l-[10px] bg-[#efeae0] shadow-[0_6px_14px_rgba(5,26,15,0.28)] border border-black/8"
          style={{ transform: 'rotate(-5deg)' }}
        />
      )}

      {/* Closed-front right peeking red name-card corner & sticker */}
      {(mode === 'closed' || mode === 'closed-front') && (
        <div
          className="hidden sm:block absolute z-0 bottom-[14%] -right-5 w-11 h-20 rounded-r-[9px] bg-[#dd5456] p-1 shadow-[0_8px_16px_rgba(5,26,15,0.34)]"
          style={{ transform: 'rotate(7deg)' }}
        >
          <div className="w-full h-full rounded-[4px] bg-[#f8f5ee]" />
        </div>
      )}
    </div>
  );
}

export function GoogleMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function PassportInkStamp({
  topText,
  centerText,
  bottomText,
  color = '#1B449C',
  rotation = '-6deg',
}: {
  topText: string;
  centerText: string;
  bottomText: string;
  color?: string;
  rotation?: string;
}) {
  return (
    <div
      className="inline-flex flex-col items-center justify-center rounded-full border-2 border-dashed px-4 py-3 select-none pointer-events-none"
      style={{
        borderColor: color,
        color,
        transform: `rotate(${rotation})`,
        opacity: 0.78,
      }}
      aria-hidden="true"
    >
      <span className="font-mono text-[8.5px] font-semibold tracking-[0.18em] uppercase">
        {topText}
      </span>
      <span
        className="my-0.5 border-y px-2 py-0.5 font-display text-sm font-bold tracking-[0.12em] uppercase"
        style={{ borderColor: color }}
      >
        {centerText}
      </span>
      <span className="font-mono text-[8px] tracking-[0.16em] uppercase">
        {bottomText}
      </span>
    </div>
  );
}

export function PassportRectStamp({
  topText = 'GIGBOUNTY',
  mainText = 'EXIT 2026',
  bottomText = 'CLEARED',
  color = '#1a1a1a',
  rotation = '-6deg',
}: {
  topText?: string;
  mainText?: string;
  bottomText?: string;
  color?: string;
  rotation?: string;
}) {
  return (
    <div
      className="inline-block rounded-[4px] border-[1.75px] px-3.5 py-2 select-none pointer-events-none text-center"
      style={{
        borderColor: color,
        color,
        transform: `rotate(${rotation})`,
        opacity: 0.82,
      }}
      aria-hidden="true"
    >
      <div className="font-mono text-[7.5px] font-bold tracking-[0.22em] uppercase opacity-80">
        {topText}
      </div>
      <div className="font-display text-[22px] font-extrabold leading-none tracking-[0.04em] my-0.5 uppercase">
        {mainText}
      </div>
      <div
        className="border-t pt-0.5 font-mono text-[7.5px] font-bold tracking-[0.2em] uppercase opacity-80"
        style={{ borderColor: color }}
      >
        {bottomText}
      </div>
    </div>
  );
}
