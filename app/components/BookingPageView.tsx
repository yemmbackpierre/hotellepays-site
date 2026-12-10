import React from 'react';
import ReservationForm from '@/app/components/forms/ReservationForm';
import type { PricingOffer } from '@/app/lib/pricingOffer';

interface BookingPageViewProps {
  slug?: string;
  offer?: PricingOffer | null;
}

export default function BookingPageView({
  slug = '',
  offer = null,
}: BookingPageViewProps) {
  return (
    <main className="flex-1 min-h-0 flex flex-col bg-[#FAF8F5] text-[#1C1714]">
      <ReservationForm initialOffer={offer} offerSlugLabel={slug} />
    </main>
  );
}
