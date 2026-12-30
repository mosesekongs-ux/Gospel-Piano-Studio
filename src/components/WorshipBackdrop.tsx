import React from 'react';

/**
 * Atmospheric worship concert backdrop rendered purely with CSS gradients and crisp SVG silhouettes.
 * Reproduces the cool blue left spotlight beams + warm amber golden cross glow on the right
 * with zero external image dependencies.
 */
export function WorshipBackdrop({ isPlaying }: { isPlaying: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Base cinematic indigo-to-amber stage wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(108deg, #0b1633 0%, #111834 38%, #1a1b2e 58%, #3a2614 82%, #241910 100%)',
        }}
      />

      {/* Left cool blue spotlight beams */}
      <div
        className={`absolute -top-16 -left-8 h-[140%] w-[46%] transition-opacity duration-700 ${
          isPlaying ? 'opacity-90' : 'opacity-75'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 55% 45% at 28% 12%, rgba(70, 140, 255, 0.55) 0%, rgba(45, 95, 220, 0.18) 52%, transparent 80%)',
        }}
      />
      <div
        className="absolute top-0 left-[6%] h-full w-[22%] -skew-x-12 opacity-25"
        style={{
          background:
            'linear-gradient(180deg, rgba(130, 185, 255, 0.55) 0%, rgba(70, 140, 255, 0.08) 65%, transparent 100%)',
        }}
      />
      <div
        className="absolute top-0 left-[22%] h-full w-[14%] skew-x-12 opacity-20"
        style={{
          background:
            'linear-gradient(180deg, rgba(110, 170, 255, 0.5) 0%, rgba(70, 140, 255, 0.06) 65%, transparent 100%)',
        }}
      />

      {/* Right warm golden-amber sanctuary glow */}
      <div
        className={`absolute -top-8 -right-8 h-[135%] w-[48%] transition-opacity duration-700 ${
          isPlaying ? 'opacity-100' : 'opacity-85'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 46% 52% at 74% 38%, rgba(255, 198, 92, 0.62) 0%, rgba(255, 148, 42, 0.28) 42%, rgba(255, 130, 30, 0.05) 68%, transparent 85%)',
        }}
      />

      {/* Subtle glowing cross silhouette & bokeh haze on the right side */}
      <svg
        viewBox="0 0 960 320"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="crossGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF1C2" stopOpacity="0.92" />
            <stop offset="60%" stopColor="#FFB43C" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#D97A18" stopOpacity="0.45" />
          </linearGradient>
          <filter id="softBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" />
          </filter>
          <filter id="heavyBlur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>

        {/* Cross halo bloom */}
        <g filter="url(#heavyBlur)" opacity="0.55">
          <rect x="783" y="34" width="22" height="190" rx="6" fill="#FFD173" />
          <rect x="734" y="82" width="120" height="20" rx="6" fill="#FFD173" />
        </g>

        {/* Crisp glowing cross */}
        <g filter="url(#softBlur)" opacity="0.88">
          <rect x="788" y="38" width="12" height="182" rx="3" fill="url(#crossGlow)" />
          <rect x="740" y="85" width="108" height="12" rx="3" fill="url(#crossGlow)" />
        </g>

        {/* Subtle blue stage truss lights */}
        <circle cx="105" cy="18" r="10" fill="#BBD8FF" filter="url(#softBlur)" opacity="0.8" />
        <circle cx="242" cy="14" r="7" fill="#7FB5FF" filter="url(#softBlur)" opacity="0.6" />
        <circle cx="348" cy="24" r="6" fill="#6AA8FF" filter="url(#softBlur)" opacity="0.4" />

        {/* Distant crowd / choir silhouettes on the left */}
        <g fill="#0A0E1B" opacity="0.72">
          <path d="M0 320 L0 250 Q16 242 22 252 Q28 242 40 245 Q46 218 56 218 Q66 218 70 244 L78 244 Q86 226 98 228 Q106 205 118 206 Q128 206 132 232 Q142 220 154 228 L162 248 Q174 234 188 240 L205 262 Q220 252 235 264 L260 282 L290 320 Z" />
          {/* Raised arms left crowd */}
          <path d="M52 224 L42 192 Q41 188 46 189 L59 220 Z" />
          <path d="M122 214 L132 184 Q134 181 138 184 L128 218 Z" />
          <path d="M180 246 L172 218 Q173 215 177 217 L186 244 Z" />
        </g>

        {/* Ambient bokeh particles */}
        <g opacity="0.42">
          <circle cx="155" cy="96" r="4" fill="#6CA7FF" filter="url(#softBlur)" />
          <circle cx="300" cy="150" r="3" fill="#468CFF" filter="url(#softBlur)" />
          <circle cx="660" cy="128" r="3.5" fill="#FFB43C" filter="url(#softBlur)" />
          <circle cx="888" cy="70" r="4" fill="#FFD98C" filter="url(#softBlur)" />
          <circle cx="710" cy="212" r="2.5" fill="#FFB43C" filter="url(#softBlur)" />
        </g>

        {/* Foreground silhouetted worshipper with raised hands beneath the cross */}
        <g fill="#0A0B12" opacity="0.92">
          {/* Head */}
          <circle cx="766" cy="216" r="19" />
          {/* Shoulders & torso */}
          <path d="M726 320 L734 252 Q738 238 756 236 L776 236 Q794 238 800 252 L808 320 Z" />
          {/* Left raised arm */}
          <path d="M742 254 L708 212 Q694 188 686 168 L695 162 L703 176 L722 204 L750 242 Z" />
          {/* Right raised arm */}
          <path d="M790 254 L824 214 Q836 190 846 168 L837 162 L829 175 L810 204 L782 242 Z" />
        </g>
      </svg>

      {/* Measured contrast scrim so white lyrics and chord outline read effortlessly */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16,18,28,0.28) 0%, rgba(16,18,28,0.22) 55%, rgba(16,18,28,0.68) 100%)',
        }}
      />
    </div>
  );
}
