import { getSiteContent } from '@/app/lib/siteContent';
import { resolveOfferFromPricings, type PricingOffer } from '@/app/lib/pricingOffer';
import { evaluateActiveSchedule, getDakarDateTimeParts } from '@/app/lib/schedulingEngine';
import type { AppliedPromotionSummary, ScheduledPromotionRecord, TargetRoomCategory } from '@/app/types/events';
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
  promoCode?: string | null;
  total?: number;
}

export interface VerifiedBookingPricingResult {
  nights: number;
  roomTotalPerNight: number;
  subtotalBeforeDiscount: number;
  discountAmount: number;
  verifiedTotal: number;
  offer: PricingOffer | null;
  appliedPromotion: AppliedPromotionSummary | null;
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

function isWeekendStayInDakar(arrivalIso: string): boolean {
  const ts = new Date(arrivalIso).getTime();
  if (Number.isNaN(ts)) return false;
  const parts = getDakarDateTimeParts(ts);
  const dakarMidday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  const day = dakarMidday.getUTCDay(); // 5 = Fri, 6 = Sat, 0 = Sun
  return day === 5 || day === 6 || day === 0;
}

function computePromotionDiscountForBooking(
  promo: ScheduledPromotionRecord,
  roomBreakdown: VerifiedBookingPricingResult['roomBreakdown'],
  nights: number,
  arrivalIso: string
): { eligible: boolean; reason?: string; discountXof: number } {
  const rule = promo.commercialRule;
  if (!rule || !rule.appliesDiscount) {
    return { eligible: false, reason: 'Cette opération ne propose pas de remise tarifaire.', discountXof: 0 };
  }

  const minNights = Number(rule.minNights || 1);
  if (nights < minNights) {
    return {
      eligible: false,
      reason: `Cette offre nécessite un séjour minimum de ${minNights} nuit(s).`,
      discountXof: 0,
    };
  }

  if (rule.weekendOnly && !isWeekendStayInDakar(arrivalIso)) {
    return {
      eligible: false,
      reason: 'Cette offre est valable uniquement pour les arrivées du week-end (ven-dim).',
      discountXof: 0,
    };
  }

  const targets = Array.isArray(rule.targetRoomTypes) ? rule.targetRoomTypes : [];
  const eligibleSubtotal = roomBreakdown.reduce((sum, rb) => {
    if (targets.length === 0 || targets.includes(rb.type as TargetRoomCategory)) {
      return sum + rb.subtotal;
    }
    return sum;
  }, 0);

  if (eligibleSubtotal <= 0) {
    return {
      eligible: false,
      reason: "Cette promotion ne s'applique pas aux catégories de chambres sélectionnées.",
      discountXof: 0,
    };
  }

  let discountXof = 0;
  if (rule.discountType === 'percent') {
    const clampedPct = Math.min(70, Math.max(0, Number(rule.discountValue) || 0));
    discountXof = Math.round((eligibleSubtotal * clampedPct) / 100);
  } else {
    const fixed = Math.max(0, Number(rule.discountValue) || 0);
    discountXof = Math.min(eligibleSubtotal, Math.round(fixed));
  }

  return { eligible: discountXof > 0, discountXof };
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

  const subtotalBeforeDiscount = roomTotalPerNight * nights;
  if (subtotalBeforeDiscount <= 0) {
    throw new Error('Le montant calculé de la réservation est invalide.');
  }

  // Server-authoritative evaluation of scheduled commercial promotions in Africa/Dakar
  const scheduleEval = evaluateActiveSchedule(siteContent.festiveConfig, Date.now());
  const requestedPromoCode =
    typeof input.promoCode === 'string' ? input.promoCode.trim().toUpperCase() : '';

  let appliedPromotion: AppliedPromotionSummary | null = null;
  let discountAmount = 0;

  if (requestedPromoCode) {
    const matchingPromo = scheduleEval.activePromotions.find(
      (p) =>
        p.commercialRule?.appliesDiscount &&
        (p.commercialRule.promoCode || '').trim().toUpperCase() === requestedPromoCode
    );
    if (!matchingPromo) {
      throw new Error(
        `Le code promo « ${requestedPromoCode} » est invalide, expiré ou inactif (heure Africa/Dakar).`
      );
    }
    const evalRes = computePromotionDiscountForBooking(
      matchingPromo,
      roomBreakdown,
      nights,
      input.arrival
    );
    if (!evalRes.eligible) {
      throw new Error(evalRes.reason || "Ce code promo n'est pas applicable à ce séjour.");
    }
    discountAmount = evalRes.discountXof;
    appliedPromotion = {
      id: matchingPromo.id,
      title: matchingPromo.title,
      kind: matchingPromo.kind,
      promoCode: requestedPromoCode,
      discountType: matchingPromo.commercialRule.discountType,
      discountValue: matchingPromo.commercialRule.discountValue,
      discountAmountXof: discountAmount,
    };
  } else if (!verifiedOffer) {
    // Evaluate best automatic published active promotion when no explicit offer/code overrides it
    let bestPromo: ScheduledPromotionRecord | null = null;
    let bestDiscount = 0;
    for (const promo of scheduleEval.activePromotions) {
      if (!promo.commercialRule?.appliesDiscount || !promo.commercialRule.automaticApply) {
        continue;
      }
      if (promo.commercialRule.promoCode && promo.commercialRule.promoCode.trim().length > 0) {
        continue;
      }
      const evalRes = computePromotionDiscountForBooking(
        promo,
        roomBreakdown,
        nights,
        input.arrival
      );
      if (evalRes.eligible && evalRes.discountXof > bestDiscount) {
        bestDiscount = evalRes.discountXof;
        bestPromo = promo;
      }
    }
    if (bestPromo && bestDiscount > 0) {
      discountAmount = bestDiscount;
      appliedPromotion = {
        id: bestPromo.id,
        title: bestPromo.title,
        kind: bestPromo.kind,
        discountType: bestPromo.commercialRule.discountType,
        discountValue: bestPromo.commercialRule.discountValue,
        discountAmountXof: discountAmount,
      };
    }
  }

  const verifiedTotal = Math.max(0, subtotalBeforeDiscount - discountAmount);
  if (verifiedTotal <= 0) {
    throw new Error('Le montant calculé de la réservation est invalide.');
  }

  if (
    input.total !== undefined &&
    Number.isFinite(Number(input.total)) &&
    Number(input.total) !== verifiedTotal
  ) {
    throw new Error(
      'Le montant total envoyé ne correspond pas au tarif vérifié côté serveur (règles commerciales Africa/Dakar).'
    );
  }

  return {
    nights,
    roomTotalPerNight,
    subtotalBeforeDiscount,
    discountAmount,
    verifiedTotal,
    offer: verifiedOffer,
    appliedPromotion,
    roomBreakdown,
  };
}
