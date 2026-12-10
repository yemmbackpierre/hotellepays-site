import { v4 as uuidv4 } from 'uuid';
import { isPBEnabled, getServerPocketBase } from '../lib/pocketbase';
import {
  getReservationByNumber,
  getReservationsByEmail,
  readReservationsFromFile,
  saveReservationToFile,
  updateReservationRecord,
} from '../lib/reservationsStore.server';
import type {
  EmailReceiptSummary,
  ReservationCurrencyInfo,
  ReservationExtraDetail,
  ReservationStatus,
  StoredReservation,
} from '../types/reservation';
import type { Customer, RoomParams } from '../types/hotelData';
import type { PricingOffer } from '../lib/pricingOffer';

export interface CreateBookingInput {
  reservationNumber?: string;
  arrival?: string | null;
  departure?: string | null;
  nights?: number;
  numRooms?: number;
  num_rooms?: number;
  rooms?: Record<string, RoomParams>;
  extras?: ReservationExtraDetail[];
  customer?: Customer;
  total_amount?: number;
  total?: number;
  currency?: ReservationCurrencyInfo;
  offer?: PricingOffer | null;
  label?: string;
  note_private?: string;
  notes?: string;
  specialRequests?: string;
  guestsCount?: number;
  source?: 'web' | 'chatbot_link' | 'jotform_ai_agent' | 'admin';
  idempotencyKey?: string;
  emailReceipt?: EmailReceiptSummary;
  createdAt?: string;
}

const isValidEmail = (email: string) => {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
};

const hasValidPhone = (phone?: string | null) => {
  if (typeof phone !== 'string') return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
};

const VALID_ROOM_TYPES = new Set(['simple', 'double', 'familiale', 'suite']);

const validateBookingPayload = (payload: CreateBookingInput) => {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Données de réservation manquantes.');
  }
  const { customer, arrival, departure } = payload;
  const numRooms = Number(payload.numRooms || payload.num_rooms || 0);

  if (!customer || typeof customer.name !== 'string' || customer.name.trim().length < 2) {
    throw new Error('Le nom complet du client est obligatoire (min. 2 caractères).');
  }
  if (!customer.email || !isValidEmail(customer.email)) {
    throw new Error("L'adresse e-mail du client est obligatoire et doit être valide.");
  }
  if (!hasValidPhone(customer.phone)) {
    throw new Error('Le numéro de téléphone du client est obligatoire et doit être valide (8 à 15 chiffres).');
  }

  if (!arrival) throw new Error("La date d'arrivée est obligatoire.");
  if (!departure) throw new Error('La date de départ est obligatoire.');
  const a = new Date(arrival);
  const d = new Date(departure);
  if (Number.isNaN(a.getTime()) || Number.isNaN(d.getTime()) || a >= d) {
    throw new Error("Les dates d'arrivée et de départ sont invalides.");
  }

  // Reject clearly past dates (allow 18h tolerance for timezone offsets on same-day bookings)
  if (a.getTime() < Date.now() - 18 * 60 * 60 * 1000) {
    throw new Error("La date d'arrivée ne peut pas être dans le passé.");
  }

  if (!Number.isInteger(numRooms) || numRooms < 1 || numRooms > 20) {
    throw new Error('Le nombre de chambres doit être compris entre 1 et 20.');
  }

  const rooms = payload.rooms && typeof payload.rooms === 'object' ? payload.rooms : {};
  for (let i = 1; i <= numRooms; i++) {
    const r = rooms[`room${i}`];
    if (!r || !r.type || !VALID_ROOM_TYPES.has(r.type)) {
      throw new Error(`Configuration manquante ou invalide pour la chambre ${i}.`);
    }
  }
};

function sanitizeRooms(rooms: Record<string, RoomParams> | undefined, numRooms: number): Record<string, RoomParams> {
  const clean: Record<string, RoomParams> = {};
  const source = rooms && typeof rooms === 'object' ? rooms : {};
  for (let i = 1; i <= numRooms; i++) {
    const key = `room${i}`;
    const r = source[key];
    if (r) {
      clean[key] = {
        type: r.type,
        adults: Math.max(1, Number(r.adults || 1)),
        children: Math.max(0, Number(r.children || 0)),
        clim: r.type === 'suite' ? 'oui' : r.clim === 'oui' ? 'oui' : 'non',
      };
    }
  }
  return clean;
}

