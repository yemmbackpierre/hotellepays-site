import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { defaultContactInfos, type RoomParams } from '@/app/types/hotelData';
import type {
  EmailReceiptSummary,
  ReservationExtraDetail,
  StoredReservation,
  WhatsAppNotificationSummary,
} from '@/app/types/reservation';
import {
  STANDARD_PRICES,
  computeNightsServer,
} from '@/app/lib/pricingVerification.server';
import {
  appendAuditLog,
  readReservationsFromFile,
  saveReservationToFile,
  updateReservationRecord,
} from '@/app/lib/reservationsStore.server';
import { sendReservationConfirmationEmails } from '@/app/lib/email.server';
import {
  normalizeWhatsAppPhoneNumber,
  sendManagerBookingWhatsApp,
} from '@/app/lib/whatsapp.server';
import {
  escapeHtml,
  formatEmailDateFr,
  formatEmailXof,
} from '@/app/lib/emailTemplates';
import { getServerPocketBase, isPBEnabled } from '@/app/lib/pocketbase';

export type CanonicalRoomType = 'simple' | 'double' | 'familiale' | 'suite';

export interface JotformValidatedBookingInput {
  name: string;
  phone: string;
  phoneDigits: string;
  email: string;
  whatsappOptIn: boolean;
  arrivalIso: string;
  departureIso: string;
  nights: number;
  guests: number;
  numRooms: number;
  roomType: CanonicalRoomType;
  comfort: 'oui' | 'non';
  specialRequests: string;
  idempotencyKey?: string;
}

export interface JotformReservationResponse {
  success: true;
  reservation_id: string;
  status: StoredReservation['status'];
  whatsapp_url: string;
  message: string;
  email_notified: boolean;
  duplicate: boolean;
  reservation: StoredReservation;
}

export class JotformBookingValidationError extends Error {
  public readonly statusCode: number;
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    statusCode = 400,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = 'JotformBookingValidationError';
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DEDUP_WINDOW_MS = 15 * 60 * 1000;

let jotformCreateQueue: Promise<void> = Promise.resolve();

function enqueueJotformCreate<T>(fn: () => Promise<T>): Promise<T> {
  const next = jotformCreateQueue.then(fn, fn);
  jotformCreateQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function cleanPlainText(value: unknown, maxLen: number, preserveNewlines = false): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  let text = String(value).replace(CONTROL_CHARS_RE, '');
  if (preserveNewlines) {
    text = text
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } else {
    text = text.replace(/\s+/g, ' ').trim();
  }
  return text.slice(0, maxLen);
}

function normalizePhone(rawValue: unknown): { formatted: string; digits: string } | null {
  const cleaned = cleanPlainText(rawValue, 40);
  if (!cleaned) return null;

  let digits = cleaned.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Local Senegalese 9-digit number (7X XXX XX XX or 3X XXX XX XX)
  if (digits.length === 9 && /^[37]\d{8}$/.test(digits)) {
    digits = `221${digits}`;
  }

  if (digits.length < 8 || digits.length > 15) {
    return null;
  }

  return {
    digits,
    formatted: `+${digits}`,
  };
}

function parseHotelDateTime(rawValue: unknown, defaultHourUtc: number): Date | null {
  const raw = cleanPlainText(rawValue, 64);
  if (!raw) return null;

  const dateOnlyMatch = DATE_ONLY_RE.exec(raw);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day, defaultHourUtc, 0, 0, 0));
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day
    ) {
      return null;
    }
    return d;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function normalizeRoomType(rawValue: unknown): {
  roomType: CanonicalRoomType;
  comfortHint?: 'oui' | 'non';
} | null {
  const raw = cleanPlainText(rawValue, 80)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!raw) return null;

  const comfortHint: 'oui' | 'non' | undefined =
    raw.includes('vent') ? 'non' : raw.includes('clim') ? 'oui' : undefined;

  if (raw.includes('suite')) {
    return { roomType: 'suite', comfortHint: 'oui' };
  }
  if (raw.includes('famil')) {
    return { roomType: 'familiale', comfortHint };
  }
  if (raw.includes('double')) {
    return { roomType: 'double', comfortHint };
  }
  if (
    raw.includes('simple') ||
    raw.includes('standard') ||
    raw.includes('journee') ||
    raw.includes('nuitee') ||
    raw.includes('luxe') ||
    raw === 'chambre'
  ) {
    return { roomType: 'simple', comfortHint };
  }
  return null;
}

