import { NextResponse } from 'next/server';
import { applyIframeCspHeaders } from '@/app/lib/dolibarrSso.server';

export function proxy() {
  const response = NextResponse.next();
  applyIframeCspHeaders(response.headers);
  return response;
}

export const config = {
  matcher: ['/lepays-dsb', '/lepays-dsb/:path*'],
};
