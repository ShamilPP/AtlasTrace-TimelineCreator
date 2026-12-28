import React from "react";

interface BrandIconProps {
  size?: number;
  className?: string;
}

/**
 * Bespoke AtlasTrace brand mark: obsidian squircle + sweeping glowing multi-colour
 * travel route rising from a subtle waypoint dot to a luminous pulsing destination beacon.
 */
export const BrandIcon: React.FC<BrandIconProps> = ({ size = 36, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="at-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0f2537" />
        <stop offset="55%" stopColor="#081421" />
        <stop offset="100%" stopColor="#050b13" />
      </linearGradient>
      <linearGradient id="at-ring" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#34d399" stopOpacity="0.85" />
        <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.65" />
        <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id="at-route" x1="14" y1="48" x2="48" y2="16" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fbbf24" />
        <stop offset="32%" stopColor="#ff6b6b" />
        <stop offset="68%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#34d399" />
      </linearGradient>
      <radialGradient id="at-glow" cx="44" cy="18" r="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.95" />
        <stop offset="45%" stopColor="#34d399" stopOpacity="0.35" />
        <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="at-trail2" x1="16" y1="30" x2="44" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.7" />
        <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.55" />
      </linearGradient>
    </defs>

    {/* Obsidian squircle base with luminous gradient hairline border */}
    <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#at-bg)" />
    <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" stroke="url(#at-ring)" strokeWidth="1.5" />

    {/* Subtle cartographic contour arcs */}
    <path d="M6 34 C18 28, 30 38, 58 26" stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1.2" />
    <path d="M6 46 C22 40, 38 50, 58 38" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1.2" />

    {/* Secondary subtle braided route echo */}
    <path
      d="M17 48 C15 36, 26 26, 33 34 C38 40, 44 38, 44 19"
      stroke="url(#at-trail2)"
      strokeWidth="2.8"
      strokeLinecap="round"
      fill="none"
    />

    {/* Primary glowing route ribbon — soft outer bloom */}
    <path
      d="M17 48 C25 46, 24 30, 34 31 C41 32, 43 26, 44 18"
      stroke="url(#at-route)"
      strokeWidth="9"
      strokeOpacity="0.28"
      strokeLinecap="round"
      fill="none"
    />

    {/* Primary glowing route ribbon — crisp vivid core */}
    <path
      d="M17 48 C25 46, 24 30, 34 31 C41 32, 43 26, 44 18"
      stroke="url(#at-route)"
      strokeWidth="4.4"
      strokeLinecap="round"
      fill="none"
    />

    {/* White filament highlight */}
    <path
      d="M17 48 C25 46, 24 30, 34 31 C41 32, 43 26, 44 18"
      stroke="#ffffff"
      strokeOpacity="0.55"
      strokeWidth="1.4"
      strokeLinecap="round"
      fill="none"
    />

    {/* Origin dot */}
    <circle cx="17" cy="48" r="3.4" fill="#fbbf24" />
    <circle cx="17" cy="48" r="1.5" fill="#ffffff" />

    {/* Destination pulsing beacon */}
    <circle cx="44" cy="18" r="13" fill="url(#at-glow)" />
    <circle cx="44" cy="18" r="8.2" stroke="#6ee7b7" strokeOpacity="0.55" strokeWidth="1.4" />
    <circle cx="44" cy="18" r="4.6" fill="#ffffff" stroke="#34d399" strokeWidth="1.6" />
  </svg>
);
