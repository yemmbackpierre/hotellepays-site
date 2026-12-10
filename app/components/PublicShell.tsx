'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import MobileBottomNav from '@/app/components/MobileBottomNav';

interface PublicShellProps {
  header: React.ReactNode;
  footer: React.ReactNode;
  scripts: React.ReactNode;
  children: React.ReactNode;
}

export default function PublicShell({
  header,
  footer,
  scripts,
  children,
}: PublicShellProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/lepays-dsb');
  const isBookingRoute = pathname?.startsWith('/booking');

  if (isAdminRoute) {
    return <>{children}</>;
  }

  if (isBookingRoute) {
    return (
      <>
        {children}
        <MobileBottomNav />
      </>
    );
  }

  return (
    <>
      <link href="/assets/css/legacy-layered.css" rel="stylesheet" precedence="default" />
      <link
        rel="stylesheet"
        href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css"
        precedence="default"
      />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css"
        precedence="default"
      />
      <div className="page-wrapper pb-[calc(60px+env(safe-area-inset-bottom))] lg:pb-0">
        {header}
        {children}
        {footer}
      </div>
      <MobileBottomNav />
      {scripts}
    </>
  );
}
