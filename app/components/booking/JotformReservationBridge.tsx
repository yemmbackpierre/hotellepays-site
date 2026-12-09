'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BedDouble,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';

export type BridgeRoomType = 'simple' | 'double' | 'familiale' | 'suite';

export interface JotformDraftBooking {
  name: string;
  phone: string;
  email: string;
  arrival: string;
  departure: string;
  guests: number;
  numRooms: number;
  roomType: BridgeRoomType;
  comfort: 'oui' | 'non';
  specialRequests: string;
}

interface ConfirmationApiResult {
  success: boolean;
  reservation_id: string;
  status: string;
  whatsapp_url: string;
  message: string;
  email_notified?: boolean;
  duplicate?: boolean;
}

interface JotformReservationBridgeProps {
  initialDraft: JotformDraftBooking;
  initialMissingFields?: boolean;
}

const ROOM_OPTIONS: Array<{ value: BridgeRoomType; label: string; hint: string }> = [
  { value: 'simple', label: 'Chambre Standard / Simple', hint: '20 000 vent. / 25 000 clim' },
  { value: 'double', label: 'Chambre Double', hint: '20 000 vent. / 25 000 clim' },
  { value: 'familiale', label: 'Chambre Familiale', hint: '20 000 vent. / 25 000 clim' },
  { value: 'suite', label: 'Suite (Clim + Piscine + Sport inclus)', hint: '60 000 FCFA / nuit' },
];

