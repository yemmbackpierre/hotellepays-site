'use client';

import React from 'react';
import type { CharacterThemeKey } from '@/app/types/events';

interface FestiveCharacterSvgProps {
  theme: CharacterThemeKey;
  primaryColor?: string;
  accentColor?: string;
  className?: string;
}

export default function FestiveCharacterSvg({
  theme,
  primaryColor = '#5A0A0A',
  accentColor = '#E5B869',
  className = '',
}: FestiveCharacterSvgProps) {
  if (!theme || theme === 'none') return null;

  switch (theme) {
    case 'crescent_lantern_bearer':
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          {/* Glowing Golden Crescent Moon */}
          <path
            d="M68 16C50 18 36 33 36 52C36 72 52 88 72 88C79 88 85 86 91 82C83 89 72 93 60 93C37 93 19 75 19 52C19 30 37 12 60 12C63 12 65 13 68 16Z"
            fill={accentColor}
            fillOpacity="0.92"
          />
          {/* Hanging Brass Lantern */}
          <line x1="76" y1="36" x2="76" y2="54" stroke={accentColor} strokeWidth="1.8" />
          <path d="M67 56H85L89 65V81L76 89L63 81V65L67 56Z" stroke={accentColor} strokeWidth="2" fill={primaryColor} fillOpacity="0.75" />
          <circle cx="76" cy="72" r="5.5" fill="#FFF3C4" fillOpacity="0.9" />
          {/* Star Accent */}
          <path
            d="M93 26L95.5 31.5L101 34L95.5 36.5L93 42L90.5 36.5L85 34L90.5 31.5L93 26Z"
            fill={accentColor}
          />
        </svg>
      );

    case 'tabaski_ram':
      return (
        <svg
          viewBox="0 0 130 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          {/* Stylized Noble Tabaski Ram Emblem */}
          <circle cx="65" cy="56" r="44" stroke={accentColor} strokeWidth="1.2" strokeOpacity="0.45" strokeDasharray="4 4" />
          {/* Fleece Body */}
          <path
            d="M44 64C37 64 33 58 35 51C36 44 43 40 50 41C55 36 66 36 73 41C81 40 89 45 90 53C91 61 85 67 78 68C75 74 67 77 59 75C52 77 45 73 44 64Z"
            fill="#FAF8F5"
            stroke={accentColor}
            strokeWidth="1.8"
          />
          {/* Legs */}
          <line x1="50" y1="74" x2="48" y2="90" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <line x1="60" y1="75" x2="60" y2="90" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <line x1="74" y1="73" x2="76" y2="90" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          {/* Head & Noble Spiral Horn */}
          <ellipse cx="90" cy="50" rx="10" ry="8" fill={primaryColor} stroke={accentColor} strokeWidth="1.6" />
          <path
            d="M84 44C77 36 86 28 95 34C101 38 98 46 91 45"
            stroke={accentColor}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="94" cy="49" r="1.4" fill="#FAF8F5" />
          {/* Crescent Star Crest */}
          <path
            d="M27 25C22 27 20 33 23 38C25 42 30 43 34 41C29 41 25 37 25 32C25 29 26 27 27 25Z"
            fill={accentColor}
          />
        </svg>
      );

    case 'santa_sleigh':
      return (
        <svg
          viewBox="0 0 140 100"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          {/* Stylized Festive Evergreen & Gold Sleigh Crest */}
          <path
            d="M36 74L48 56H41L52 40H46L56 24L66 40H60L71 56H64L76 74H36Z"
            fill={primaryColor}
            stroke={accentColor}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M56 17L58 21L62 22.5L58 24L56 28L54 24L50 22.5L54 21L56 17Z"
            fill={accentColor}
          />
          {/* Sleigh Ribbon */}
          <path
            d="M78 72C86 72 95 66 99 58H116C116 69 107 78 93 78H73"
            stroke={accentColor}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M82 65C85 57 96 54 106 58"
            stroke={primaryColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="106" cy="48" r="5" fill={primaryColor} stroke={accentColor} strokeWidth="1.5" />
        </svg>
      );

    case 'valentine_hearts':
      return (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          <path
            d="M55 82C33 67 22 53 22 39C22 29 30 22 39 22C46 22 52 26 55 32C58 26 64 22 71 22C80 22 88 29 88 39C88 53 77 67 55 82Z"
            fill={primaryColor}
            fillOpacity="0.88"
            stroke={accentColor}
            strokeWidth="1.8"
          />
          <path
            d="M78 68C67 60 62 53 62 46C62 41 66 37 71 37C74 37 77 39 78 42C79 39 82 37 85 37C90 37 94 41 94 46C94 53 89 60 78 68Z"
            fill={accentColor}
            fillOpacity="0.85"
          />
        </svg>
      );

    case 'new_year_champagne':
      return (
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          {/* Art Deco Clink Flutes & Starburst */}
          <path d="M40 34L48 64L34 66L40 34Z" stroke={accentColor} strokeWidth="2" fill={accentColor} fillOpacity="0.25" />
          <line x1="41" y1="65" x2="39" y2="88" stroke={accentColor} strokeWidth="2" />
          <line x1="32" y1="88" x2="46" y2="88" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />

          <path d="M76 32L68 62L82 64L76 32Z" stroke={accentColor} strokeWidth="2" fill={primaryColor} fillOpacity="0.45" />
          <line x1="75" y1="63" x2="77" y2="86" stroke={accentColor} strokeWidth="2" />
          <line x1="70" y1="86" x2="84" y2="86" stroke={accentColor} strokeWidth="2" strokeLinecap="round" />

          <path d="M58 14L60.5 22L68 24.5L60.5 27L58 35L55.5 27L48 24.5L55.5 22L58 14Z" fill={accentColor} />
          <circle cx="52" cy="40" r="2" fill={accentColor} />
          <circle cx="64" cy="44" r="1.8" fill={accentColor} />
        </svg>
      );

    case 'easter_spring':
      return (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          <ellipse cx="60" cy="64" rx="22" ry="28" fill="#FAF8F5" stroke={accentColor} strokeWidth="2" />
          <path d="M39 58C48 52 54 64 60 58C66 52 72 64 81 58" stroke={primaryColor} strokeWidth="2" />
          <path d="M42 71H78" stroke={accentColor} strokeWidth="1.6" strokeDasharray="3 3" />
          <path d="M48 39C44 23 50 15 54 22C57 27 56 35 55 39" fill="#FAF8F5" stroke={accentColor} strokeWidth="1.8" />
          <path d="M72 39C76 23 70 15 66 22C63 27 64 35 65 39" fill="#FAF8F5" stroke={accentColor} strokeWidth="1.8" />
        </svg>
      );

    case 'womens_day_floral':
    case 'wedding_arch':
      return (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          <circle cx="60" cy="55" r="32" stroke={accentColor} strokeWidth="1.8" strokeDasharray="5 4" />
          <circle cx="60" cy="55" r="10" fill={primaryColor} stroke={accentColor} strokeWidth="1.8" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={deg}
              cx="60"
              cy="34"
              rx="6"
              ry="12"
              transform={`rotate(${deg} 60 55)`}
              fill={accentColor}
              fillOpacity="0.55"
              stroke={accentColor}
              strokeWidth="1.2"
            />
          ))}
        </svg>
      );

    case 'sun_umbrella':
      return (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          <circle cx="84" cy="28" r="11" fill={accentColor} fillOpacity="0.85" />
          <path d="M26 56C34 38 78 38 86 56H26Z" fill={primaryColor} stroke={accentColor} strokeWidth="2" />
          <path d="M46 56C49 43 63 43 66 56" stroke={accentColor} strokeWidth="1.5" fill={accentColor} fillOpacity="0.3" />
          <line x1="56" y1="56" x2="56" y2="88" stroke={accentColor} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M24 88C38 83 72 83 88 88" stroke={accentColor} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'festive_host':
    default:
      return (
        <svg
          viewBox="0 0 120 110"
          fill="none"
          aria-hidden="true"
          className={`w-full h-full ${className}`}
        >
          <rect x="26" y="24" width="68" height="62" rx="16" fill={primaryColor} fillOpacity="0.9" stroke={accentColor} strokeWidth="1.8" />
          <text
            x="60"
            y="62"
            textAnchor="middle"
            fill={accentColor}
            fontSize="24"
            fontFamily="Georgia, serif"
            fontWeight="bold"
          >
            LP
          </text>
          <path d="M60 12L62.5 18L68.5 20L62.5 22L60 28L57.5 22L51.5 20L57.5 18L60 12Z" fill={accentColor} />
        </svg>
      );
  }
}
