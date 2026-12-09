import type { Metadata, Viewport } from 'next';
import { Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import React from 'react';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-login-sans',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-login-serif',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dsb-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Administration — Hôtel Le Pays',
  robots: 'noindex, nofollow',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Le Pays Admin',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#F7F6F3',
};

export default function LepaysDsbLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div
      className={`lepays-dsb-root ${plusJakartaSans.variable} ${fraunces.variable} ${jetbrainsMono.variable}`}
      style={{ fontFamily: 'var(--font-login-sans), system-ui, -apple-system, sans-serif' }}
    >
      {children}
    </div>
  );
}