function parseDateUtc(raw: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = new Date(`${trimmed}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const d = new Date(`${trimmed}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

function computeNights(arrival: string, departure: string): number {
  const a = parseDateUtc(arrival);
  const d = parseDateUtc(departure);
  if (!a || !d || d <= a) return 1;
  return Math.max(1, Math.ceil((d.getTime() - a.getTime()) / (1000 * 3600 * 24)));
}

function formatReadableDate(raw: string): string {
  if (!raw) return 'À préciser';
  const d = parseDateUtc(raw);
  if (!d) return raw;
  return d.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatXof(amount: number): string {
  return `${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}

function generateClientIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `jfc_${crypto.randomUUID()}`;
  }
  return `jfc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export default function JotformReservationBridge({
  initialDraft,
  initialMissingFields = false,
}: JotformReservationBridgeProps) {
  const [draft, setDraft] = useState<JotformDraftBooking>(initialDraft);
  const [mode, setMode] = useState<'summary' | 'edit' | 'confirmed'>(
    initialMissingFields ? 'edit' : 'summary'
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateClientIdempotencyKey()
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ConfirmationApiResult | null>(null);

  const nights = useMemo(
    () => computeNights(draft.arrival, draft.departure),
    [draft.arrival, draft.departure]
  );

  const unitPrice = useMemo(() => {
    if (draft.roomType === 'suite') return 60000;
    return draft.comfort === 'oui' ? 25000 : 20000;
  }, [draft.roomType, draft.comfort]);

  const estimatedTotal = unitPrice * draft.numRooms * nights;

  const selectedRoomLabel =
    ROOM_OPTIONS.find((opt) => opt.value === draft.roomType)?.label || 'Chambre';

  const validateDraftLocally = (): boolean => {
    const errs: Record<string, string> = {};
    if (draft.name.trim().length < 2) {
      errs.name = 'Veuillez saisir votre nom complet (min. 2 caractères).';
    }
    const digits = draft.phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      errs.phone = 'Veuillez saisir un numéro de téléphone valide (ex: +221 77 123 45 67).';
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.email.trim())) {
      errs.email = 'Adresse e-mail invalide.';
    }
    const arrDate = new Date(draft.arrival.length === 10 ? `${draft.arrival}T14:00:00Z` : draft.arrival);
    const depDate = new Date(draft.departure.length === 10 ? `${draft.departure}T11:00:00Z` : draft.departure);
    if (!draft.arrival || Number.isNaN(arrDate.getTime())) {
      errs.arrival = "Date d'arrivée requise.";
    }
    if (!draft.departure || Number.isNaN(depDate.getTime()) || depDate <= arrDate) {
      errs.departure = "La date de départ doit être postérieure à la date d'arrivée.";
    }
    if (draft.numRooms < 1 || draft.numRooms > 20) {
      errs.numRooms = 'Nombre de chambres entre 1 et 20.';
    }
    if (draft.guests < 1 || draft.guests > draft.numRooms * 6) {
      errs.guests = `Nombre de personnes invalide (1 à ${draft.numRooms * 6} max).`;
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveEdits = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!validateDraftLocally()) return;
    setIdempotencyKey(generateClientIdempotencyKey());
    setMode('summary');
  };

  const handleConfirmReservation = async () => {
    setErrorMsg(null);
    if (!validateDraftLocally()) {
      setMode('edit');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/integrations/jotform/client-confirm/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          name: draft.name.trim(),
          phone: draft.phone.trim(),
          email: draft.email.trim(),
          arrival: draft.arrival,
          departure: draft.departure,
          guests: draft.guests,
          numRooms: draft.numRooms,
          roomType: draft.roomType,
          clim: draft.roomType === 'suite' ? 'oui' : draft.comfort,
          specialRequests: draft.specialRequests.trim(),
          confirmed: true,
          idempotencyKey,
        }),
      });

      const data = (await res.json()) as ConfirmationApiResult & {
        error?: string;
        details?: Record<string, string>;
      };

      if (!res.ok || !data?.success) {
        if (data?.details) setFieldErrors(data.details);
        setErrorMsg(
          data?.error ||
            "Une erreur est survenue lors de l'enregistrement de votre réservation."
        );
        return;
      }

      setResult(data);
      setMode('confirmed');
    } catch {
      setErrorMsg('Erreur réseau. Vérifiez votre connexion puis réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'confirmed' && result) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        <div className="bg-[#141724] text-white px-5 py-6 sm:px-8 border-b-4 border-[#9A6B1E]">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#e2b96f] mb-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Demande enregistrée</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold m-0 text-white">
            Réservation {result.reservation_id}
          </h2>
          <p className="text-xs sm:text-sm text-stone-300 mt-1.5 mb-0">
            Statut actuel : <strong className="text-amber-300">En attente de validation</strong>
          </p>
        </div>

        <div className="p-5 sm:p-8 space-y-5">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1">
            <p className="font-semibold m-0">{result.message}</p>
            <p className="text-xs text-emerald-800 m-0">
              {result.email_notified
                ? "L'équipe de l'Hôtel Le Pays a été notifiée par e-mail."
                : "Votre demande est bien sauvegardée dans notre système d'accueil."}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-stone-500">Client</span>
              <span className="font-semibold text-stone-900 text-right">
                {draft.name} ({draft.phone})
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-stone-500">Séjour</span>
              <span className="font-medium text-stone-900 text-right">
                {formatReadableDate(draft.arrival)} → {formatReadableDate(draft.departure)} ({nights} nuit
                {nights > 1 ? 's' : ''})
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-stone-500">Hébergement</span>
              <span className="font-medium text-stone-900 text-right">
                {selectedRoomLabel} · {draft.numRooms} ch. · {draft.guests} pers.
              </span>
            </div>
            <div className="flex justify-between gap-3 pt-2 border-t border-stone-200">
              <span className="font-semibold text-stone-800">Estimation chambres</span>
              <span className="font-bold text-[#6f0e0e]">{formatXof(estimatedTotal)}</span>
            </div>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <p className="m-0 leading-relaxed">
              <strong>Information importante :</strong> L&apos;ouverture du lien WhatsApp permet de
              transmettre directement votre récapitulatif à la réception, mais ne constitue pas à
              elle seule une confirmation définitive. Notre équipe validera votre disponibilité très
              rapidement.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <a
              href={result.whatsapp_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm no-underline transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Transmettre sur WhatsApp</span>
            </a>
            <Link
              href="/booking/"
              className="inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-sm no-underline transition-colors"
            >
              <span>Nouvelle réservation</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
      <div className="bg-[#141724] text-white px-5 py-5 sm:px-8 border-b-4 border-[#9A6B1E]">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#e2b96f] mb-1.5">
          <ShieldCheck className="w-4 h-4" />
          <span>Assistant de réservation · Hôtel Le Pays</span>
        </div>
        <h2 className="text-lg sm:text-2xl font-bold m-0 text-white">
          {mode === 'edit'
            ? 'Modifier votre demande de réservation'
            : 'Récapitulatif avant confirmation'}
        </h2>
        <p className="text-xs sm:text-sm text-stone-300 mt-1 mb-0">
          {mode === 'edit'
            ? 'Vérifiez et ajustez vos informations avant de passer au récapitulatif final.'
            : 'Aucune réservation n’est enregistrée tant que vous n’avez pas cliqué sur « Confirmer ma réservation ».'}
        </p>
      </div>

      <div className="p-5 sm:p-8 space-y-5">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {mode === 'summary' ? (
          <>
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 divide-y divide-stone-200 text-sm">
              <div className="p-4 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-stone-500">
                  <User className="w-4 h-4 text-[#9A6B1E]" />
                  <span>Client</span>
                </span>
                <span className="font-semibold text-stone-900 text-right">{draft.name}</span>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-stone-500">
                  <Phone className="w-4 h-4 text-[#9A6B1E]" />
                  <span>Téléphone</span>
                </span>
                <span className="font-semibold text-stone-900 text-right">{draft.phone}</span>
              </div>
              {draft.email && (
                <div className="p-4 flex items-start justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-stone-500">
                    <Mail className="w-4 h-4 text-[#9A6B1E]" />
                    <span>E-mail</span>
                  </span>
                  <span className="font-medium text-stone-900 text-right break-all">
                    {draft.email}
                  </span>
                </div>
              )}
              <div className="p-4 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-stone-500">
                  <Calendar className="w-4 h-4 text-[#9A6B1E]" />
                  <span>Dates du séjour</span>
                </span>
                <span className="font-medium text-stone-900 text-right">
                  {formatReadableDate(draft.arrival)} → {formatReadableDate(draft.departure)}
                  <br />
                  <span className="text-xs text-stone-500">
                    {nights} nuit{nights > 1 ? 's' : ''}
                  </span>
                </span>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-stone-500">
                  <Users className="w-4 h-4 text-[#9A6B1E]" />
                  <span>Personnes &amp; Chambres</span>
                </span>
                <span className="font-medium text-stone-900 text-right">
                  {draft.guests} personne{draft.guests > 1 ? 's' : ''} · {draft.numRooms} chambre
                  {draft.numRooms > 1 ? 's' : ''}
                </span>
              </div>
              <div className="p-4 flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-stone-500">
                  <BedDouble className="w-4 h-4 text-[#9A6B1E]" />
                  <span>Type de chambre</span>
                </span>
                <span className="font-medium text-stone-900 text-right">
                  {selectedRoomLabel}
                  {draft.roomType !== 'suite' && (
                    <span className="block text-xs text-stone-500">
                      {draft.comfort === 'oui' ? 'Climatisée' : 'Ventilée'}
                    </span>
                  )}
                </span>
              </div>
              <div className="p-4 space-y-1">
                <div className="text-stone-500 text-xs uppercase tracking-wider font-semibold">
                  Demandes particulières
                </div>
                <div className="text-stone-800 whitespace-pre-line">
                  {draft.specialRequests.trim() || 'Aucune demande particulière'}
                </div>
              </div>
              <div className="p-4 bg-[#fbf7ef] flex items-center justify-between gap-3">
                <span className="font-semibold text-stone-900">Estimation tarifaire chambres</span>
                <span className="text-lg font-bold text-[#6f0e0e]">{formatXof(estimatedTotal)}</span>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('edit');
                }}
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                <Edit3 className="w-4 h-4" />
                <span>Modifier ma réservation</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmReservation}
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl bg-[#6f0e0e] hover:bg-[#580b0b] text-white font-semibold text-sm border-0 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {submitting ? 'Enregistrement...' : 'Confirmer ma réservation'}
                </span>
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSaveEdits} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="jf-name" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nom complet *
                </label>
                <input
                  id="jf-name"
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                  placeholder="Ex: Awa Diop"
                />
                {fieldErrors.name && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="jf-phone" className="block text-xs font-semibold text-stone-700 mb-1">
                  Téléphone (WhatsApp) *
                </label>
                <input
                  id="jf-phone"
                  type="tel"
                  required
                  value={draft.phone}
                  onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                  placeholder="+221 77 123 45 67"
                />
                {fieldErrors.phone && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.phone}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="jf-email" className="block text-xs font-semibold text-stone-700 mb-1">
                Adresse e-mail (optionnelle)
              </label>
              <input
                id="jf-email"
                type="email"
                value={draft.email}
                onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                placeholder="client@exemple.com"
              />
              {fieldErrors.email && (
                <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.email}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="jf-arrival" className="block text-xs font-semibold text-stone-700 mb-1">
                  Date d&apos;arrivée *
                </label>
                <input
                  id="jf-arrival"
                  type="date"
                  required
                  value={draft.arrival.slice(0, 10)}
                  onChange={(e) => setDraft((p) => ({ ...p, arrival: e.target.value }))}
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                />
                {fieldErrors.arrival && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.arrival}</p>
                )}
              </div>

              <div>
                <label htmlFor="jf-departure" className="block text-xs font-semibold text-stone-700 mb-1">
                  Date de départ *
                </label>
                <input
                  id="jf-departure"
                  type="date"
                  required
                  value={draft.departure.slice(0, 10)}
                  onChange={(e) => setDraft((p) => ({ ...p, departure: e.target.value }))}
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                />
                {fieldErrors.departure && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.departure}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="jf-guests" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nombre de personnes *
                </label>
                <input
                  id="jf-guests"
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={draft.guests}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, guests: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                />
                {fieldErrors.guests && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.guests}</p>
                )}
              </div>

              <div>
                <label htmlFor="jf-rooms" className="block text-xs font-semibold text-stone-700 mb-1">
                  Nombre de chambres *
                </label>
                <input
                  id="jf-rooms"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={draft.numRooms}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      numRooms: Math.min(20, Math.max(1, Number(e.target.value) || 1)),
                    }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                />
                {fieldErrors.numRooms && (
                  <p className="text-xs text-red-700 mt-1 mb-0">{fieldErrors.numRooms}</p>
                )}
              </div>

              <div>
                <label htmlFor="jf-comfort" className="block text-xs font-semibold text-stone-700 mb-1">
                  Confort
                </label>
                <select
                  id="jf-comfort"
                  value={draft.roomType === 'suite' ? 'oui' : draft.comfort}
                  disabled={draft.roomType === 'suite'}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      comfort: e.target.value === 'non' ? 'non' : 'oui',
                    }))
                  }
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900"
                >
                  <option value="oui">Climatisée (25 000 FCFA)</option>
                  <option value="non">Ventilée (20 000 FCFA)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="jf-room-type" className="block text-xs font-semibold text-stone-700 mb-1">
                Type de chambre *
              </label>
              <select
                id="jf-room-type"
                value={draft.roomType}
                onChange={(e) => {
                  const nextType = e.target.value as BridgeRoomType;
                  setDraft((p) => ({
                    ...p,
                    roomType: nextType,
                    comfort: nextType === 'suite' ? 'oui' : p.comfort,
                  }));
                }}
                className="w-full min-h-[46px] rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm text-stone-900"
              >
                {ROOM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} — {opt.hint}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="jf-requests" className="block text-xs font-semibold text-stone-700 mb-1">
                Demandes particulières
              </label>
              <textarea
                id="jf-requests"
                rows={3}
                maxLength={1000}
                value={draft.specialRequests}
                onChange={(e) => setDraft((p) => ({ ...p, specialRequests: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm text-stone-900"
                placeholder="Ex : Lit bébé, arrivée tardive vers 22h, chambre calme..."
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[50px] rounded-xl bg-[#9A6B1E] hover:bg-[#825917] text-white font-semibold text-sm border-0 cursor-pointer transition-colors"
            >
              Afficher le récapitulatif
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
