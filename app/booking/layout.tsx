import { Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google';
import React from 'react';

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-booking-serif',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-booking-sans',
  display: 'swap',
});

export default function BookingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div
      className={`booking-app-root h-dvh w-full overflow-hidden flex flex-col pb-[calc(60px+env(safe-area-inset-bottom))] lg:pb-0 ${playfairDisplay.variable} ${plusJakartaSans.variable}`}
    >
      {children}
    </div>
  );
}
