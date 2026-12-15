import React, { useState } from 'react';
import { BRAND } from '../lib/brand';

interface BrandLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Renders the user's attached Rose X emblem (/assets/aistudio/Rose-X_117332bc.png)
 * with a crisp geometric SVG fallback so no broken image frame can ever occur.
 */
export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({ size = 28, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center rounded-[7px] bg-[#14171f] text-[#c7dcff] ${className}`}
      >
        <svg viewBox="0 0 100 100" className="h-[72%] w-[72%]" aria-hidden="true">
          <path
            d="M22 77 L22 28 Q22 24 26 24 L62 24 C80 24 80 48 62 48 L42 48 C38 48 40 74 60 74 L75 74"
            fill="none"
            stroke="currentColor"
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={BRAND.logoUrl}
      alt={`${BRAND.name} emblem`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`rounded-[7px] object-cover shadow-sm ${className}`}
    />
  );
};

/**
 * Coral-shadowed royal-cobalt halftone Rose X emblem block for Page 01.
 */
export const HalftoneHeroStamp: React.FC = () => {
  // 11x11 halftone pattern matching the continuous ribbon "R" mark of Rose X
  const patternRows = [
    '00000000000',
    '01111111000',
    '01111111100',
    '01100001110',
    '01100001110',
    '01101111100',
    '01101111000',
    '01101100000',
    '01100111110',
    '01100011110',
    '00000000000',
  ];

  return (
    <div className="relative inline-block">
      {/* Offset coral drop block */}
      <div
        aria-hidden="true"
        className="absolute inset-0 translate-x-2 translate-y-2 rounded-[10px] bg-[#e56b55]"
      />
      {/* Cobalt halftone main tile */}
      <div className="relative flex h-28 w-28 items-center justify-center rounded-[10px] border border-[#2f45c7] bg-[#4359e6] p-3 shadow-inner sm:h-32 sm:w-32">
        <svg viewBox="0 0 110 110" className="h-full w-full" aria-hidden="true">
          {patternRows.map((row, r) =>
            row.split('').map((cell, c) =>
              cell === '1' ? (
                <circle
                  key={`${r}-${c}`}
                  cx={c * 10 + 5}
                  cy={r * 10 + 5}
                  r={3.5}
                  fill="#f8f6ef"
                />
              ) : (
                <circle
                  key={`${r}-${c}`}
                  cx={c * 10 + 5}
                  cy={r * 10 + 5}
                  r={1.1}
                  fill="rgba(255,255,255,0.18)"
                />
              )
            )
          )}
        </svg>
      </div>
    </div>
  );
};

/**
 * Vertical perforated dot-punched ROSE X margin watermark on every open right page.
 */
export const PerforatedMarginWatermark: React.FC = () => {
  const letters = BRAND.name.replace(/\s+/g, ' ').split('');
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-7 bottom-7 right-2.5 flex flex-col items-center justify-between select-none"
    >
      <div className="flex flex-col items-center gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={`t-${i}`} className="h-1 w-1 rounded-full bg-[#2b2722]/20" />
        ))}
      </div>
      <div className="flex flex-col items-center gap-1">
        {letters.map((ch, idx) => (
          <span
            key={idx}
            className="font-mono text-[9px] font-bold leading-none text-[#2b2722]/25"
            style={{ textShadow: '0 1px 0 rgba(255,255,255,0.65)' }}
          >
            {ch === ' ' ? '·' : ch}
          </span>
        ))}
      </div>
      <div className="flex flex-col items-center gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <span key={`b-${i}`} className="h-1 w-1 rounded-full bg-[#2b2722]/20" />
        ))}
      </div>
    </div>
  );
};

/**
 * Realistic center saddle-stitched spine valley with 5 crisp white binding stitches.
 */
export const CenterSpineBinding: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 bottom-0 left-1/2 z-30 w-10 -translate-x-1/2 select-none"
    >
      {/* Curved paper valley shadow */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(20,16,12,0) 0%, rgba(20,16,12,0.14) 38%, rgba(12,10,8,0.34) 50%, rgba(20,16,12,0.14) 62%, rgba(20,16,12,0) 100%)',
        }}
      />
      {/* 5 crisp white saddle-stitch binding threads */}
      <div className="absolute inset-y-8 left-1/2 flex -translate-x-1/2 flex-col justify-between">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="relative flex flex-col items-center">
            <span className="h-1 w-1 rounded-full bg-[#1a1612]/55" />
            <span className="h-6 w-[2px] rounded-full bg-[#fbfaf6] shadow-[0_0_3px_rgba(0,0,0,0.45)]" />
            <span className="h-1 w-1 rounded-full bg-[#1a1612]/55" />
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Embossed 24-tooth gold scalloped foil seal ("VERIFIED 2027") for Page 08.
 */
export const GoldFoilSeal: React.FC = () => {
  const teeth = 24;
  const cx = 64;
  const cy = 64;
  const outerR = 58;
  const innerR = 50;
  const points: string[] = [];

  for (let i = 0; i < teeth * 2; i++) {
    const angle = (i * Math.PI) / teeth - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    points.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }

  return (
    <div className="relative inline-flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
      <svg viewBox="0 0 128 128" className="h-full w-full drop-shadow-[0_6px_12px_rgba(122,87,12,0.32)]">
        <defs>
          <linearGradient id="rosexGoldFoil" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f9e69b" />
            <stop offset="32%" stopColor="#ddb242" />
            <stop offset="56%" stopColor="#fff0b3" />
            <stop offset="82%" stopColor="#c29224" />
            <stop offset="100%" stopColor="#e8c35b" />
          </linearGradient>
        </defs>
        <polygon points={points.join(' ')} fill="url(#rosexGoldFoil)" stroke="#9e7417" strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r="41" fill="none" stroke="#8f6712" strokeWidth="1.2" strokeDasharray="3 2" />
        <circle cx={cx} cy={cy} r="36" fill="none" stroke="#fff4c7" strokeWidth="1" opacity="0.7" />
        <text
          x={cx}
          y={cy - 10}
          textAnchor="middle"
          className="fill-[#5c3f05] font-mono text-[8.5px] font-bold tracking-[0.2em]"
        >
          {BRAND.name}
        </text>
        <text
          x={cx}
          y={cy + 6}
          textAnchor="middle"
          className="fill-[#473003] font-condensed text-[16px] font-extrabold tracking-[0.12em]"
        >
          VERIFIED
        </text>
        <text
          x={cx}
          y={cy + 21}
          textAnchor="middle"
          className="fill-[#5c3f05] font-mono text-[10px] font-bold tracking-[0.22em]"
        >
          {BRAND.editionYear}
        </text>
      </svg>
    </div>
  );
};
