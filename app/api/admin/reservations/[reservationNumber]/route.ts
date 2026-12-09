import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/app/lib/adminAuth';
import {
  appendAuditLog,
  deleteReservationRecord,
  getReservationByNumber,
  readAuditLogs,
  updateReservationRecord,
} from '@/app/lib/reservationsStore.server';
import {
  buildReservationVerificationUrl,
  getRequestPublicOrigin,
  isSameOriginAdminRequest,
} from '@/app/lib/reservationVerification.server';
import type { PaymentStatus, StoredReservation } from '@/app/types/reservation';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ reservationNumber: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  const { reservationNumber } = await context.params;
  const reservation = await getReservationByNumber(decodeURIComponent(reservationNumber));
  if (!reservation) {
    return NextResponse.json({ error: 'Réservation introuvable.' }, { status: 404 });
  }

  const auditLogs = await readAuditLogs(reservation.reservationNumber);
  const verificationUrl = buildReservationVerificationUrl(
    reservation.reservationNumber,
    reservation.createdAt,
    getRequestPublicOrigin(req)
  );
  return NextResponse.json({ ok: true, reservation, auditLogs, verificationUrl });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ reservationNumber: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  if (!isSameOriginAdminRequest(req)) {
    return NextResponse.json({ error: 'Origine de requête non autorisée.' }, { status: 403 });
  }

  try {
    const { reservationNumber: rawRef } = await context.params;
    const ref = decodeURIComponent(rawRef);
    const existing = await getReservationByNumber(ref);
    if (!existing) {
      return NextResponse.json({ error: 'Réservation introuvable.' }, { status: 404 });
    }

    const body = (await req.json()) as {
      action?: 'validate' | 'cancel' | 'complete' | 'updatePayment' | 'edit';
      cancellationReason?: string;
      paymentStatus?: PaymentStatus;
      customer?: {
        name?: string;
        phone?: string;
        email?: string;
        whatsapp?: boolean;
      };
      arrival?: string;
      departure?: string;
      numRooms?: number;
      guestsCount?: number;
      roomType?: 'simple' | 'double' | 'familiale' | 'suite';
      roomClim?: 'oui' | 'non';
      total?: number;
      specialRequests?: string;
      note_private?: string;
    };

    const action = body?.action;
    const nowIso = new Date().toISOString();

    if (action === 'edit') {
      const nextName =
        typeof body.customer?.name === 'string'
          ? body.customer.name.trim()
          : existing.customer?.name || '';
      const nextPhone =
        typeof body.customer?.phone === 'string'
          ? body.customer.phone.trim()
          : existing.customer?.phone || '';
      const nextEmail =
        typeof body.customer?.email === 'string'
          ? body.customer.email.trim()
          : existing.customer?.email || '';

      if (nextName.length < 2) {
        return NextResponse.json(
          { error: 'Le nom du client doit contenir au moins 2 caractères.' },
          { status: 400 }
        );
      }
      if (nextPhone.length < 6) {
        return NextResponse.json(
          { error: 'Le numéro de téléphone du client est invalide.' },
          { status: 400 }
        );
      }
      if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        return NextResponse.json(
          { error: "L'adresse e-mail du client est invalide." },
          { status: 400 }
        );
      }

      const nextArrival =
        typeof body.arrival === 'string' && body.arrival.trim()
          ? body.arrival.trim()
          : existing.arrival;
      const nextDeparture =
        typeof body.departure === 'string' && body.departure.trim()
          ? body.departure.trim()
          : existing.departure;

      let nextNights = existing.nights || 1;
      if (nextArrival && nextDeparture) {
        const arrTime = new Date(nextArrival).getTime();
        const depTime = new Date(nextDeparture).getTime();
        if (Number.isNaN(arrTime) || Number.isNaN(depTime)) {
          return NextResponse.json(
            { error: "Les dates d'arrivée ou de départ sont invalides." },
            { status: 400 }
          );
        }
        if (depTime <= arrTime) {
          return NextResponse.json(
            { error: "La date de départ doit être postérieure à la date d'arrivée." },
            { status: 400 }
          );
        }
        nextNights = Math.max(1, Math.ceil((depTime - arrTime) / (1000 * 3600 * 24)));
      }

      const nextNumRooms =
        body.numRooms !== undefined
          ? Math.max(1, Math.min(20, Math.round(Number(body.numRooms) || 1)))
          : existing.numRooms || 1;

      const nextGuestsCount =
        body.guestsCount !== undefined
          ? Math.max(1, Math.min(80, Math.round(Number(body.guestsCount) || 1)))
          : existing.guestsCount;

      const allowedRoomTypes = new Set(['simple', 'double', 'familiale', 'suite']);
      const existingFirstRoom = Object.values(existing.rooms || {})[0];
      const requestedType =
        body.roomType && allowedRoomTypes.has(body.roomType)
          ? body.roomType
          : existingFirstRoom?.type || 'double';
      const requestedClim: 'oui' | 'non' =
        requestedType === 'suite'
          ? 'oui'
          : body.roomClim === 'oui' || body.roomClim === 'non'
            ? body.roomClim
            : existingFirstRoom?.clim || 'oui';

      const nextRooms: StoredReservation['rooms'] = {};
      for (let i = 1; i <= nextNumRooms; i += 1) {
        const key = `room${i}`;
        const prevRoom = existing.rooms?.[key];
        nextRooms[key] = {
          type: i === 1 || body.roomType ? requestedType : prevRoom?.type || requestedType,
          clim:
            i === 1 || body.roomType || body.roomClim
              ? requestedClim
              : prevRoom?.clim || requestedClim,
          adults: prevRoom?.adults ?? (i === 1 ? Math.max(1, nextGuestsCount || 1) : 1),
          children: prevRoom?.children ?? 0,
        };
      }

      const nextTotal =
        body.total !== undefined && Number.isFinite(Number(body.total)) && Number(body.total) >= 0
          ? Math.round(Number(body.total))
          : existing.total;

      const nextPaymentStatus: PaymentStatus =
        body.paymentStatus === 'paid' ||
        body.paymentStatus === 'partial' ||
        body.paymentStatus === 'unpaid'
          ? body.paymentStatus
          : existing.paymentStatus || 'unpaid';

      const patch: Partial<StoredReservation> = {
        customer: {
          ...existing.customer,
          name: nextName,
          phone: nextPhone,
          email: nextEmail,
          whatsapp:
            typeof body.customer?.whatsapp === 'boolean'
              ? body.customer.whatsapp
              : existing.customer?.whatsapp ?? true,
        },
        arrival: nextArrival,
        departure: nextDeparture,
        nights: nextNights,
        numRooms: nextNumRooms,
        rooms: nextRooms,
        total: nextTotal,
        paymentStatus: nextPaymentStatus,
        specialRequests:
          typeof body.specialRequests === 'string'
            ? body.specialRequests.trim()
            : existing.specialRequests,
        note_private:
          typeof body.note_private === 'string'
            ? body.note_private.trim()
            : existing.note_private,
      };
      if (typeof nextGuestsCount === 'number') {
        patch.guestsCount = nextGuestsCount;
      }

      const updated = await updateReservationRecord(existing.reservationNumber, patch);
      if (updated) {
        await appendAuditLog({
          action: 'reservation.updated',
          reservationNumber: updated.reservationNumber,
          actorEmail: session.email,
          actorRole: 'admin',
          details: `Réservation modifiée (${nextName} · ${nextNumRooms} ch. · ${nextNights} nuit(s) · ${nextTotal} XOF).`,
        });
      }
      return NextResponse.json({ ok: true, reservation: updated });
    }

    if (action === 'validate') {
      if (existing.status === 'cancelled') {
        return NextResponse.json(
          { error: 'Une réservation annulée ne peut pas être validée.' },
          { status: 400 }
        );
      }

      if (existing.status === 'confirmed') {
        return NextResponse.json({
          ok: true,
          reservation: existing,
          alreadyValidated: true,
        });
      }

      const patch: Partial<StoredReservation> = {
        status: 'confirmed',
        validatedAt: nowIso,
        validatedBy: session.email,
      };
      if (
        body.paymentStatus === 'paid' ||
        body.paymentStatus === 'partial' ||
        body.paymentStatus === 'unpaid'
      ) {
        patch.paymentStatus = body.paymentStatus;
      }

      const updated = await updateReservationRecord(existing.reservationNumber, patch);
      if (updated) {
        await appendAuditLog({
          action: 'reservation.validated',
          reservationNumber: updated.reservationNumber,
          actorEmail: session.email,
          actorRole: 'admin',
          details: `Réservation validée (${existing.status} -> confirmed).`,
        });
      }
      return NextResponse.json({ ok: true, reservation: updated });
    }

    if (action === 'complete') {
      if (existing.status === 'cancelled') {
        return NextResponse.json(
          { error: 'Une réservation annulée ne peut pas être marquée comme terminée.' },
          { status: 400 }
        );
      }
      if (existing.status === 'completed') {
        return NextResponse.json({ ok: true, reservation: existing });
      }
      const updated = await updateReservationRecord(existing.reservationNumber, {
        status: 'completed',
        completedAt: nowIso,
        completedBy: session.email,
      });
      if (updated) {
        await appendAuditLog({
          action: 'reservation.completed',
          reservationNumber: updated.reservationNumber,
          actorEmail: session.email,
          actorRole: 'admin',
          details: 'Séjour marqué comme terminé par l’administrateur.',
        });
      }
      return NextResponse.json({ ok: true, reservation: updated });
    }

    if (action === 'cancel') {
      const reason =
        typeof body?.cancellationReason === 'string' ? body.cancellationReason.trim() : '';
      if (!reason || reason.length < 3) {
        return NextResponse.json(
          { error: "Un motif d'annulation explicite (min. 3 caractères) est obligatoire." },
          { status: 400 }
        );
      }
      const updated = await updateReservationRecord(existing.reservationNumber, {
        status: 'cancelled',
        cancelledAt: nowIso,
        cancelledBy: session.email,
        cancellationReason: reason,
      });
      if (updated) {
        await appendAuditLog({
          action: 'reservation.cancelled',
          reservationNumber: updated.reservationNumber,
          actorEmail: session.email,
          actorRole: 'admin',
          details: `Réservation annulée. Motif : ${reason}`,
        });
      }
      return NextResponse.json({ ok: true, reservation: updated });
    }

    if (action === 'updatePayment') {
      const paymentStatus = body?.paymentStatus;
      if (
        paymentStatus !== 'unpaid' &&
        paymentStatus !== 'partial' &&
        paymentStatus !== 'paid'
      ) {
        return NextResponse.json(
          { error: 'Statut de paiement invalide.' },
          { status: 400 }
        );
      }
      const updated = await updateReservationRecord(existing.reservationNumber, {
        paymentStatus,
      });
      if (updated) {
        await appendAuditLog({
          action: 'reservation.payment_updated',
          reservationNumber: updated.reservationNumber,
          actorEmail: session.email,
          actorRole: 'admin',
          details: `Statut de paiement mis à jour : ${paymentStatus}.`,
        });
      }
      return NextResponse.json({ ok: true, reservation: updated });
    }

    return NextResponse.json({ error: 'Action non reconnue.' }, { status: 400 });
  } catch (err) {
    console.error('[API /admin/reservations/[ref] PATCH] error:', err);
    return NextResponse.json(
      { error: 'Impossible de mettre à jour la réservation.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ reservationNumber: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  if (!isSameOriginAdminRequest(req)) {
    return NextResponse.json({ error: 'Origine de requête non autorisée.' }, { status: 403 });
  }

  try {
    const { reservationNumber: rawRef } = await context.params;
    const ref = decodeURIComponent(rawRef);
    const removed = await deleteReservationRecord(ref);
    if (!removed) {
      return NextResponse.json({ error: 'Réservation introuvable.' }, { status: 404 });
    }

    await appendAuditLog({
      action: 'reservation.deleted',
      reservationNumber: removed.reservationNumber,
      actorEmail: session.email,
      actorRole: 'admin',
      details: `Réservation supprimée (${removed.customer?.name || ''} · ${removed.total} XOF).`,
    });

    return NextResponse.json({ ok: true, deletedReservationNumber: removed.reservationNumber });
  } catch (err) {
    console.error('[API /admin/reservations/[ref] DELETE] error:', err);
    return NextResponse.json(
      { error: 'Impossible de supprimer la réservation.' },
      { status: 500 }
    );
  }
}
