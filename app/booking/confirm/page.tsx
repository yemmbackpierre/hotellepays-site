import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';
import JotformReservationBridge, {
  type BridgeRoomType,
  type JotformDraftBooking,
} from '@/app/components/booking/JotformReservationBridge';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Confirmation de réservation — Hôtel Le Pays',
  description:
    'Vérifiez, modifiez si besoin et confirmez votre demande de réservation à l’Hôtel Le Pays à Sendou.',
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

function pickParam(
  sp: { [key: string]: string | string[] | undefined },
  ...keys: string[]
): string {
  for (const key of keys) {
    const val = sp[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (Array.isArray(val) && typeof val[0] === 'string' && val[0].trim()) return val[0].trim();
  }
  return '';
}

function tryParseJsonRecord(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  for (const candidate of [raw, (() => { try { return decodeURIComponent(raw); } catch { return ''; } })()]) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return null;
}

function normalizeBridgeRoomType(raw: string): BridgeRoomType {
  const s = raw.toLowerCase();
  if (s.includes('suite')) return 'suite';
  if (s.includes('famil')) return 'familiale';
  if (s.includes('double')) return 'double';
  return 'simple';
}

function defaultIsoDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default async function BookingConfirmPage({
  searchParams,
}: {
  searchParams?: SearchParams;
}) {
  const sp = searchParams ? await searchParams : {};

  // Support optional JSON-encoded prefill / customer / rooms as well as flat GET query params
  const prefillJson = tryParseJsonRecord(pickParam(sp, 'prefill'));
  const customerJson =
    tryParseJsonRecord(pickParam(sp, 'customer')) ||
    (prefillJson?.customer && typeof prefillJson.customer === 'object'
      ? (prefillJson.customer as Record<string, unknown>)
      : null);
  const roomsJson =
    tryParseJsonRecord(pickParam(sp, 'rooms')) ||
    (prefillJson?.rooms && typeof prefillJson.rooms === 'object'
      ? (prefillJson.rooms as Record<string, unknown>)
      : null);

  const firstRoom =
    roomsJson && Object.values(roomsJson)[0] && typeof Object.values(roomsJson)[0] === 'object'
      ? (Object.values(roomsJson)[0] as Record<string, unknown>)
      : null;

  const computedGuestsFromRooms = roomsJson
    ? Object.values(roomsJson).reduce<number>((sum, item) => {
        if (!item || typeof item !== 'object') return sum;
        const r = item as Record<string, unknown>;
        return sum + Math.max(0, Number(r.adults || 0)) + Math.max(0, Number(r.children || 0));
      }, 0)
    : 0;

  const name =
    pickParam(sp, 'name', 'customerName', 'nom') ||
    (typeof customerJson?.name === 'string' ? customerJson.name.trim() : '');
  const phone =
    pickParam(sp, 'phone', 'customerPhone', 'telephone', 'tel') ||
    (typeof customerJson?.phone === 'string' ? customerJson.phone.trim() : '');
  const email =
    pickParam(sp, 'email', 'customerEmail') ||
    (typeof customerJson?.email === 'string' ? customerJson.email.trim() : '');

  const arrivalRaw =
    pickParam(sp, 'arrival', 'arrivalDate', 'checkIn', 'dateArrivee') ||
    (typeof prefillJson?.arrival === 'string' ? prefillJson.arrival.trim() : '') ||
    defaultIsoDate(1);
  const departureRaw =
    pickParam(sp, 'departure', 'departureDate', 'checkOut', 'dateDepart') ||
    (typeof prefillJson?.departure === 'string' ? prefillJson.departure.trim() : '') ||
    defaultIsoDate(2);

  const guestsParam = pickParam(sp, 'guests', 'personnes', 'numGuests');
  const guestsRaw = Number(
    guestsParam || (computedGuestsFromRooms > 0 ? computedGuestsFromRooms : 1)
  );
  const numRoomsParam = pickParam(sp, 'numRooms', 'chambres', 'roomsCount');
  const numRoomsRaw = Number(
    numRoomsParam ||
      prefillJson?.numRooms ||
      (roomsJson ? Math.max(1, Object.keys(roomsJson).length) : 1)
  );

  const roomTypeRaw =
    pickParam(sp, 'roomType', 'room_type', 'typeChambre') ||
    (typeof firstRoom?.type === 'string' ? firstRoom.type : '');
  const comfortRaw = (
    pickParam(sp, 'comfort', 'clim', 'confort') ||
    (typeof firstRoom?.clim === 'string' ? firstRoom.clim : '')
  ).toLowerCase();
  const specialRequests =
    pickParam(
      sp,
      'specialRequests',
      'special_requests',
      'demandesParticulieres',
      'demandes',
      'notes'
    ) || (typeof prefillJson?.specialRequests === 'string' ? prefillJson.specialRequests.trim() : '');

  const roomType = normalizeBridgeRoomType(roomTypeRaw);
  const initialDraft: JotformDraftBooking = {
    name,
    phone,
    email,
    arrival: arrivalRaw.slice(0, 16),
    departure: departureRaw.slice(0, 16),
    guests: Number.isFinite(guestsRaw) && guestsRaw >= 1 ? Math.min(120, Math.round(guestsRaw)) : 1,
    numRooms:
      Number.isFinite(numRoomsRaw) && numRoomsRaw >= 1 ? Math.min(20, Math.round(numRoomsRaw)) : 1,
    roomType,
    comfort:
      roomType === 'suite'
        ? 'oui'
        : comfortRaw === 'non' || comfortRaw.includes('vent')
          ? 'non'
          : 'oui',
    specialRequests,
  };

  const initialMissingFields = !name || !phone;

  return (
    <>
      <section
        className="bookingPageTitle"
        style={{ backgroundImage: `url('/assets/images/resource/page-title-bg2.png')` }}
      >
        <div className="bookingAutoContainer">
          <div className="bookingTitleOuter bookingTextCenter">
            <h1 className="bookingTitle">Confirmation de votre séjour</h1>
            <ul className="bookingPageBreadcrumb">
              <li>
                <Link href="/">Accueil</Link>
              </li>
              <li>
                <Link href="/booking/">Réservation</Link>
              </li>
              <li>Confirmation</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-[#f6f4f0] text-[#141724] py-8 sm:py-12 px-3 sm:px-6">
        <JotformReservationBridge
          initialDraft={initialDraft}
          initialMissingFields={initialMissingFields}
        />
      </section>
    </>
  );
}
