import { getSiteContent } from '@/app/lib/siteContent';
import { resolveOfferFromPricings, type PricingOffer } from '@/app/lib/pricingOffer';
import type { RoomParams } from '@/app/types/hotelData';

export const STANDARD_PRICES = {
  suite: 60000,
  clim: 25000,
  vent: 20000,
} as const;

export interface VerifyBookingPricingInput {
  arrival?: string | null;
  departure?: string | null;
  numRooms?: number;
  rooms?: Record<string, RoomParams>;
  offerSlug?: string | null;
  offerPrice?: number;
  total?: number;
}

export interface VerifiedBookingPricingResult {
  nights: number;
  roomTotalPerNight: number;
  verifiedTotal: number;
  offer: PricingOffer | null;
  roomBreakdown: Array<{
    key: string;
    type: string;
    clim: string;
    pricePerNight: number;
    subtotal: number;
  }>;
}

const VALID_ROOM_TYPES = new Set(['simple', 'double', 'familiale', 'suite']);

export function computeNightsServer(arrival?: string | null, departure?: string | null): number {
  if (!arrival || !departure) return 1;
  const a = new Date(arrival);
  const d = new Date(departure);
  if (Number.isNaN(a.getTime()) || Number.isNaN(d.getTime())) return 1;
  const diff = d.getTime() - a.getTime();
  const nights = Math.ceil(diff / (1000 * 3600 * 24));
  return nights > 0 ? nights : 1;
}

export async function verifyAndComputeBookingPricing(
  input: VerifyBookingPricingInput
): Promise<VerifiedBookingPricingResult> {
  if (!input || typeof input !== 'object') {
    throw new Error('Données de réservation manquantes.');
  }

  if (!input.arrival || !input.departure) {
    throw new Error("Les dates d'arrivée et de départ sont obligatoires.");
  }
  const arrivalDate = new Date(input.arrival);
  const departureDate = new Date(input.departure);
  if (
    Number.isNaN(arrivalDate.getTime()) ||
    Number.isNaN(departureDate.getTime()) ||
    arrivalDate >= departureDate
  ) {
    throw new Error("Les dates d'arrivée et de départ sont invalides.");
  }

  const numRooms = Number(input.numRooms || 1);
  if (!Number.isInteger(numRooms) || numRooms < 1 || numRooms > 20) {
    throw new Error('Le nombre de chambres doit être compris entre 1 et 20.');
  }

  const siteContent = await getSiteContent();

  let verifiedOffer: PricingOffer | null = null;
  if (input.offerSlug) {
    verifiedOffer = resolveOfferFromPricings(siteContent.pricings, input.offerSlug);
    if (!verifiedOffer) {
      throw new Error("L'offre tarifaire sélectionnée est introuvable ou n'est plus disponible.");
    }
    if (
      input.offerPrice !== undefined &&
      Number.isFinite(Number(input.offerPrice)) &&
      Number(input.offerPrice) !== verifiedOffer.price
    ) {
      throw new Error("Le tarif de l'offre ne correspond pas au prix vérifié sur le serveur.");
    }
  }

  const nights = computeNightsServer(input.arrival, input.departure);
  const rooms = input.rooms && typeof input.rooms === 'object' ? input.rooms : {};

  let roomTotalPerNight = 0;
  const roomBreakdown: VerifiedBookingPricingResult['roomBreakdown'] = [];

  for (let i = 1; i <= numRooms; i++) {
    const key = `room${i}`;
    const room = rooms[key];
    if (!room || typeof room !== 'object' || !room.type || !VALID_ROOM_TYPES.has(room.type)) {
      throw new Error(`Veuillez sélectionner un type valide pour la chambre ${i}.`);
    }

    const clim = room.type === 'suite' ? 'oui' : room.clim;
    if (room.type !== 'suite' && clim !== 'oui' && clim !== 'non') {
      throw new Error(`Veuillez choisir le confort (climatisée ou ventilée) pour la chambre ${i}.`);
    }

    const adults = Number(room.adults ?? 1);
    const children = Number(room.children ?? 0);
    if (!Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0) {
      throw new Error(`Nombre d'occupants invalide pour la chambre ${i}.`);
    }

    const totalGuests = adults + children;
    if (room.type === 'simple' && totalGuests > 2) {
      throw new Error(`Chambre ${i} (Simple) : maximum 2 personnes autorisées.`);
    }
    if (room.type === 'double' && totalGuests > 4) {
      throw new Error(`Chambre ${i} (Double) : maximum 4 personnes autorisées.`);
    }
    if (room.type === 'familiale' && totalGuests > 6) {
      throw new Error(`Chambre ${i} (Familiale) : maximum 6 personnes autorisées.`);
    }
    if (room.type === 'suite' && (adults > 2 || children > 2)) {
      throw new Error(`Chambre ${i} (Suite) : maximum 2 adultes et 2 enfants autorisés.`);
    }

    let pricePerNight: number;
    if (key === 'room1' && verifiedOffer) {
      if (room.type !== verifiedOffer.roomType) {
        throw new Error("Le type de chambre ne correspond pas à l'offre sélectionnée.");
      }
      if (verifiedOffer.roomType !== 'suite' && clim !== verifiedOffer.clim) {
        throw new Error("L'option de confort ne correspond pas à l'offre sélectionnée.");
      }
      pricePerNight = verifiedOffer.price;
    } else if (room.type === 'suite') {
      pricePerNight = STANDARD_PRICES.suite;
    } else {
      pricePerNight = clim === 'oui' ? STANDARD_PRICES.clim : STANDARD_PRICES.vent;
    }

    roomTotalPerNight += pricePerNight;
    roomBreakdown.push({
      key,
      type: room.type,
      clim: clim || 'non',
      pricePerNight,
      subtotal: pricePerNight * nights,
    });
  }

  const verifiedTotal = roomTotalPerNight * nights;
  if (verifiedTotal <= 0) {
    throw new Error('Le montant calculé de la réservation est invalide.');
  }

  if (
    input.total !== undefined &&
    Number.isFinite(Number(input.total)) &&
    Number(input.total) !== verifiedTotal
  ) {
    throw new Error('Le montant total envoyé ne correspond pas au tarif vérifié côté serveur.');
  }

  return {
    nights,
    roomTotalPerNight,
    verifiedTotal,
    offer: verifiedOffer,
    roomBreakdown,
  };
}
