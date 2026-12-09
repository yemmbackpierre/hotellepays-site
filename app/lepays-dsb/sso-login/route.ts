import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  findAdminProfileByEmail,
  getAdminCookieConfig,
} from '@/app/lib/adminAuth';
import {
  applyIframeCspHeaders,
  consumeSsoTicket,
} from '@/app/lib/dolibarrSso.server';

export const dynamic = 'force-dynamic';

function buildErrorHtmlResponse(message: string, status: number, req?: NextRequest): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Connexion SSO — Hôtel Le Pays</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FAF7F2;
      color: #1F1A17;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
    }
    .card {
      max-width: 420px;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid #E7E0D5;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 20px 50px -28px rgba(42, 33, 24, 0.14);
      text-align: center;
    }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; color: #5C534A; line-height: 1.5; margin: 0 0 20px; }
    a {
      display: inline-block;
      background: #A67628;
      color: #FFFFFF;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      padding: 10px 18px;
      border-radius: 10px;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Accès SSO refusé</h1>
    <p>${message}</p>
    <a href="/lepays-dsb/login/">Aller à la page de connexion</a>
  </div>
</body>
</html>`;

  const res = new NextResponse(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    },
  });
  applyIframeCspHeaders(res.headers, req);
  return res;
}

export async function GET(req: NextRequest) {
  const ticket = req.nextUrl.searchParams.get('ticket');
  const consumed = await consumeSsoTicket(ticket);

  if (!consumed) {
    return buildErrorHtmlResponse(
      'Le ticket SSO est invalide, expiré (validité 45s) ou a déjà été utilisé.',
      401,
      req
    );
  }

  // Reload live profile by email (without ever touching or exposing password/api_key)
  const freshProfile = await findAdminProfileByEmail(consumed.user.email);

  if (!freshProfile) {
    return buildErrorHtmlResponse(
      'Votre compte administrateur n’est plus autorisé à accéder à cet espace.',
      403,
      req
    );
  }

  // Regenerate a brand-new session token (fresh jti)
  const sessionToken = createSessionToken({
    email: freshProfile.email,
    name: freshProfile.name,
    role: freshProfile.role,
    ...(freshProfile.phone ? { phone: freshProfile.phone } : {}),
  });

  const res = new NextResponse(null, {
    status: 302,
    headers: {
      Location: '/lepays-dsb/',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    },
  });

  applyIframeCspHeaders(res.headers, req);

  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: sessionToken,
    ...getAdminCookieConfig(req),
    maxAge: 60 * 60 * 24 * 7,
  });

  return res;
}
