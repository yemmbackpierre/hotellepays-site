import { NextRequest, NextResponse } from 'next/server';
import {
  findAdminProfileByEmail,
  findSsoAuthorizedAdmin,
} from '@/app/lib/adminAuth';
import {
  getSsoSecret,
  isValidHexTicket,
  registerSsoTicket,
  SSO_TIMESTAMP_TOLERANCE_SEC,
  verifyDolibarrApiDigest,
  verifySsoBodySignature,
} from '@/app/lib/dolibarrSso.server';

export const dynamic = 'force-dynamic';

interface SsoRegisterPayload {
  ticket: unknown;
  user_id?: unknown;
  login: unknown;
  email?: unknown;
  fullname?: unknown;
  api_key?: unknown;
  api_digest?: unknown;
  timestamp: unknown;
  nonce?: unknown;
}

export async function POST(req: NextRequest) {
  const secret = getSsoSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'SSO Dolibarr non configuré (LEPAYS_SSO_SECRET manquant).' },
      { status: 503 }
    );
  }

  let rawBody = '';
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ ok: false, error: 'Corps de requête illisible.' }, { status: 400 });
  }

  if (!rawBody) {
    return NextResponse.json({ ok: false, error: 'Corps JSON requis.' }, { status: 400 });
  }

  const signature = req.headers.get('x-sso-signature');
  if (!verifySsoBodySignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, error: 'Signature HMAC invalide.' }, { status: 401 });
  }

  let payload: SsoRegisterPayload;
  try {
    payload = JSON.parse(rawBody) as SsoRegisterPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'JSON invalide.' }, { status: 400 });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ ok: false, error: 'Payload JSON invalide.' }, { status: 400 });
  }

  if (!isValidHexTicket(payload.ticket)) {
    return NextResponse.json(
      { ok: false, error: 'Paramètre ticket invalide (64 caractères hexadécimaux attendus).' },
      { status: 400 }
    );
  }

  const timestampSec =
    typeof payload.timestamp === 'number'
      ? payload.timestamp
      : typeof payload.timestamp === 'string' && payload.timestamp.trim() !== ''
      ? Number(payload.timestamp)
      : NaN;

  if (!Number.isFinite(timestampSec)) {
    return NextResponse.json(
      { ok: false, error: 'Paramètre timestamp manquant ou invalide.' },
      { status: 400 }
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > SSO_TIMESTAMP_TOLERANCE_SEC) {
    return NextResponse.json(
      { ok: false, error: 'Horodatage SSO expiré ou hors tolérance (±30s).' },
      { status: 401 }
    );
  }

  const login = typeof payload.login === 'string' ? payload.login.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim() : '';

  const hasApiKeyFields =
    payload.user_id !== undefined ||
    payload.api_key !== undefined ||
    payload.api_digest !== undefined ||
    payload.nonce !== undefined;

  if (hasApiKeyFields) {
    // Mode complet avec api_key + api_digest + nonce (rm_request_sso_ticket_with_apikey)
    const userId =
      typeof payload.user_id === 'string'
        ? payload.user_id.trim()
        : typeof payload.user_id === 'number' && Number.isFinite(payload.user_id)
        ? String(payload.user_id)
        : '';
    const apiKey = typeof payload.api_key === 'string' ? payload.api_key.trim() : '';
    const apiDigest = typeof payload.api_digest === 'string' ? payload.api_digest.trim() : '';
    const nonce = typeof payload.nonce === 'string' ? payload.nonce.trim() : '';

    if (
      !userId ||
      !login ||
      (email && !email.includes('@')) ||
      !apiKey ||
      !/^[a-f0-9]{64}$/i.test(apiDigest) ||
      !nonce ||
      nonce.length < 8 ||
      nonce.length > 128 ||
      /\s/.test(nonce)
    ) {
      return NextResponse.json(
        { ok: false, error: 'Champs obligatoires manquants ou invalides.' },
        { status: 400 }
      );
    }

    if (!verifyDolibarrApiDigest(userId, apiKey, apiDigest, secret)) {
      return NextResponse.json(
        { ok: false, error: 'Empreinte api_digest invalide.' },
        { status: 401 }
      );
    }

    const adminUser = await findSsoAuthorizedAdmin({
      apiKey,
      ...(email ? { email } : {}),
    });

    if (!adminUser) {
      return NextResponse.json(
        { ok: false, error: 'Utilisateur introuvable ou rôle non autorisé pour /lepays-dsb.' },
        { status: 403 }
      );
    }

    const registered = await registerSsoTicket({
      ticket: payload.ticket,
      nonce,
      user: adminUser,
      dolibarrUserId: userId,
      dolibarrLogin: login,
    });

    if (!registered.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            registered.reason === 'replayed_nonce'
              ? 'Nonce déjà utilisé (rejeu détecté).'
              : 'Ticket déjà enregistré.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  }

  // Mode signé standard Dolibarr (rm_request_sso_ticket : ticket + login + email + timestamp)
  if (!login || !email || !email.includes('@')) {
    return NextResponse.json(
      { ok: false, error: 'Champs login et email obligatoires.' },
      { status: 400 }
    );
  }

  const adminUser = await findAdminProfileByEmail(email);
  if (!adminUser) {
    return NextResponse.json(
      { ok: false, error: 'Utilisateur introuvable ou rôle non autorisé pour /lepays-dsb.' },
      { status: 403 }
    );
  }

  const registered = await registerSsoTicket({
    ticket: payload.ticket,
    user: adminUser,
    dolibarrUserId: login,
    dolibarrLogin: login,
  });

  if (!registered.ok) {
    return NextResponse.json(
      {
        ok: false,
        error:
          registered.reason === 'replayed_nonce'
            ? 'Ticket déjà utilisé (rejeu détecté).'
            : 'Ticket déjà enregistré.',
      },
      { status: 409 }
    );
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
