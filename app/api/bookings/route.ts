import { NextRequest, NextResponse } from 'next/server';
import { bookingsService } from '@/app/services/bookings.service';
import { verifyAndComputeBookingPricing } from '@/app/lib/pricingVerification.server';
import { sendReservationConfirmationEmails } from '@/app/lib/email.server';
import {
  appendAuditLog,
  getReservationByNumber,
  updateReservationRecord,
} from '@/app/lib/reservationsStore.server';
import {
  buildClientReservationWhatsAppUrl,
  sendManagerBookingWhatsApp,
} from '@/app/lib/whatsapp.server';
import { getAdminCookieConfig, getAdminSession } from '@/app/lib/adminAuth';
import { getClientSession, GUEST_EMAIL_COOKIE } from '@/app/lib/clientAuth.server';
import type { EmailReceiptSummary, WhatsAppNotificationSummary } from '@/app/types/reservation';

export async function GET() {
  try {
    const adminSession = await getAdminSession();
    if (adminSession) {
      return NextResponse.json(
        { success: false, error: 'Accès refusé : espace exclusivement réservé aux clients.' },
        { status: 403 }
      );
    }

    const clientSession = await getClientSession();
    if (!clientSession) {
      return NextResponse.json(
        { success: false, error: 'Authentification client requise.' },
        { status: 401 }
      );
    }

    const reservations = await bookingsService.listByEmail(clientSession.email);
    return NextResponse.json({
      success: true,
      email: clientSession.email,
      reservations,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    const raw = (await request.json()) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json(
        { success: false, error: 'Format de requête invalide.' },
        { status: 400 }
      );
    }
    payload = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: 'Corps JSON invalide.' },
      { status: 400 }
    );
  }

  try {
    const headerIdempotency =
      request.headers.get('idempotency-key') || request.headers.get('x-idempotency-key');
    const idempotencyKey =
      (typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim()) ||
      headerIdempotency?.trim() ||
      undefined;

    const verified = await verifyAndComputeBookingPricing(payload);
    const result = await bookingsService.createBooking({
      ...payload,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      total_amount: verified.verifiedTotal,
      total: verified.verifiedTotal,
      subtotalBeforeDiscount: verified.subtotalBeforeDiscount,
      appliedPromotion: verified.appliedPromotion,
      offer: verified.offer,
      nights: verified.nights,
    });

    // If an identical request was already persisted (double-click / retry), return it cleanly without re-sending emails
    if (result.duplicate && result.reservation) {
      const existingWhatsappUrl =
        result.reservation.whatsappUrl || buildClientReservationWhatsAppUrl(result.reservation);

      return NextResponse.json({
        success: true,
        data: {
          ...result,
          persisted: true,
          duplicate: true,
          reservation: result.reservation,
          verified,
          emailReceipt: result.reservation.emailReceipt,
          whatsappUrl: existingWhatsappUrl,
          whatsappNotification: result.reservation.whatsappNotification
            ? {
                configured: result.reservation.whatsappNotification.configured,
                sent: result.reservation.whatsappNotification.sent,
                provider: result.reservation.whatsappNotification.provider,
                ...(result.reservation.whatsappNotification.sentAt
                  ? { sentAt: result.reservation.whatsappNotification.sentAt }
                  : {}),
              }
            : { configured: false, sent: false, provider: 'meta-cloud-api' as const },
        },
      });
    }

    const whatsappUrl = buildClientReservationWhatsAppUrl(result.reservation);

    // Send confirmation emails (client receipt + admin notification)
    let emailReceipt: EmailReceiptSummary;
    try {
      emailReceipt = await sendReservationConfirmationEmails(result.reservation);
    } catch (emailErr) {
      const msg = emailErr instanceof Error ? emailErr.message : String(emailErr);
      console.error('[API /bookings POST] Email dispatch failed:', msg);
      emailReceipt = {
        userSent: false,
        adminSent: false,
        mode: 'outbox',
        userEmail: result.reservation.customer?.email || '',
        adminEmail: process.env.NOTIFICATIONEMAIL?.trim() || 'hotellepays@gmail.com',
        sentAt: new Date().toISOString(),
        errors: [msg],
      };
    }

    // Send automatic WhatsApp notification to manager (strictly non-blocking, never simulated)
    let whatsappNotification: WhatsAppNotificationSummary;
    try {
      whatsappNotification = await sendManagerBookingWhatsApp(result.reservation);
    } catch (waErr) {
      whatsappNotification = {
        configured: false,
        sent: false,
        provider: 'meta-cloud-api',
        sentAt: new Date().toISOString(),
        error: waErr instanceof Error ? waErr.message : String(waErr),
      };
    }

    await updateReservationRecord(result.reservation.reservationNumber, {
      whatsappUrl,
      emailReceipt,
      whatsappNotification,
    });

    // Strict persistence read-back verification before allowing client WhatsApp redirect
    const persistedReservation = await getReservationByNumber(result.reservation.reservationNumber);
    if (!persistedReservation) {
      return NextResponse.json(
        {
          success: false,
          persisted: false,
          error:
            "La réservation n'a pas pu être confirmée en base de données. Veuillez réessayer.",
        },
        { status: 500 }
      );
    }

    // Log creation & notifications cleanly without exposing secrets
    try {
      await appendAuditLog({
        action: 'booking.created',
        reservationNumber: persistedReservation.reservationNumber,
        actorEmail: persistedReservation.customer?.email || 'client',
        actorRole: 'client',
        details: `Nouvelle réservation enregistrée (Statut: ${persistedReservation.status}, Total: ${persistedReservation.total} XOF).`,
        metadata: {
          persisted: true,
          whatsappSent: Boolean(whatsappNotification.sent),
          whatsappConfigured: Boolean(whatsappNotification.configured),
          emailMode: emailReceipt.mode,
          emailUserSent: Boolean(emailReceipt.userSent),
          emailAdminSent: Boolean(emailReceipt.adminSent),
        },
      });
    } catch {
      // Never block booking completion due to audit write failure
    }

    const response = NextResponse.json(
      {
        success: true,
        data: {
          ...result,
          persisted: true,
          duplicate: false,
          reservation: persistedReservation,
          verified,
          emailReceipt,
          whatsappUrl,
          whatsappNotification: {
            configured: whatsappNotification.configured,
            sent: whatsappNotification.sent,
            provider: whatsappNotification.provider,
            ...(whatsappNotification.sentAt ? { sentAt: whatsappNotification.sentAt } : {}),
          },
        },
      },
      { status: 201 }
    );

    const customerEmail = persistedReservation.customer?.email?.trim();
    if (customerEmail) {
      response.cookies.set({
        name: GUEST_EMAIL_COOKIE,
        value: customerEmail,
        ...getAdminCookieConfig(request),
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const adminSession = await getAdminSession();
    if (adminSession) {
      return NextResponse.json(
        { success: false, error: 'Accès refusé : espace exclusivement réservé aux clients.' },
        { status: 403 }
      );
    }

    const clientSession = await getClientSession();
    if (!clientSession) {
      return NextResponse.json(
        { success: false, error: 'Authentification client requise.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const reservationNumber =
      typeof body?.reservationNumber === 'string' ? body.reservationNumber.trim() : '';
    const status = body?.status === 'cancelled' ? 'cancelled' : null;
    const email = clientSession.email;

    if (!reservationNumber || !status || !email) {
      return NextResponse.json(
        { success: false, error: 'Paramètres manquants pour mettre à jour la réservation.' },
        { status: 400 }
      );
    }

    const updated = await bookingsService.updateStatus(reservationNumber, email, status);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Réservation introuvable.' },
        { status: 404 }
      );
    }

    const finalized =
      (await updateReservationRecord(reservationNumber, {
        cancelledAt: new Date().toISOString(),
        cancelledBy: email,
        cancellationReason: 'Annulation demandée par le client depuis son espace personnel',
      })) || updated;

    await appendAuditLog({
      action: 'reservation.cancelled',
      reservationNumber,
      actorEmail: email,
      actorRole: 'client',
      details: 'Annulation effectuée depuis l’espace client.',
    }).catch(() => {});

    return NextResponse.json({ success: true, reservation: finalized });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
