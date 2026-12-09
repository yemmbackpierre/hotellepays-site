import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getAdminCookieConfig,
  isAuthorizedAdminRole,
  readAdminsFromFile,
} from '@/app/lib/adminAuth';
import { applyIframeCspHeaders } from '@/app/lib/dolibarrSso.server';
import { escapeHtml } from '@/app/lib/emailTemplates';
import { getRequestPublicOrigin } from '@/app/lib/reservationVerification.server';

export interface RoomManagerSsoAdminProfile {
  email: string;
  name: string;
  role: string;
  phone?: string;
}

export type RoomManagerSsoVerifyResult =
  | { ok: true; admin: RoomManagerSsoAdminProfile }
  | { ok: false; status: 401 | 403 | 503; error: string };

/**
 * Constant-time string comparison via SHA-256 digest normalization so buffer lengths
 * are always 32 bytes and secret lengths are never leaked by timing.
 */
function timingSafeSecretEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf-8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf-8').digest();
  const digestsMatch = crypto.timingSafeEqual(digestA, digestB);
  if (!digestsMatch) {
    return false;
  }
  const rawA = Buffer.from(a, 'utf-8');
  const rawB = Buffer.from(b, 'utf-8');
  return rawA.length === rawB.length && crypto.timingSafeEqual(rawA, rawB);
}

/**
 * Server-only verification for RoomManager URL-based SSO (?r_sso_s=...&user_key=...).
 * Never creates accounts, never bypasses authorization checks, and never logs secrets.
 */
export async function verifyRoomManagerSsoLogin(params: {
  rSsoS: string | null;
  userKey: string | null;
}): Promise<RoomManagerSsoVerifyResult> {
  const expectedSecret = process.env.ROOMMANAGER_SSO_SECRET;
  if (typeof expectedSecret !== 'string' || expectedSecret.length === 0) {
    return {
      ok: false,
      status: 503,
      error: "La connexion SSO automatique n'est pas configurée côté serveur.",
    };
  }

  const candidateSecret = typeof params.rSsoS === 'string' ? params.rSsoS : '';
  const candidateUserKey = typeof params.userKey === 'string' ? params.userKey : '';

  if (candidateSecret.length === 0 || !timingSafeSecretEqual(candidateSecret, expectedSecret)) {
    return {
      ok: false,
      status: 401,
      error: 'Accès SSO refusé : paramètre r_sso_s absent ou invalide.',
    };
  }

  if (candidateUserKey.length === 0) {
    return {
      ok: false,
      status: 401,
      error: 'Accès SSO refusé : paramètre user_key absent ou invalide.',
    };
  }

  const admins = await readAdminsFromFile();
  let matchedAdmin: (typeof admins)[number] | null = null;

  // Evaluate every record in constant-time without short-circuiting
  for (const candidate of admins) {
    const storedApiKey = typeof candidate.api_key === 'string' ? candidate.api_key : '';
    const isMatch =
      storedApiKey.length > 0 && timingSafeSecretEqual(storedApiKey, candidateUserKey);
    if (isMatch && !matchedAdmin) {
      matchedAdmin = candidate;
    }
  }

  if (!matchedAdmin) {
    return {
      ok: false,
      status: 401,
      error: 'Accès SSO refusé : clé utilisateur invalide ou compte inexistant.',
    };
  }

  const role = (matchedAdmin.role || 'admin').trim();
  const recordFlags = matchedAdmin as { disabled?: boolean; active?: boolean };
  const isAccountEnabled =
    recordFlags.disabled !== true && recordFlags.active !== false;

  if (!matchedAdmin.email?.trim() || !isAuthorizedAdminRole(role) || !isAccountEnabled) {
    return {
      ok: false,
      status: 403,
      error: "Accès SSO refusé : ce compte n'est pas autorisé à se connecter.",
    };
  }

  return {
    ok: true,
    admin: {
      email: matchedAdmin.email,
      name: matchedAdmin.name || matchedAdmin.email.split('@')[0],
      role,
      ...(matchedAdmin.phone ? { phone: matchedAdmin.phone } : {}),
    },
  };
}

function buildRoomManagerErrorResponse(
  message: string,
  status: 401 | 403 | 503,
  req: NextRequest
): NextResponse {
  const safeMessage = escapeHtml(message);
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>Connexion SSO refusée — Hôtel Le Pays</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #F7F6F3;
      color: #1C1714;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
    }
    .card {
      max-width: 430px;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid #E6E2DA;
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 20px 50px -28px rgba(28, 23, 20, 0.14);
      text-align: center;
    }
    h1 { font-size: 20px; margin: 0 0 10px; color: #1C1714; }
    p { font-size: 14px; color: #5E544B; line-height: 1.55; margin: 0 0 22px; }
    a {
      display: inline-block;
      background: #9A6B1E;
      color: #FFFFFF;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
      padding: 11px 20px;
      border-radius: 12px;
    }
  </style>
  <script>
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(null, '', window.location.pathname);
    }
  </script>
</head>
<body>
  <div class="card">
    <h1>Connexion automatique refusée</h1>
    <p>${safeMessage}</p>
    <a href="/lepays-dsb/login/">Aller à la page de connexion</a>
  </div>
</body>
</html>`;

  const res = new NextResponse(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'Referrer-Policy': 'no-referrer',
    },
  });
  applyIframeCspHeaders(res.headers, req);
  return res;
}

export async function handleRoomManagerSsoRequest(
  req: NextRequest
): Promise<NextResponse | null> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return null;
  }

  const pathname = req.nextUrl.pathname;
  if (pathname !== '/lepays-dsb' && pathname !== '/lepays-dsb/') {
    return null;
  }

  const params = req.nextUrl.searchParams;
  if (!params.has('r_sso_s') && !params.has('user_key')) {
    return null;
  }

  if (params.getAll('r_sso_s').length > 1 || params.getAll('user_key').length > 1) {
    return buildRoomManagerErrorResponse(
      'Accès SSO refusé : paramètres en double détectés.',
      401,
      req
    );
  }

  const rSsoS = params.get('r_sso_s');
  const userKey = params.get('user_key');
  const result = await verifyRoomManagerSsoLogin({ rSsoS, userKey });

  if (!result.ok) {
    return buildRoomManagerErrorResponse(result.error, result.status, req);
  }

  const sessionToken = createSessionToken({
    email: result.admin.email,
    name: result.admin.name,
    role: result.admin.role,
    ...(result.admin.phone ? { phone: result.admin.phone } : {}),
  });

  const fallbackUrl = req.nextUrl.clone();
  fallbackUrl.pathname = '/lepays-dsb/';
  fallbackUrl.search = '';
  fallbackUrl.hash = '';

  let redirectTarget: URL = fallbackUrl;
  const publicOrigin = getRequestPublicOrigin(req);
  if (publicOrigin) {
    try {
      redirectTarget = new URL('/lepays-dsb/', publicOrigin);
    } catch {
      redirectTarget = fallbackUrl;
    }
  }

  const res = NextResponse.redirect(redirectTarget, {
    status: 302,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'Referrer-Policy': 'no-referrer',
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
