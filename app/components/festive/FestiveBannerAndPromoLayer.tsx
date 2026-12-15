'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { EyeOff, Sparkles, X } from 'lucide-react';
import type {
  FestiveEventRecord,
  ScheduledPromotionRecord,
  VisitorMotionPreference,
} from '@/app/types/events';
import { getDefaultHeaderEmoji, getFestiveContrastText, getFestiveFontStack } from '@/app/lib/festiveThemeUtils';

interface FestiveBannerAndPromoLayerProps {
  activeEvent: FestiveEventRecord | null;
  activePromotions: ScheduledPromotionRecord[];
  motionPref: VisitorMotionPreference;
  onChangeMotionPref: (next: VisitorMotionPreference) => void;
  isSensitiveRoute?: boolean;
  contained?: boolean;
}

function getSafeHref(raw?: string): string {
  if (!raw) return '/booking/';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '/booking/';
}

export default function FestiveBannerAndPromoLayer({
  activeEvent,
  activePromotions,
  motionPref,
  onChangeMotionPref,
  isSensitiveRoute = false,
  contained = false,
}: FestiveBannerAndPromoLayerProps) {
  const [bannerDismissedId, setBannerDismissedId] = useState<string | null>(null);
  const [activePopup, setActivePopup] = useState<ScheduledPromotionRecord | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  const bannerPromo = activePromotions.find(
    (p) => p.display?.showBanner && p.id !== bannerDismissedId
  );

  const shouldShowEventBanner =
    Boolean(activeEvent) &&
    Boolean(activeEvent?.theme?.animations?.animatedBanners) &&
    Boolean(activeEvent?.theme?.bannerTitle) &&
    activeEvent?.id !== bannerDismissedId;

  const bannerItem = shouldShowEventBanner
    ? {
        id: activeEvent!.id,
        emoji:
          activeEvent!.theme.headerEmoji?.trim() ||
          getDefaultHeaderEmoji(activeEvent!.theme.decorationPreset),
        fontStack: getFestiveFontStack(activeEvent!.theme.fontFamily),
        title: activeEvent!.theme.bannerTitle,
        subtitle: activeEvent!.theme.bannerSubtitle,
        ctaText: activeEvent!.theme.bannerCtaText || 'Découvrir',
        ctaLink: getSafeHref(activeEvent!.theme.bannerCtaLink),
        bgColor: activeEvent!.theme.bannerBgColor || '#1F1915',
        textColor: activeEvent!.theme.bannerTextColor || '#FAF8F5',
        accentColor: activeEvent!.theme.accentColor || '#E5B869',
        animated: true,
      }
    : bannerPromo
      ? {
          id: bannerPromo.id,
          emoji: '✨',
          fontStack: 'inherit',
          title: bannerPromo.title,
          subtitle: bannerPromo.display.badgeLabel || bannerPromo.description,
          ctaText: bannerPromo.display.ctaText || 'En profiter',
          ctaLink: getSafeHref(bannerPromo.display.ctaLink),
          bgColor: bannerPromo.display.accentColor || '#5A0A0A',
          textColor: bannerPromo.display.textColor || '#FAF8F5',
          accentColor: '#E5B869',
          animated: false,
        }
      : null;

  // Dwell-gated popup (>= 10s) — never fired immediately on entry, never on sensitive routes
  useEffect(() => {
    if (contained || isSensitiveRoute) return;
    const popupCandidate = activePromotions.find((p) => p.display?.showPopup);
    if (!popupCandidate) return;

    const seenKey = `lepays_popup_seen_${popupCandidate.id}`;
    try {
      if (window.sessionStorage.getItem(seenKey) === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }

    const dwellMs = Math.max(10, Number(popupCandidate.display?.minDwellSeconds || 12)) * 1000;
    const timer = window.setTimeout(() => {
      setActivePopup(popupCandidate);
      try {
        window.sessionStorage.setItem(seenKey, '1');
      } catch {
        // ignore
      }
    }, dwellMs);

    return () => window.clearTimeout(timer);
  }, [activePromotions, contained, isSensitiveRoute]);

  const dismissPopup = () => {
    setActivePopup(null);
  };

  return (
    <>
      {/* Slim Dismissible Top Celebratory / Promotional Strip */}
      {bannerItem && (
        <div
          role="region"
          aria-label="Annonce événementielle Hôtel Le Pays"
          className={`relative overflow-hidden border-b border-black/15 ${
            contained ? 'z-20' : 'z-[130]'
          }`}
          style={{
            backgroundColor: bannerItem.bgColor,
            color: bannerItem.textColor,
          }}
        >
          {bannerItem.animated && motionPref !== 'off' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-1/3 opacity-25 festive-banner-shimmer"
              style={{
                background: `linear-gradient(90deg, transparent, ${bannerItem.accentColor}, transparent)`,
              }}
            />
          )}

          <div className="relative max-w-[1320px] mx-auto px-3 sm:px-6 min-h-[40px] max-h-[46px] flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {bannerItem.emoji && (
                <span aria-hidden="true" className="text-sm shrink-0">
                  {bannerItem.emoji}
                </span>
              )}
              <span
                className="font-semibold truncate"
                style={{ color: bannerItem.accentColor, fontFamily: bannerItem.fontStack }}
              >
                {bannerItem.title}
              </span>
              {bannerItem.subtitle && (
                <>
                  <span className="hidden md:inline opacity-45" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden md:inline opacity-90 truncate max-w-[460px]">
                    {bannerItem.subtitle}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {bannerItem.ctaText && (
                <Link
                  href={bannerItem.ctaLink}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold no-underline whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: bannerItem.accentColor,
                    color: getFestiveContrastText(bannerItem.accentColor),
                  }}
                >
                  {bannerItem.ctaText}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setBannerDismissedId(bannerItem.id)}
                aria-label="Masquer cette bannière"
                className="w-7 h-7 rounded-md inline-flex items-center justify-center bg-transparent border-0 text-current opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visitor Accessibility Motion Control (only shown when an active event runs & not on sensitive route) */}
      {activeEvent && !isSensitiveRoute && !contained && (
        <div className="fixed left-4 bottom-[74px] lg:left-auto lg:right-5 lg:bottom-5 z-[9980]">
          {controlsOpen ? (
            <div className="rounded-xl bg-white/95 backdrop-blur-md border border-[#E6E2DC] shadow-lg p-2.5 flex items-center gap-1.5 text-[11px]">
              <span className="text-[#5E544B] font-medium px-1.5 whitespace-nowrap">
                Animations :
              </span>
              {(
                [
                  { id: 'normal', label: 'Normales' },
                  { id: 'subtle', label: 'Discrètes' },
                  { id: 'off', label: 'Désactiver' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeMotionPref(opt.id);
                    setControlsOpen(false);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    motionPref === opt.id
                      ? 'bg-[#5A0A0A] text-white border-[#5A0A0A]'
                      : 'bg-[#FAF8F5] text-[#3A332C] border-[#E6E2DC] hover:bg-[#EFECE6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                aria-label="Fermer les préférences d'animation"
                className="w-6 h-6 inline-flex items-center justify-center text-[#6B6056] hover:text-[#1C1714] bg-transparent border-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setControlsOpen(true)}
              title="Régler ou désactiver les animations festives"
              aria-label="Préférences d'animations festives"
              className="h-9 px-3 rounded-xl bg-white/92 backdrop-blur-md border border-[#E6E2DC] shadow-sm text-[#3A332C] hover:text-[#5A0A0A] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {motionPref === 'off' ? (
                <EyeOff className="w-3.5 h-3.5 text-[#6B6056]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#9A6B1E]" />
              )}
              <span className="hidden sm:inline">
                {motionPref === 'off'
                  ? 'Effets masqués'
                  : motionPref === 'subtle'
                    ? 'Effets discrets'
                    : 'Ambiance festive'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Dwell-Gated Promotional Modal (max 1 per session, >= 10s dwell) */}
      {activePopup && !isSensitiveRoute && !contained && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePopup.title}
          className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="fixed inset-0" onClick={dismissPopup} aria-hidden="true" />
          <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#FAF8F5] border border-[#E6E2DC] shadow-2xl overflow-hidden text-[#1C1714]">
            {activePopup.display.imageUrl && (
              <div className="h-40 w-full bg-[#1F1915] overflow-hidden">
                <img
                  src={activePopup.display.imageUrl}
                  alt={activePopup.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-5 sm:p-6 space-y-3">
              {activePopup.display.badgeLabel && (
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F6516]">
                  {activePopup.display.badgeLabel}
                </div>
              )}
              <h3 className="text-lg font-semibold text-[#1C1714] m-0">
                {activePopup.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#5E544B] leading-relaxed m-0">
                {activePopup.description}
              </p>
              {activePopup.commercialRule?.appliesDiscount &&
                activePopup.commercialRule.promoCode && (
                  <div className="rounded-xl bg-white border border-[#E6E2DC] px-3 py-2 text-xs flex items-center justify-between">
                    <span className="text-[#6B6056]">Code privilège :</span>
                    <strong className="font-mono text-[#5A0A0A] tracking-wider">
                      {activePopup.commercialRule.promoCode}
                    </strong>
                  </div>
                )}
              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={dismissPopup}
                  className="min-h-[42px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#F2EFE8] text-[#3A332C] text-xs font-semibold cursor-pointer"
                >
                  Fermer
                </button>
                <Link
                  href={getSafeHref(activePopup.display.ctaLink)}
                  onClick={dismissPopup}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#5A0A0A] hover:bg-[#6B0F0F] text-white text-xs font-semibold no-underline inline-flex items-center justify-center"
                >
                  {activePopup.display.ctaText || 'Réserver maintenant'}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