function parseComfort(
  rawComfort: unknown,
  roomType: CanonicalRoomType,
  comfortHint?: 'oui' | 'non'
): 'oui' | 'non' {
  if (roomType === 'suite') return 'oui';
  const raw = cleanPlainText(rawComfort, 40)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (raw) {
    if (raw === 'non' || raw === 'no' || raw === 'false' || raw.includes('vent')) {
      return 'non';
    }
    if (raw === 'oui' || raw === 'yes' || raw === 'true' || raw.includes('clim')) {
      return 'oui';
    }
  }
  return comfortHint || 'oui';
}

function parsePositiveInt(rawValue: unknown, fallback?: number): number | null {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback ?? null;
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1) {
    return null;
  }
  return num;
}

export function getRoomTypeDisplayLabel(
  roomType: CanonicalRoomType,
  comfort: 'oui' | 'non'
): string {
  switch (roomType) {
    case 'suite':
      return 'Suite (Climatisée, Piscine & Salle de sport incluses)';
    case 'familiale':
      return `Chambre Familiale (${comfort === 'oui' ? 'Climatisée' : 'Ventilée'})`;
    case 'double':
      return `Chambre Double (${comfort === 'oui' ? 'Climatisée' : 'Ventilée'})`;
    case 'simple':
    default:
      return `Chambre Standard / Simple (${comfort === 'oui' ? 'Climatisée' : 'Ventilée'})`;
  }
}

