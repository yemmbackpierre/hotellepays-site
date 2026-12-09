import { NextRequest, NextResponse } from 'next/server';
import { applyIframeCspHeaders } from '@/app/lib/dolibarrSso.server';

export function proxy(req: NextRequest) {
  const response = NextResponse.next();
  applyIframeCspHeaders(response.headers, req);
  return response;
}

export const config = {
  matcher: ['/lepays-dsb', '/lepays-dsb/:path*'],
};
