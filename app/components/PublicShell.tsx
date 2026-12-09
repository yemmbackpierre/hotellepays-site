'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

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

  if (isAdminRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <link href="/assets/css/bootstrap.min.css" rel="stylesheet" precedence="default" />
      <link href="/assets/css/flatpickr.min.css" rel="stylesheet" precedence="default" />
      <link href="/assets/css/style.css" rel="stylesheet" precedence="default" />
      <link rel="stylesheet" type="text/css" href="/assets/css/slick-theme.css" precedence="default" />
      <link rel="stylesheet" type="text/css" href="/assets/css/slick.css" precedence="default" />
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
      <div className="page-wrapper">
        {header}
        {children}
        {footer}
      </div>
      {scripts}
    </>
  );
}