export function parseAndValidateJotformBooking(
  rawBody: Record<string, unknown>,
  headerIdempotencyKey?: string | null
): JotformValidatedBookingInput {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new JotformBookingValidationError('Corps JSON invalide.', 400);
  }

  // Explicit confirmation guard
  if (rawBody.confirmed === false || rawBody.confirmed === 'false' || rawBody.action === 'modify') {
    throw new JotformBookingValidationError(
      'La réservation doit être confirmée explicitement par le client avant tout enregistrement.',
      400,
      { confirmed: 'Confirmation explicite requise.' }
    );
  }

  const fieldErrors: Record<string, string> = {};
  const customerObj =
    rawBody.customer && typeof rawBody.customer === 'object' && !Array.isArray(rawBody.customer)
      ? (rawBody.customer as Record<string, unknown>)
      : {};

  const name = cleanPlainText(
    rawBody.name ??
      rawBody.customerName ??
      rawBody.fullName ??
      rawBody.nom ??
      customerObj.name,
    120
  );
  if (name.length < 2) {
    fieldErrors.name = 'Le nom complet du client est obligatoire (minimum 2 caractères).';
  }

  const normalizedPhone = normalizePhone(
    rawBody.phone ??
      rawBody.customerPhone ??
      rawBody.telephone ??
      rawBody.tel ??
      customerObj.phone
  );
  if (!normalizedPhone) {
    fieldErrors.phone =
      'Un numéro de téléphone valide est obligatoire (ex: +221 77 123 45 67).';
  }

  const rawEmail = cleanPlainText(
    rawBody.email ?? rawBody.customerEmail ?? customerObj.email,
    160
  ).toLowerCase();
  if (rawEmail && !EMAIL_RE.test(rawEmail)) {
    fieldErrors.email = "L'adresse e-mail renseignée est invalide.";
  }

  const arrivalRaw =
    rawBody.arrival ??
    rawBody.arrivalDate ??
    rawBody.checkIn ??
    rawBody.dateArrivee ??
    rawBody.date_arrivee;
  const departureRaw =
    rawBody.departure ??
    rawBody.departureDate ??
    rawBody.checkOut ??
    rawBody.dateDepart ??
    rawBody.date_depart;

  const arrivalDate = parseHotelDateTime(arrivalRaw, 14);
  const departureDate = parseHotelDateTime(departureRaw, 11);

  if (!arrivalDate) {
    fieldErrors.arrival = "La date d'arrivée est obligatoire et doit être valide (YYYY-MM-DD ou ISO).";
  }
  if (!departureDate) {
    fieldErrors.departure = 'La date de départ est obligatoire et doit être valide (YYYY-MM-DD ou ISO).';
  }

  if (arrivalDate && departureDate) {
    const todayStartUtc = new Date();
    todayStartUtc.setUTCHours(0, 0, 0, 0);
    if (arrivalDate.getTime() < todayStartUtc.getTime() - 15 * 60 * 1000) {
      fieldErrors.arrival = "La date d'arrivée ne peut pas être antérieure à aujourd'hui.";
    }
    if (departureDate.getTime() <= arrivalDate.getTime()) {
      fieldErrors.departure = "La date de départ doit être postérieure à la date d'arrivée.";
    }
    const maxStayMs = 90 * 24 * 60 * 60 * 1000;
    if (departureDate.getTime() - arrivalDate.getTime() > maxStayMs) {
      fieldErrors.departure = 'La durée maximale d’un séjour réservé en ligne est de 90 nuits.';
    }
  }

  const numRooms = parsePositiveInt(
    rawBody.numRooms ?? rawBody.num_rooms ?? rawBody.roomsCount ?? rawBody.chambres,
    1
  );
  if (!numRooms || numRooms < 1 || numRooms > 20) {
    fieldErrors.numRooms = 'Le nombre de chambres doit être un entier compris entre 1 et 20.';
  }

  const adultsRaw = parsePositiveInt(rawBody.adults);
  const childrenRaw =
    rawBody.children !== undefined && rawBody.children !== null && rawBody.children !== ''
      ? Number(rawBody.children)
      : 0;
  const fallbackGuests =
    adultsRaw !== null && Number.isInteger(childrenRaw) && childrenRaw >= 0
      ? adultsRaw + childrenRaw
      : undefined;

  const guests = parsePositiveInt(
    rawBody.guests ??
      rawBody.guestsCount ??
      rawBody.numGuests ??
      rawBody.people ??
      rawBody.personnes ??
      fallbackGuests
  );
  if (!guests || guests < 1 || guests > 120) {
    fieldErrors.guests = 'Le nombre total de personnes doit être un entier compris entre 1 et 120.';
  }

  const roomTypeParsed = normalizeRoomType(
    rawBody.roomType ?? rawBody.room_type ?? rawBody.typeChambre ?? rawBody.room
  );
  if (!roomTypeParsed) {
    fieldErrors.roomType =
      'Type de chambre invalide ou manquant (simple/standard, double, familiale ou suite).';
  }

  if (
    guests &&
    numRooms &&
    guests > numRooms * 6
  ) {
    fieldErrors.guests = `Capacité dépassée : ${guests} personnes pour ${numRooms} chambre(s) (maximum 6 personnes par chambre).`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMsg = Object.values(fieldErrors)[0];
    throw new JotformBookingValidationError(firstMsg, 400, fieldErrors);
  }

  const validRoomType = roomTypeParsed!.roomType;
  const comfort = parseComfort(
    rawBody.clim ?? rawBody.comfort ?? rawBody.confort,
    validRoomType,
    roomTypeParsed!.comfortHint
  );

  const arrivalIso = arrivalDate!.toISOString();
  const departureIso = departureDate!.toISOString();
  const nights = computeNightsServer(arrivalIso, departureIso);

  const specialRequests = cleanPlainText(
    rawBody.specialRequests ??
      rawBody.special_requests ??
      rawBody.demandesParticulieres ??
      rawBody.demandes_particulieres ??
      rawBody.notes,
    1000,
    true
  );

  const rawIdempotency = cleanPlainText(
    headerIdempotencyKey ??
      rawBody.idempotencyKey ??
      rawBody.idempotency_key ??
      rawBody.conversationId ??
      rawBody.conversation_id ??
      rawBody.submissionId ??
      rawBody.submission_id,
    128
  );

  const whatsappOptIn =
    rawBody.whatsapp === false || rawBody.whatsapp === 'false' ? false : true;

  return {
    name,
    phone: normalizedPhone!.formatted,
    phoneDigits: normalizedPhone!.digits,
    email: rawEmail,
    whatsappOptIn,
    arrivalIso,
    departureIso,
    nights,
    guests: guests!,
    numRooms: numRooms!,
    roomType: validRoomType,
    comfort,
    specialRequests,
    ...(rawIdempotency ? { idempotencyKey: rawIdempotency } : {}),
  };
}

