import React from 'react';
import { BRAND } from '../lib/brand';
import { SpreadIndex } from '../lib/passportNavigation';

interface PeekingBookEphemeraProps {
  spread: SpreadIndex;
  isDesktop: boolean;
}

/**
 * Physical studio ephemera tucked neatly behind the passport book edges.
 * Dynamically scopes bounding anchor strictly to whichever half is occupied
 * (right half on Front Cover spread=0, left half on Back Cover spread=5,
 * full double-spread on spreads 1..4) so no card ever floats over empty mat.
 */
export const PeekingBookEphemera: React.FC<PeekingBookEphemeraProps> = ({
  spread,
  isDesktop,
}) => {
  const anchorClass = !isDesktop
    ? 'inset-0'
    : spread === 0
      ? 'top-0 bottom-0 left-1/2 right-0'
      : spread === 5
        ? 'top-0 bottom-0 left-0 right-1/2'
        : 'inset-0';

  const isClosed = spread === 0 || spread === 5;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${anchorClass} z-0 select-none transition-all duration-500 ease-out`}
    >
      {/* Top-Left: Vintage "Greetings from" Postcard Corner */}
      <div
        className={`absolute ${
          !isDesktop
            ? '-top-3 left-2'
            : isClosed
              ? '-top-4 left-4'
              : '-top-6 -left-7'
        } h-28 w-44 -rotate-[4.5deg] rounded-[6px] border border-[#d9ceb8] bg-[#f7f0df] p-2.5 shadow-[0_8px_18px_rgba(9,30,18,0.28)]`}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="font-serif text-[13px] italic leading-tight text-[#8f3f2f]">
              Greetings from
            </p>
            <p className="font-condensed text-[11px] font-bold tracking-[0.14em] text-[#2a3b6e]">
              {BRAND.name} STUDIO
            </p>
          </div>
          {/* Vintage postage stamp & cancel waves */}
          <div className="flex items-center gap-1">
            <svg width="24" height="14" viewBox="0 0 24 14" className="text-[#8a7d69]/65">
              <path
                d="M1 3 Q 6 0, 12 3 T 23 3 M1 7 Q 6 4, 12 7 T 23 7 M1 11 Q 6 8, 12 11 T 23 11"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
            </svg>
            <div className="h-7 w-6 border border-dashed border-[#c7b38f] bg-[#e9dec6]" />
          </div>
        </div>
      </div>

      {/* Top-Right: Cream & Gold Verified Barcode Ticket Stub */}
      <div
        className={`absolute ${
          !isDesktop
            ? '-top-3 right-2'
            : isClosed
              ? '-top-3.5 right-3'
              : '-top-5 -right-6'
        } flex h-24 w-48 rotate-[3.5deg] flex-col justify-between rounded-[6px] border border-[#d6be7a] bg-[#fbf4de] px-3 py-2 shadow-[0_8px_18px_rgba(9,30,18,0.28)]`}
      >
        <div className="flex items-center justify-between border-b border-dashed border-[#d1b467] pb-1">
          <span className="font-mono text-[8.5px] font-bold tracking-[0.12em] text-[#876214]">
            {BRAND.ticketCode}
          </span>
          <span className="font-mono text-[8px] font-semibold text-[#9a782b]">NO.027</span>
        </div>
        {/* Crisp barcode bars */}
        <svg viewBox="0 0 140 24" className="h-5 w-full text-[#2c2519]/85">
          {[2, 6, 9, 14, 17, 22, 24, 29, 34, 37, 42, 46, 49, 54, 59, 62, 67, 70, 76, 80, 84, 90, 93, 98, 102, 107, 111, 116, 120, 125, 130, 134].map(
            (x, idx) => (
              <rect
                key={x}
                x={x}
                y="2"
                width={idx % 3 === 0 ? 2.5 : 1.3}
                height="20"
                fill="currentColor"
              />
            )
          )}
        </svg>
      </div>

      {/* Bottom-Left: Rounded Cream Souvenir Card Edge */}
      <div
        className={`absolute -bottom-3 ${
          !isDesktop ? 'left-3' : isClosed ? 'left-5' : '-left-4'
        } h-20 w-40 rotate-[2.2deg] rounded-[12px] border border-[#dcd2be] bg-[#f4ede0] px-3 py-2 shadow-[0_8px_18px_rgba(9,30,18,0.26)]`}
      >
        <div className="flex h-full items-end justify-between">
          <span className="font-mono text-[8px] tracking-[0.16em] text-[#7c7364]">
            ARCHIVAL FOLIO · {BRAND.editionYear}
          </span>
          <span className="h-2.5 w-2.5 rounded-full border border-[#b5a78f]" />
        </div>
      </div>

      {/* Bottom-Right: Red Name-Card Corner */}
      <div
        className={`absolute -bottom-3 ${
          !isDesktop ? 'right-3' : isClosed ? 'right-4' : '-right-4'
        } h-20 w-36 -rotate-[3.5deg] rounded-[7px] border border-[#b7392e] bg-[#d44438] p-2.5 shadow-[0_8px_18px_rgba(9,30,18,0.3)]`}
      >
        <div className="flex h-full flex-col justify-end border border-[#f5c7c2]/45 px-2 pb-1">
          <span className="font-mono text-[7.5px] font-semibold tracking-[0.18em] text-[#fff1ef]/90">
            PASS HOLDER
          </span>
        </div>
      </div>
    </div>
  );
};