export const bookingsService = {
  createBooking: async (payload: CreateBookingInput) => {
    validateBookingPayload(payload);

    const existingList = await readReservationsFromFile();
    const idempotencyKey =
      typeof payload.idempotencyKey === 'string' && payload.idempotencyKey.trim()
        ? payload.idempotencyKey.trim().slice(0, 128)
        : undefined;

    if (idempotencyKey) {
      const existingMatch = existingList.find(
        (item) =>
          item.status !== 'cancelled' &&
          item.idempotencyKey &&
          item.idempotencyKey === idempotencyKey
      );
      if (existingMatch) {
        return {
          reservation_number: existingMatch.reservationNumber,
          persisted: true,
          duplicate: true,
          reservation: existingMatch,
        };
      }
    }

    const existingNumbers = new Set(
      existingList.map((r) => (r.reservationNumber || '').trim().toUpperCase())
    );

    const requestedNum = payload.reservationNumber?.trim();
    let reservationNumber =
      requestedNum && !existingNumbers.has(requestedNum.toUpperCase())
        ? requestedNum
        : `RCHLP00${uuidv4().split('-')[0].toUpperCase()}`;

    while (existingNumbers.has(reservationNumber.toUpperCase())) {
      reservationNumber = `RCHLP00${uuidv4().split('-')[0].toUpperCase()}`;
    }

    const numRooms = Number(payload.numRooms || payload.num_rooms || 1);
    const cleanRooms = sanitizeRooms(payload.rooms, numRooms);
    const totalPeople = Object.values(cleanRooms).reduce(
      (sum, r) => sum + Math.max(0, Number(r.adults || 0)) + Math.max(0, Number(r.children || 0)),
      0
    );

    const id = uuidv4();
    const storedRecord: StoredReservation = {
      id,
      reservationNumber,
      arrival: new Date(payload.arrival as string).toISOString(),
      departure: new Date(payload.departure as string).toISOString(),
      nights: Number(payload.nights || 1),
      numRooms,
      rooms: cleanRooms,
      extras: Array.isArray(payload.extras) ? payload.extras : [],
      customer: {
        name: payload.customer!.name.trim(),
        email: (payload.customer!.email || '').trim(),
        phone: payload.customer!.phone.trim(),
        whatsapp: Boolean(payload.customer!.whatsapp),
      },
      total: Number(payload.total_amount ?? payload.total ?? 0),
      currency: payload.currency,
      offer: payload.offer ?? null,
      label: payload.label,
      note_private: payload.note_private || payload.notes,
      ...(typeof payload.specialRequests === 'string' && payload.specialRequests.trim()
        ? { specialRequests: payload.specialRequests.trim().slice(0, 1000) }
        : {}),
      guestsCount:
        typeof payload.guestsCount === 'number' && payload.guestsCount > 0
          ? payload.guestsCount
          : Math.max(1, totalPeople),
      source: payload.source || 'web',
      ...(idempotencyKey ? { idempotencyKey } : {}),
      status: 'pending',
      paymentStatus: 'unpaid',
      emailReceipt: payload.emailReceipt,
      createdAt: payload.createdAt || new Date().toISOString(),
    };

    // Always persist in local JSON store so Admin (/lepays-dsb) & My Reservations read it immediately
    await saveReservationToFile(storedRecord);

    // Read-back verification to guarantee persistence on disk
    const verifiedSaved = await getReservationByNumber(reservationNumber);
    if (!verifiedSaved) {
      throw new Error("Échec de vérification de l'enregistrement de la réservation en base de données.");
    }

    if (!isPBEnabled()) {
      return {
        reservation_number: reservationNumber,
        persisted: true,
        duplicate: false,
        reservation: verifiedSaved,
      };
    }

    // Optional PocketBase persistence when explicitly enabled
    const pb = await getServerPocketBase();
    try {
      const pbCollection = pb as unknown as {
        collection: (name: string) => {
          create: (data: Record<string, unknown>) => Promise<{ reservation_number?: string }>;
        };
      };
      const created = await pbCollection.collection('bookings').create({
        reservation_number: reservationNumber,
        checkIn: storedRecord.arrival,
        checkOut: storedRecord.departure,
        numRooms: storedRecord.numRooms,
        rooms: storedRecord.rooms,
        extras: storedRecord.extras,
        customer: storedRecord.customer,
        status: storedRecord.status,
        total_amount: storedRecord.total,
        currency: storedRecord.currency?.code || 'XOF',
        offer: storedRecord.offer || null,
        nights: storedRecord.nights,
        notes: storedRecord.note_private || '',
      });
      return {
        reservation_number: created.reservation_number || reservationNumber,
        persisted: true,
        duplicate: false,
        pbRecord: created,
        reservation: verifiedSaved,
      };
    } catch (err) {
      console.error('PocketBase booking creation failed (kept in local store)', err);
      return {
        reservation_number: reservationNumber,
        persisted: true,
        duplicate: false,
        reservation: verifiedSaved,
        warning: String(err),
      };
    }
  },

  listByEmail: async (email?: string | null): Promise<StoredReservation[]> => {
    return getReservationsByEmail(email);
  },

  getByReservationNumber: async (
    reservationNumber?: string | null
  ): Promise<StoredReservation | null> => {
    return getReservationByNumber(reservationNumber);
  },

  updateStatus: async (
    reservationNumber: string,
    email: string,
    status: ReservationStatus
  ): Promise<StoredReservation | null> => {
    const existing = await getReservationByNumber(reservationNumber);
    if (!existing) return null;
    if (
      existing.customer?.email?.trim().toLowerCase() !== email.trim().toLowerCase()
    ) {
      throw new Error('Accès non autorisé pour cette réservation.');
    }
    return updateReservationRecord(reservationNumber, { status });
  },
};