export function resolveOfficialHotelWhatsAppNumber(): string {
  const fromEnv = normalizeWhatsAppPhoneNumber(process.env.NOTIFICATIONNUMBER);
  if (fromEnv) return fromEnv;

  const contact =
    defaultContactInfos.find((c) => c.type === 'whatsapp') ||
    defaultContactInfos.find((c) => c.link?.includes('wa.me'));
  const fromDefaults = normalizeWhatsAppPhoneNumber(contact?.number || contact?.value);
  return fromDefaults || '221775464283';
}

export function buildOfficialHotelWhatsAppUrl(params: {
  reservationNumber: string;
  name: string;
  phone: string;
  arrivalIso: string;
  departureIso: string;
  guests: number;
  numRooms: number;
  roomType: CanonicalRoomType;
  comfort: 'oui' | 'non';
  specialRequests?: string;
}): string {
  const hotelDigits = resolveOfficialHotelWhatsAppNumber();
  const requestsText = params.specialRequests?.trim() || 'Aucune demande particulière';
  const roomLabel = getRoomTypeDisplayLabel(params.roomType, params.comfort);

  const message = [
    `Bonjour Hôtel Le Pays, je souhaite transmettre ma demande de réservation :`,
    `Référence : ${params.reservationNumber}`,
    `Client : ${params.name}`,
    `Téléphone : ${params.phone}`,
    `Arrivée : ${formatEmailDateFr(params.arrivalIso)}`,
    `Départ : ${formatEmailDateFr(params.departureIso)}`,
    `Séjour : ${params.guests} personne(s) · ${params.numRooms} chambre(s)`,
    `Type de chambre : ${roomLabel}`,
    `Demandes particulières : ${requestsText}`,
  ].join('\n');

  return `https://wa.me/${hotelDigits}?text=${encodeURIComponent(message)}`;
}

function buildDistributedRoomsMap(input: JotformValidatedBookingInput): Record<string, RoomParams> {
  const rooms: Record<string, RoomParams> = {};
  const basePerRoom = Math.floor(input.guests / input.numRooms);
  const remainder = input.guests % input.numRooms;

  for (let i = 1; i <= input.numRooms; i++) {
    const occupants = Math.max(1, basePerRoom + (i <= remainder ? 1 : 0));
    rooms[`room${i}`] = {
      type: input.roomType,
      adults: occupants,
      children: 0,
      clim: input.roomType === 'suite' ? 'oui' : input.comfort,
    };
  }
  return rooms;
}

function buildAutoExtras(input: JotformValidatedBookingInput): ReservationExtraDetail[] {
  if (input.roomType !== 'suite') return [];
  return [
    {
      name: 'Piscine',
      unitPrice: 0,
      qty: input.guests,
      total: 0,
      paidOnSite: false,
    },
    {
      name: 'Salle de sport',
      unitPrice: 0,
      qty: input.guests,
      total: 0,
      paidOnSite: false,
    },
  ];
}

