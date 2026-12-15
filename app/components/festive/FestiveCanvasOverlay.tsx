'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { FestiveThemeConfig, VisitorMotionPreference } from '@/app/types/events';
import { getPresetEmojis } from '@/app/lib/festiveThemeUtils';
import FestiveCharacterSvg from './FestiveCharacterSvg';

interface FestiveCanvasOverlayProps {
  theme: FestiveThemeConfig;
  motionPref?: VisitorMotionPreference;
  viewportMode?: 'auto' | 'desktop' | 'tablet' | 'mobile';
  contained?: boolean;
}

interface ParticleSeed {
  id: number;
  leftPct: number;
  topPct: number;
  sizePx: number;
  delaySec: number;
  durFactor: number;
  driftPx: number;
  rotDeg: number;
}

function buildSeeds(count: number, offset = 0): ParticleSeed[] {
  const list: ParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const idx = i + 1 + offset * 7;
    list.push({
      id: idx,
      leftPct: (idx * 17 + 7) % 94 + 3,
      topPct: (idx * 23 + 11) % 86 + 6,
      sizePx: 11 + ((idx * 5) % 11),
      delaySec: -((idx * 1.7) % 10),
      durFactor: 0.78 + ((idx % 5) * 0.14),
      driftPx: (idx % 2 === 0 ? 1 : -1) * (12 + (idx % 18)),
      rotDeg: (idx % 2 === 0 ? 1 : -1) * (90 + (idx % 120)),
    });
  }
  return list;
}

const SPEED_SECONDS: Record<FestiveThemeConfig['speed'], number> = {
  slow: 15.5,
  normal: 11,
  lively: 7.4,
};

