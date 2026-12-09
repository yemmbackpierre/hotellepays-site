import { NextRequest, NextResponse } from 'next/server';
import {
  JotformBookingValidationError,
  createOrDeduplicateJotformReservation,
  parseAndValidateJotformBooking,
} from '@/app/lib/jotformBooking.server';

function extractHostname(urlOrHost: string | null): string {
  if (!urlOrHost) return '';
  try {
    if (urlOrHost.includes('://')) {
      return new URL(urlOrHost).host.toLowerCase();
    }
  } catch {
    return '';
  }
  return urlOrHost.split(',')[0].trim().toLowerCase();
}

function isSameOriginBrowserRequest(req: NextRequest): boolean {
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const candidateHosts = new Set(
    [
      extractHostname(req.headers.get('x-forwarded-host')),
      extractHostname(req.headers.get('host')),
      extractHostname(req.nextUrl.host),
    ].filter(Boolean)
  );
  if (candidateHosts.size === 0) return false;

  const originHeader = req.headers.get('origin');
  if (originHeader) {
    return candidateHosts.has(extractHostname(originHeader));
  }

  const refererHeader = req.headers.get('referer');
  if (refererHeader) {
    return candidateHosts.has(extractHostname(refererHeader));
  }

  return secFetchSite === 'same-origin';
}

export async function POST(req: NextRequest) {
  if (!isSameOriginBrowserRequest(req)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Requête non autorisée depuis une origine externe.',
      },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = (await req.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, error: 'Objet JSON attendu.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: 'Corps JSON malformé.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (body.confirmed !== true) {
    return NextResponse.json(
      {
        success: false,
        error: 'Veuillez cliquer sur « Confirmer ma réservation » avant de valider.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const headerIdempotencyKey =
      req.headers.get('idempotency-key') || req.headers.get('x-idempotency-key');
    const validated = parseAndValidateJotformBooking(body, headerIdempotencyKey);
    const result = await createOrDeduplicateJotformReservation(validated);

    return NextResponse.json(
      {
        success: result.success,
        reservation_id: result.reservation_id,
        status: result.status,
        whatsapp_url: result.whatsapp_url,
        message: result.message,
        email_notified: result.email_notified,
        duplicate: result.duplicate,
      },
      { status: result.duplicate ? 200 : 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof JotformBookingValidationError) {
      return NextResponse.json(
        {
          success: false,
          error: err.message,
          ...(err.fieldErrors ? { details: err.fieldErrors } : {}),
        },
        { status: err.statusCode, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    console.error('[API /integrations/jotform/client-confirm] Unexpected error:', err);
    return NextResponse.json(
      {
        success: false,
        error: "Impossible d'enregistrer votre réservation pour le moment.",
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