function computeOfficialRoomTotal(input: JotformValidatedBookingInput): number {
  const pricePerNight =
    input.roomType === 'suite'
      ? STANDARD_PRICES.suite
      : input.comfort === 'oui'
        ? STANDARD_PRICES.clim
        : STANDARD_PRICES.vent;
  return pricePerNight * input.numRooms * input.nights;
}

function buildReservationFingerprint(input: JotformValidatedBookingInput): string {
  const arrivalDay = input.arrivalIso.slice(0, 10);
  const departureDay = input.departureIso.slice(0, 10);
  const canonicalText = [
    input.phoneDigits,
    arrivalDay,
    departureDay,
    String(input.numRooms),
    input.roomType,
    input.comfort,
    input.specialRequests.toLowerCase(),
  ].join('|');
  return crypto.createHash('sha256').update(canonicalText).digest('hex');
}

function buildExistingReservationFingerprint(res: StoredReservation): string | null {
  const phone = normalizePhone(res.customer?.phone);
  if (!phone || !res.arrival || !res.departure) return null;
  const firstRoom = Object.values(res.rooms || {})[0];
  const roomType: CanonicalRoomType =
    firstRoom?.type === 'suite' ||
    firstRoom?.type === 'double' ||
    firstRoom?.type === 'familiale'
      ? firstRoom.type
      : 'simple';
  const comfort: 'oui' | 'non' =
    roomType === 'suite' ? 'oui' : firstRoom?.clim === 'non' ? 'non' : 'oui';
  const canonicalText = [
    phone.digits,
    String(res.arrival).slice(0, 10),
    String(res.departure).slice(0, 10),
    String(res.numRooms || 1),
    roomType,
    comfort,
    (res.specialRequests || '').trim().toLowerCase(),
  ].join('|');
  return crypto.createHash('sha256').update(canonicalText).digest('hex');
}

