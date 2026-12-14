'use client';

import React from 'react';
import Link from 'next/link';
import { Utensils } from 'lucide-react';
import { useFestiveExperience } from './FestiveExperienceProvider';

export default function SpecialMenuHighlight() {
  const ctx = useFestiveExperience();
  const menuPromos = (ctx?.evaluation?.activePromotions || []).filter(
    (p) => p.kind === 'special_menu' || p.kind === 'hotel_event'
  );

  if (menuPromos.length === 0) return null;

  return (
    <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
      {menuPromos.map((promo) => (
        <div
          key={promo.id}
          className="rounded-2xl border border-[#E6E2DC] bg-[#FAF8F5] p-4 sm:p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F6516]">
              <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{promo.display?.badgeLabel || 'Carte Spéciale'}</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-[#1C1714] m-0">
              {promo.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#5E544B] leading-relaxed m-0">
              {promo.description}
            </p>
          </div>
          {promo.display?.ctaLink && (
            <div>
              <Link
                href={promo.display.ctaLink}
                className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-xl bg-[#5A0A0A] hover:bg-[#6B0F0F] text-white text-xs font-semibold no-underline transition-colors"
              >
                {promo.display.ctaText || 'Réserver une table ou un séjour'}
              </Link>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
