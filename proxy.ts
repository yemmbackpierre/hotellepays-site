import { NextRequest, NextResponse } from 'next/server';
import { applyIframeCspHeaders } from '@/app/lib/dolibarrSso.server';
import { handleRoomManagerSsoRequest } from '@/app/lib/roomManagerSso.server';

export async function proxy(req: NextRequest) {
  const ssoResponse = await handleRoomManagerSsoRequest(req);
  if (ssoResponse) {
    return ssoResponse;
  }

  const response = NextResponse.next();
  applyIframeCspHeaders(response.headers, req);
  return response;
}

export const config = {
  matcher: ['/lepays-dsb', '/lepays-dsb/:path*'],
};