function buildUniqueReservationNumber(existingNumbers: Set<string>, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = `RCHLP00${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(
    now.getUTCDate()
  )}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;

  if (!existingNumbers.has(base)) {
    return base;
  }

  for (let i = 1; i <= 99; i++) {
    const candidate = `${base}${String(i).padStart(2, '0')}`;
    if (!existingNumbers.has(candidate)) {
      return candidate;
    }
  }
  return `${base}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function buildSafePrivateNoteHtml(
  reservationNumber: string,
  input: JotformValidatedBookingInput,
  total: number
): string {
  const roomLabel = getRoomTypeDisplayLabel(input.roomType, input.comfort);
  return [
    `<div>`,
    `<h3>Réservation Chatbot — ${escapeHtml(reservationNumber)}</h3>`,
    `<p><strong>Client :</strong> ${escapeHtml(input.name)} | <strong>Téléphone :</strong> ${escapeHtml(input.phone)}${
      input.email ? ` | <strong>E-mail :</strong> ${escapeHtml(input.email)}` : ''
    }</p>`,
    `<p><strong>Séjour :</strong> Du ${escapeHtml(formatEmailDateFr(input.arrivalIso))} au ${escapeHtml(
      formatEmailDateFr(input.departureIso)
    )} (${input.nights} nuit(s))</p>`,
    `<p><strong>Hébergement :</strong> ${escapeHtml(roomLabel)} · ${input.numRooms} chambre(s) · ${input.guests} personne(s)</p>`,
    `<p><strong>Estimation chambres :</strong> ${escapeHtml(formatEmailXof(total))}</p>`,
    input.specialRequests
      ? `<p><strong>Demandes particulières :</strong> ${escapeHtml(input.specialRequests)}</p>`
      : '',
    `</div>`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function createOrDeduplicateJotformReservation(
  input: JotformValidatedBookingInput
): Promise<JotformReservationResponse> {
  return enqueueJotformCreate(async () => {
    const existingList = await readReservationsFromFile();
    const nowMs = Date.now();
    const fingerprint = buildReservationFingerprint(input);

    // 1. Deduplicate by explicit idempotencyKey or recent identical booking fingerprint
    const duplicateMatch = existingList.find((item) => {
      if (item.status === 'cancelled') return false;
      if (
        input.idempotencyKey &&
        item.idempotencyKey &&
        item.idempotencyKey === input.idempotencyKey
      ) {
        return true;
      }
      const createdMs = new Date(item.createdAt || 0).getTime();
      if (Number.isNaN(createdMs) || nowMs - createdMs > DEDUP_WINDOW_MS) {
        return false;
      }
      return buildExistingReservationFingerprint(item) === fingerprint;
    });

    if (duplicateMatch) {
      const whatsappUrl =
        duplicateMatch.whatsappUrl ||
        buildOfficialHotelWhatsAppUrl({
          reservationNumber: duplicateMatch.reservationNumber,
          name: duplicateMatch.customer?.name || input.name,
          phone: duplicateMatch.customer?.phone || input.phone,
          arrivalIso: duplicateMatch.arrival || input.arrivalIso,
          departureIso: duplicateMatch.departure || input.departureIso,
          guests: duplicateMatch.guestsCount || input.guests,
          numRooms: duplicateMatch.numRooms || input.numRooms,
          roomType: input.roomType,
          comfort: input.comfort,
          specialRequests: duplicateMatch.specialRequests || input.specialRequests,
        });

      return {
        success: true,
        reservation_id: duplicateMatch.reservationNumber,
        status: duplicateMatch.status,
        whatsapp_url: whatsappUrl,
        message: `Votre demande de réservation ${duplicateMatch.reservationNumber} est déjà enregistrée (statut : ${duplicateMatch.status}). Vous pouvez utiliser le lien WhatsApp ci-dessous pour la transmettre à l'hôtel.`,
        email_notified: Boolean(duplicateMatch.emailReceipt?.adminSent),
        duplicate: true,
        reservation: duplicateMatch,
      };
    }

    // 2. Create fresh pending reservation
    const existingNumbers = new Set(existingList.map((r) => r.reservationNumber));
    const reservationNumber = buildUniqueReservationNumber(existingNumbers);
    const total = computeOfficialRoomTotal(input);
    const rooms = buildDistributedRoomsMap(input);
    const extras = buildAutoExtras(input);
    const whatsappUrl = buildOfficialHotelWhatsAppUrl({
      reservationNumber,
      name: input.name,
      phone: input.phone,
      arrivalIso: input.arrivalIso,
      departureIso: input.departureIso,
      guests: input.guests,
      numRooms: input.numRooms,
      roomType: input.roomType,
      comfort: input.comfort,
      specialRequests: input.specialRequests,
    });

    const newRecord: StoredReservation = {
      id: uuidv4(),
      reservationNumber,
      arrival: input.arrivalIso,
      departure: input.departureIso,
      nights: input.nights,
      numRooms: input.numRooms,
      rooms,
      extras,
      customer: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        whatsapp: input.whatsappOptIn,
      },
      total,
      currency: {
        code: 'XOF',
        symbol: 'FCFA',
        totalConverted: total,
      },
      offer: null,
      label: `Demande chatbot : ${input.numRooms} chambre(s) (${input.roomType}) pour ${input.guests} personne(s)`,
      note_private: buildSafePrivateNoteHtml(reservationNumber, input, total),
      ...(input.specialRequests ? { specialRequests: input.specialRequests } : {}),
      guestsCount: input.guests,
      source: 'chatbot_link',
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      whatsappUrl,
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: new Date().toISOString(),
    };

    let persistedRecord = await saveReservationToFile(newRecord);

    // Optional PocketBase mirror when enabled
    if (isPBEnabled()) {
      try {
        const pb = await getServerPocketBase();
        const pbCollection = pb as unknown as {
          collection: (name: string) => {
            create: (data: Record<string, unknown>) => Promise<unknown>;
          };
        };
        await pbCollection.collection('bookings').create({
          reservation_number: persistedRecord.reservationNumber,
          checkIn: persistedRecord.arrival,
          checkOut: persistedRecord.departure,
          numRooms: persistedRecord.numRooms,
          rooms: persistedRecord.rooms,
          extras: persistedRecord.extras,
          customer: persistedRecord.customer,
          status: persistedRecord.status,
          total_amount: persistedRecord.total,
          currency: 'XOF',
          nights: persistedRecord.nights,
          notes: persistedRecord.specialRequests || persistedRecord.note_private || '',
        });
      } catch (pbErr) {
        console.error('[JotformBooking] PocketBase sync failed (kept in local store):', pbErr);
      }
    }

    // 3. Send Admin Email Notification (resilient: failure logged, never aborts confirmed DB save)
    let emailReceipt: EmailReceiptSummary | undefined;
    let emailErrorMsg: string | undefined;
    try {
      emailReceipt = await sendReservationConfirmationEmails(persistedRecord);
      if (!emailReceipt.adminSent) {
        emailErrorMsg =
          emailReceipt.errors?.join(' | ') || "Échec d'envoi de l'e-mail administrateur.";
        console.error(
          `[JotformBooking] Admin email delivery issue for ${reservationNumber}:`,
          emailErrorMsg
        );
      }
    } catch (emailErr) {
      emailErrorMsg = emailErr instanceof Error ? emailErr.message : String(emailErr);
      console.error(
        `[JotformBooking] Exception while sending admin email for ${reservationNumber}:`,
        emailErrorMsg
      );
    }

    // 4. Optional Meta Cloud API manager ping (non-blocking)
    let whatsappNotification: WhatsAppNotificationSummary | undefined;
    try {
      whatsappNotification = await sendManagerBookingWhatsApp(persistedRecord);
    } catch (waErr) {
      whatsappNotification = {
        configured: false,
        sent: false,
        provider: 'meta-cloud-api',
        sentAt: new Date().toISOString(),
        error: waErr instanceof Error ? waErr.message : String(waErr),
      };
    }

    persistedRecord =
      (await updateReservationRecord(reservationNumber, {
        ...(emailReceipt ? { emailReceipt } : {}),
        ...(whatsappNotification ? { whatsappNotification } : {}),
      })) || {
        ...persistedRecord,
        ...(emailReceipt ? { emailReceipt } : {}),
        ...(whatsappNotification ? { whatsappNotification } : {}),
      };

    // 5. Audit log
    await appendAuditLog({
      action: 'booking.created',
      reservationNumber,
      actorEmail: input.email || input.phone,
      actorRole: 'system',
      details: `Réservation Chatbot confirmée par le client (statut: pending, ${input.numRooms} ch., ${input.guests} pers., total: ${total} XOF).${
        emailErrorMsg ? ` Alerte e-mail admin: ${emailErrorMsg}` : ''
      }`,
      metadata: {
        source: 'chatbot_link',
        emailAdminSent: Boolean(emailReceipt?.adminSent),
        emailUserSent: Boolean(emailReceipt?.userSent),
        whatsappCloudSent: Boolean(whatsappNotification?.sent),
        ...(emailErrorMsg ? { emailError: emailErrorMsg.slice(0, 200) } : {}),
      },
    }).catch(() => {});

    return {
      success: true,
      reservation_id: persistedRecord.reservationNumber,
      status: persistedRecord.status,
      whatsapp_url: whatsappUrl,
      message: `Votre demande de réservation ${persistedRecord.reservationNumber} a bien été enregistrée (statut : en attente). Cliquez sur le lien WhatsApp pour la transmettre à l'équipe de l'Hôtel Le Pays.`,
      email_notified: Boolean(emailReceipt?.adminSent),
      duplicate: false,
      reservation: persistedRecord,
    };
  });
}
