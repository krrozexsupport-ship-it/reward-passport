import React from 'react';

export const SunlitLeafShadowOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden select-none"
    >
      {/* Warm afternoon sunlit window beams */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 58% 50% at 20% 12%, rgba(255, 246, 212, 0.16) 0%, rgba(255, 238, 185, 0.05) 45%, transparent 74%), radial-gradient(ellipse 46% 44% at 84% 78%, rgba(255, 243, 200, 0.11) 0%, transparent 65%)',
          mixBlendMode: 'screen',
        }}
      />

      {/* Soft blurred organic tree-leaf shadows cast across mat and passport */}
      <svg
        className="absolute -top-16 -right-12 h-[125%] w-[125%] opacity-[0.19] blur-[14px]"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <g fill="#0c2618">
          {/* Upper-right botanical canopy branch */}
          <path d="M1180,-30 C1120,65 1045,145 940,195 C1030,185 1130,130 1205,30 Z" />
          <ellipse cx="1075" cy="115" rx="92" ry="34" transform="rotate(-32 1075 115)" />
          <ellipse cx="1210" cy="165" rx="108" ry="38" transform="rotate(-18 1210 165)" />
          <ellipse cx="1310" cy="85" rx="84" ry="30" transform="rotate(-42 1310 85)" />
          <ellipse cx="950" cy="220" rx="76" ry="26" transform="rotate(-24 950 220)" />
          <ellipse cx="1145" cy="275" rx="86" ry="30" transform="rotate(-12 1145 275)" />
          <ellipse cx="1290" cy="315" rx="95" ry="32" transform="rotate(-28 1290 315)" />

          {/* Lower-left dappled leaf cluster */}
          <ellipse cx="145" cy="725" rx="112" ry="38" transform="rotate(26 145 725)" />
          <ellipse cx="265" cy="810" rx="96" ry="34" transform="rotate(14 265 810)" />
          <ellipse cx="75" cy="610" rx="82" ry="28" transform="rotate(36 75 610)" />
          <ellipse cx="335" cy="680" rx="74" ry="24" transform="rotate(20 335 680)" />

          {/* Soft upper-left leaf edge */}
          <ellipse cx="95" cy="85" rx="90" ry="30" transform="rotate(28 95 85)" />
          <ellipse cx="215" cy="40" rx="76" ry="24" transform="rotate(16 215 40)" />
        </g>
      </svg>
    </div>
  );
};
