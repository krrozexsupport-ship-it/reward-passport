import React from 'react';

const HORIZONTAL_NUMS = Array.from({ length: 21 }, (_, i) => i + 1);
const VERTICAL_NUMS = Array.from({ length: 11 }, (_, i) => i + 1);

export const CuttingMatBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#266341]"
    >
      {/* Subtle studio desk tone gradient across self-healing green rubber */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 50% 42%, #2f7750 0%, #2a6c48 48%, #22583a 100%)',
        }}
      />

      {/* Fine quarter-inch subdivision grid */}
      <div
        className="absolute inset-5 sm:inset-7 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(235, 248, 238, 0.32) 1px, transparent 1px), linear-gradient(to bottom, rgba(235, 248, 238, 0.32) 1px, transparent 1px)',
          backgroundSize: 'calc(100% / 84) calc(100% / 44)',
        }}
      />

      {/* Primary architectural 21x11 inch gridlines */}
      <div
        className="absolute inset-5 sm:inset-7 border border-[#d7eee0]/55"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(224, 246, 232, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(224, 246, 232, 0.28) 1px, transparent 1px)',
          backgroundSize: 'calc(100% / 21) calc(100% / 11)',
        }}
      >
        {/* Faint diagonal 45° & 60° alignment guide lines */}
        <svg
          className="absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="none"
          viewBox="0 0 1200 660"
        >
          <line x1="0" y1="660" x2="660" y2="0" stroke="#e2f5e8" strokeWidth="1" strokeDasharray="6 6" />
          <line x1="540" y1="660" x2="1200" y2="0" stroke="#e2f5e8" strokeWidth="1" strokeDasharray="6 6" />
          <line x1="0" y1="0" x2="660" y2="660" stroke="#e2f5e8" strokeWidth="1" strokeDasharray="4 8" />
          <line x1="540" y1="0" x2="1200" y2="660" stroke="#e2f5e8" strokeWidth="1" strokeDasharray="4 8" />
          <line x1="0" y1="330" x2="1200" y2="330" stroke="#e2f5e8" strokeWidth="1.2" opacity="0.55" />
          <line x1="600" y1="0" x2="600" y2="660" stroke="#e2f5e8" strokeWidth="1.2" opacity="0.55" />
        </svg>

        {/* Top Horizontal Ruler Numbers 1..21 + Tick Marks */}
        <div className="absolute -top-4 left-0 right-0 flex justify-between px-[2.3%]">
          {HORIZONTAL_NUMS.map((num) => (
            <div key={`top-${num}`} className="flex flex-col items-center">
              <span className="font-mono text-[9px] font-medium tracking-tight text-[#d9f0e2]/75 tabular-nums">
                {num}
              </span>
              <span className="mt-0.5 h-1.5 w-px bg-[#d9f0e2]/65" />
            </div>
          ))}
        </div>

        {/* Bottom Horizontal Ruler Numbers 1..21 + Tick Marks */}
        <div className="absolute -bottom-4 left-0 right-0 flex justify-between px-[2.3%]">
          {HORIZONTAL_NUMS.map((num) => (
            <div key={`bot-${num}`} className="flex flex-col items-center">
              <span className="mb-0.5 h-1.5 w-px bg-[#d9f0e2]/65" />
              <span className="font-mono text-[9px] font-medium tracking-tight text-[#d9f0e2]/75 tabular-nums">
                {num}
              </span>
            </div>
          ))}
        </div>

        {/* Left Vertical Ruler Numbers 1..11 */}
        <div className="absolute -left-5 top-0 bottom-0 hidden sm:flex flex-col justify-between py-[3.8%]">
          {VERTICAL_NUMS.map((num) => (
            <div key={`left-${num}`} className="flex items-center gap-1">
              <span className="w-3 text-right font-mono text-[9px] font-medium text-[#d9f0e2]/75 tabular-nums">
                {num}
              </span>
              <span className="h-px w-1.5 bg-[#d9f0e2]/65" />
            </div>
          ))}
        </div>

        {/* Right Vertical Ruler Numbers 1..11 */}
        <div className="absolute -right-5 top-0 bottom-0 hidden sm:flex flex-col justify-between py-[3.8%]">
          {VERTICAL_NUMS.map((num) => (
            <div key={`right-${num}`} className="flex items-center gap-1">
              <span className="h-px w-1.5 bg-[#d9f0e2]/65" />
              <span className="w-3 text-left font-mono text-[9px] font-medium text-[#d9f0e2]/75 tabular-nums">
                {num}
              </span>
            </div>
          ))}
        </div>

        {/* Corner crop marks */}
        <span className="absolute -top-1 -left-1 h-2.5 w-2.5 border-t-2 border-l-2 border-[#e4f6ea]/70" />
        <span className="absolute -top-1 -right-1 h-2.5 w-2.5 border-t-2 border-r-2 border-[#e4f6ea]/70" />
        <span className="absolute -bottom-1 -left-1 h-2.5 w-2.5 border-b-2 border-l-2 border-[#e4f6ea]/70" />
        <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 border-b-2 border-r-2 border-[#e4f6ea]/70" />
      </div>
    </div>
  );
};
