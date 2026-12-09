import React from 'react';
import Link from 'next/link';
import TestimonialSection from '@/app/components/TestimonialSection';
import ReservationForm from '@/app/components/forms/ReservationForm';
import PrefillBadge from '@/app/components/PrefillBadge';
import type { PricingOffer } from '@/app/lib/pricingOffer';
import type { Testimonial } from '@/app/types/hotelData';

interface BookingPageViewProps {
  slug?: string;
  offer?: PricingOffer | null;
  testimonials?: Testimonial[];
}

export default function BookingPageView({
  slug = '',
  offer = null,
  testimonials,
}: BookingPageViewProps) {
  const bookingTitle = 'Réservation';
  const breadcrumbLabel = offer?.title || slug;

  return (
    <>
      <section
        className="bookingPageTitle"
        style={{ backgroundImage: `url('/assets/images/resource/page-title-bg2.png')` }}
      >
        <div className="bookingAutoContainer">
          <div className="bookingTitleOuter bookingTextCenter">
            <h1 className="bookingTitle">
              {breadcrumbLabel ? `Réserver · ${breadcrumbLabel}` : 'Réserver votre séjour'}
            </h1>
            <ul className="bookingPageBreadcrumb">
              <li>
                <Link href="/">Accueil</Link>
              </li>
              <li>
                {breadcrumbLabel ? (
                  <Link href="/booking/">{bookingTitle}</Link>
                ) : (
                  bookingTitle
                )}
              </li>
              {breadcrumbLabel && <li>{breadcrumbLabel}</li>}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-[#f6f4f0] text-[#141724] py-5 sm:py-10 lg:py-14">
        <PrefillBadge offer={offer} />
        <ReservationForm initialOffer={offer} />
      </section>

      <TestimonialSection testimonials={testimonials} />
    </>
  );
}