export default function FestiveCanvasOverlay({
  theme,
  motionPref = 'normal',
  viewportMode = 'auto',
  contained = false,
}: FestiveCanvasOverlayProps) {
  const [detectedDevice, setDetectedDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener?.('change', syncMotion);

    const syncDevice = () => {
      const w = window.innerWidth;
      if (w < 640) setDetectedDevice('mobile');
      else if (w < 1024) setDetectedDevice('tablet');
      else setDetectedDevice('desktop');
    };
    syncDevice();
    window.addEventListener('resize', syncDevice, { passive: true });
    return () => {
      mqMotion.removeEventListener?.('change', syncMotion);
      window.removeEventListener('resize', syncDevice);
    };
  }, []);

  const effectiveDevice = viewportMode === 'auto' ? detectedDevice : viewportMode;
  const animationsDisabled = prefersReducedMotion || motionPref === 'off';

  const normalizedThemeIntensity =
    theme.intensity === 'normal' ? 'balanced' : theme.intensity || 'balanced';
  const effectiveIntensity: 'subtle' | 'balanced' | 'immersive' =
    motionPref === 'subtle' ? 'subtle' : normalizedThemeIntensity;

  const maxParticlesPerGroup = useMemo(() => {
    if (animationsDisabled) return 0;
    const base =
      effectiveDevice === 'mobile'
        ? 5
        : effectiveDevice === 'tablet'
          ? 9
          : 14;
    if (effectiveIntensity === 'subtle') return Math.max(3, Math.floor(base * 0.55));
    if (effectiveIntensity === 'immersive') return Math.round(base * 1.35);
    return base;
  }, [animationsDisabled, effectiveDevice, effectiveIntensity]);

  const baseDuration = SPEED_SECONDS[theme.speed || 'normal'];
  const anims = theme.animations;
  const opacityTarget =
    effectiveIntensity === 'subtle' ? 0.62 : effectiveIntensity === 'immersive' ? 0.94 : 0.82;

  const snowflakes = useMemo(
    () => (anims.snowflakes ? buildSeeds(maxParticlesPerGroup, 1) : []),
    [anims.snowflakes, maxParticlesPerGroup]
  );
  const stars = useMemo(
    () => (anims.stars ? buildSeeds(maxParticlesPerGroup, 2) : []),
    [anims.stars, maxParticlesPerGroup]
  );
  const hearts = useMemo(
    () => (anims.hearts ? buildSeeds(Math.max(3, Math.floor(maxParticlesPerGroup * 0.8)), 3) : []),
    [anims.hearts, maxParticlesPerGroup]
  );
  const flowers = useMemo(
    () => (anims.flowers ? buildSeeds(Math.max(3, Math.floor(maxParticlesPerGroup * 0.8)), 4) : []),
    [anims.flowers, maxParticlesPerGroup]
  );
  const confetti = useMemo(
    () => (anims.confetti ? buildSeeds(maxParticlesPerGroup, 5) : []),
    [anims.confetti, maxParticlesPerGroup]
  );
  const motes = useMemo(
    () => (anims.floatingParticles ? buildSeeds(maxParticlesPerGroup, 6) : []),
    [anims.floatingParticles, maxParticlesPerGroup]
  );
  const lanterns = useMemo(() => {
    if (!anims.lanterns || animationsDisabled) return [];
    const count = effectiveDevice === 'mobile' ? 2 : effectiveDevice === 'tablet' ? 4 : 6;
    const positions = [5, 14, 24, 76, 86, 94];
    return positions.slice(0, count).map((leftPct, idx) => ({
      id: idx,
      leftPct,
      stringLen: idx % 2 === 0 ? 32 : 52,
      delaySec: -(idx * 1.3),
    }));
  }, [anims.lanterns, animationsDisabled, effectiveDevice]);

  // Animated perimeter emojis (never blocking center content)
  const themedEmojiItems = useMemo(() => {
    if (anims.themedEmojis === false || animationsDisabled) return [];
    const palette = getPresetEmojis(theme.decorationPreset);
    if (theme.headerEmoji?.trim() && !palette.includes(theme.headerEmoji.trim())) {
      palette.unshift(theme.headerEmoji.trim());
    }
    const edgeCoords = [
      { leftPct: 3, topPct: 16 },
      { leftPct: 93, topPct: 18 },
      { leftPct: 4, topPct: 48 },
      { leftPct: 92, topPct: 46 },
      { leftPct: 5, topPct: 76 },
      { leftPct: 91, topPct: 72 },
      { leftPct: 12, topPct: 28 },
      { leftPct: 86, topPct: 30 },
    ];
    const maxCount =
      effectiveDevice === 'mobile'
        ? effectiveIntensity === 'subtle'
          ? 2
          : 4
        : effectiveIntensity === 'subtle'
          ? 4
          : effectiveIntensity === 'immersive'
            ? 8
            : 6;

    return edgeCoords.slice(0, maxCount).map((pos, idx) => ({
      id: idx,
      emoji: palette[idx % palette.length],
      leftPct: pos.leftPct,
      topPct: pos.topPct,
      sizePx: effectiveDevice === 'mobile' ? 18 : effectiveIntensity === 'immersive' ? 26 : 22,
      delaySec: -(idx * 1.15),
      durSec: Math.max(4, Math.round(baseDuration * (0.45 + (idx % 3) * 0.12))),
      driftPx: idx % 2 === 0 ? 10 : -10,
    }));
  }, [
    anims.themedEmojis,
    animationsDisabled,
    theme.decorationPreset,
    theme.headerEmoji,
    effectiveDevice,
    effectiveIntensity,
    baseDuration,
  ]);

  const positionClass = contained ? 'absolute inset-0 z-[20]' : 'fixed inset-0 z-[120]';

  if (animationsDisabled) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`${positionClass} pointer-events-none overflow-hidden select-none festive-anim`}
    >
      {/* Ambient Background Decoration / Corner Halos */}
      {anims.backgroundDecorations && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background:
              effectiveIntensity === 'immersive'
                ? `radial-gradient(circle at 12% 10%, ${theme.accentColor}26 0%, transparent 42%), radial-gradient(circle at 88% 14%, ${theme.primaryColor}22 0%, transparent 44%), radial-gradient(circle at 50% 92%, ${theme.secondaryColor}18 0%, transparent 45%)`
                : `radial-gradient(circle at 12% 10%, ${theme.accentColor}1C 0%, transparent 38%), radial-gradient(circle at 88% 14%, ${theme.primaryColor}18 0%, transparent 40%)`,
          }}
        />
      )}

      {/* Light Effects (Aura / Crescent Glow / Shimmer) */}
      {anims.lightEffects && theme.lightEffect !== 'none' && (
        <div
          className="absolute -top-20 left-1/2 -translate-x-1/2 w-[78%] h-60 rounded-full blur-3xl"
          style={{
            opacity: effectiveIntensity === 'subtle' ? 0.25 : effectiveIntensity === 'immersive' ? 0.44 : 0.34,
            background: `linear-gradient(90deg, transparent, ${theme.accentColor}, ${theme.secondaryColor}, transparent)`,
          }}
        />
      )}

      {/* Top Hanging Lanterns */}
      {lanterns.map((l) => (
        <div
          key={`lantern-${l.id}`}
          className="absolute top-0 festive-lantern-sway"
          style={{
            left: `${l.leftPct}%`,
            ['--festive-dur' as string]: `${Math.round(baseDuration * 0.55)}s`,
            animationDelay: `${l.delaySec}s`,
          }}
        >
          <svg
            width="30"
            height={l.stringLen + 42}
            viewBox={`0 0 28 ${l.stringLen + 40}`}
            fill="none"
          >
            <line
              x1="14"
              y1="0"
              x2="14"
              y2={l.stringLen}
              stroke={theme.accentColor}
              strokeOpacity="0.72"
              strokeWidth="1.3"
            />
            <path
              d={`M9 ${l.stringLen + 2}H19L22 ${l.stringLen + 11}V${l.stringLen + 24}L14 ${l.stringLen + 31}L6 ${l.stringLen + 24}V${l.stringLen + 11}L9 ${l.stringLen + 2}Z`}
              fill={theme.primaryColor}
              fillOpacity="0.72"
              stroke={theme.accentColor}
              strokeWidth="1.5"
            />
            <circle
              cx="14"
              cy={l.stringLen + 17}
              r="4.2"
              fill="#FFF3C4"
              fillOpacity="0.96"
            />
          </svg>
        </div>
      ))}

      {/* Floating Perimeter Emojis */}
      {themedEmojiItems.map((em) => (
        <div
          key={`emoji-${em.id}`}
          className="absolute festive-emoji-float drop-shadow-[0_4px_10px_rgba(0,0,0,0.25)]"
          style={{
            left: `${em.leftPct}%`,
            top: `${em.topPct}%`,
            fontSize: `${em.sizePx}px`,
            lineHeight: 1,
            ['--festive-dur' as string]: `${em.durSec}s`,
            ['--festive-drift' as string]: `${em.driftPx}px`,
            ['--festive-opacity' as string]: opacityTarget,
            animationDelay: `${em.delaySec}s`,
          }}
        >
          {em.emoji}
        </div>
      ))}

      {/* Snowflakes */}
      {snowflakes.map((p) => (
        <div
          key={`snow-${p.id}`}
          className="absolute top-0 festive-fall"
          style={{
            left: `${p.leftPct}%`,
            width: `${p.sizePx}px`,
            height: `${p.sizePx}px`,
            ['--festive-dur' as string]: `${(baseDuration * p.durFactor).toFixed(1)}s`,
            ['--festive-drift' as string]: `${p.driftPx}px`,
            ['--festive-rot' as string]: `${p.rotDeg}deg`,
            ['--festive-opacity' as string]: opacityTarget,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
            <path
              d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17"
              stroke="#FFFFFF"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <circle cx="12" cy="12" r="2.2" fill={theme.accentColor} />
          </svg>
        </div>
      ))}

      {/* Twinkling Stars */}
      {stars.map((p) => (
        <div
          key={`star-${p.id}`}
          className="absolute festive-twinkle"
          style={{
            left: `${p.leftPct}%`,
            top: `${p.topPct * 0.62}%`,
            width: `${Math.max(11, p.sizePx)}px`,
            height: `${Math.max(11, p.sizePx)}px`,
            ['--festive-dur' as string]: `${(3.6 * p.durFactor).toFixed(1)}s`,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
            <path
              d="M12 2L14.2 9.2L21.5 11.5L14.2 13.8L12 21L9.8 13.8L2.5 11.5L9.8 9.2L12 2Z"
              fill={theme.accentColor}
              fillOpacity={opacityTarget}
            />
          </svg>
        </div>
      ))}

      {/* Floating Hearts */}
      {hearts.map((p) => (
        <div
          key={`heart-${p.id}`}
          className="absolute bottom-0 festive-rise"
          style={{
            left: `${p.leftPct}%`,
            width: `${p.sizePx + 2}px`,
            height: `${p.sizePx + 2}px`,
            ['--festive-dur' as string]: `${(baseDuration * p.durFactor).toFixed(1)}s`,
            ['--festive-drift' as string]: `${p.driftPx}px`,
            ['--festive-opacity' as string]: opacityTarget,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
            <path
              d="M12 20.5C6.5 16.5 3.5 12.8 3.5 9.1C3.5 6.4 5.6 4.5 8.1 4.5C9.8 4.5 11.2 5.4 12 6.8C12.8 5.4 14.2 4.5 15.9 4.5C18.4 4.5 20.5 6.4 20.5 9.1C20.5 12.8 17.5 16.5 12 20.5Z"
              fill={p.id % 2 === 0 ? theme.primaryColor : theme.accentColor}
              fillOpacity="0.72"
            />
          </svg>
        </div>
      ))}

      {/* Botanical Flowers / Petals */}
      {flowers.map((p) => (
        <div
          key={`flower-${p.id}`}
          className="absolute top-0 festive-fall"
          style={{
            left: `${p.leftPct}%`,
            width: `${p.sizePx + 2}px`,
            height: `${p.sizePx + 2}px`,
            ['--festive-dur' as string]: `${(baseDuration * p.durFactor * 1.1).toFixed(1)}s`,
            ['--festive-drift' as string]: `${p.driftPx * 1.3}px`,
            ['--festive-rot' as string]: `${p.rotDeg}deg`,
            ['--festive-opacity' as string]: opacityTarget,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
            <path
              d="M12 3C14.5 6.5 16.5 9 12 13C7.5 9 9.5 6.5 12 3Z"
              fill={p.id % 2 === 0 ? theme.accentColor : theme.secondaryColor}
              fillOpacity="0.74"
            />
            <circle cx="12" cy="14" r="2.3" fill={theme.primaryColor} fillOpacity="0.68" />
          </svg>
        </div>
      ))}

      {/* Confetti */}
      {confetti.map((p) => (
        <div
          key={`confetti-${p.id}`}
          className="absolute top-0 festive-fall"
          style={{
            left: `${p.leftPct}%`,
            width: `${Math.max(6, Math.round(p.sizePx * 0.65))}px`,
            height: `${Math.max(10, Math.round(p.sizePx * 0.9))}px`,
            ['--festive-dur' as string]: `${(baseDuration * p.durFactor * 0.9).toFixed(1)}s`,
            ['--festive-drift' as string]: `${p.driftPx}px`,
            ['--festive-rot' as string]: `${p.rotDeg * 1.6}deg`,
            ['--festive-opacity' as string]: opacityTarget,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <div
            className="w-full h-full rounded-[2px]"
            style={{
              backgroundColor:
                p.id % 3 === 0
                  ? theme.accentColor
                  : p.id % 3 === 1
                    ? theme.primaryColor
                    : theme.secondaryColor,
              opacity: 0.78,
            }}
          />
        </div>
      ))}

      {/* Luminous Floating Dust Motes */}
      {motes.map((p) => (
        <div
          key={`mote-${p.id}`}
          className="absolute bottom-0 festive-rise"
          style={{
            left: `${p.leftPct}%`,
            width: `${Math.max(6, Math.round(p.sizePx * 0.5))}px`,
            height: `${Math.max(6, Math.round(p.sizePx * 0.5))}px`,
            ['--festive-dur' as string]: `${(baseDuration * p.durFactor * 1.2).toFixed(1)}s`,
            ['--festive-drift' as string]: `${p.driftPx}px`,
            ['--festive-opacity' as string]: opacityTarget * 0.82,
            animationDelay: `${p.delaySec}s`,
          }}
        >
          <div
            className="w-full h-full rounded-full blur-[0.5px]"
            style={{
              backgroundColor: theme.accentColor,
              boxShadow: `0 0 10px ${theme.accentColor}`,
            }}
          />
        </div>
      ))}

      {/* Optional Admin Custom Festive GIF / Animated Illustration */}
      {theme.decorationGifUrl && (
        <div
          className={`absolute ${
            contained
              ? 'left-3 bottom-3 w-14 h-14'
              : effectiveDevice === 'mobile'
                ? 'left-3 bottom-[124px] w-14 h-14'
                : 'left-6 bottom-6 w-20 h-20 xl:w-24 xl:h-24'
          } rounded-2xl overflow-hidden festive-gentle-glide shadow-[0_8px_22px_rgba(0,0,0,0.28)] border`}
          style={{
            borderColor: `${theme.accentColor}66`,
            ['--festive-dur' as string]: `${Math.max(4, Math.round(baseDuration * 0.45))}s`,
          }}
        >
          <img
            src={theme.decorationGifUrl}
            alt="Décoration festive"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Animated SVG Character Emblem */}
      {anims.animatedCharacters &&
        theme.characterTheme !== 'none' &&
        (contained || effectiveDevice !== 'mobile' || effectiveIntensity !== 'subtle') && (
          <div
            className={`absolute ${
              contained
                ? 'right-3 bottom-3 w-16 h-16'
                : effectiveDevice === 'mobile'
                  ? 'right-3 bottom-[122px] w-14 h-14'
                  : 'right-6 bottom-20 lg:bottom-8 w-24 h-24 xl:w-28 xl:h-28'
            } festive-gentle-glide opacity-95 drop-shadow-[0_10px_22px_rgba(0,0,0,0.3)]`}
            style={{
              ['--festive-dur' as string]: `${Math.max(4, Math.round(baseDuration * 0.45))}s`,
            }}
          >
            <FestiveCharacterSvg
              theme={theme.characterTheme}
              primaryColor={theme.primaryColor}
              accentColor={theme.accentColor}
            />
          </div>
        )}
    </div>
  );
}
