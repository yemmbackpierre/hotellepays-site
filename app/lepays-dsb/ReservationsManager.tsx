'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Ban,
  BedDouble,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminAuditEntry,
  PaymentStatus,
  ReservationStatus,
  StoredReservation,
  WhatsAppWebhookEventRecord,
} from '@/app/types/reservation';

interface ReservationStats {
  total: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  completed: number;
}

interface ConfigStatus {
  whatsappProviderConfigured: boolean;
  notificationNumberConfigured: boolean;
  notificationEmailConfigured: boolean;
  mailConfigured: boolean;
}

interface WebhookInfoState {
  callbackUrl: string;
  verifyToken: string;
  verifyTokenSource: 'env' | 'derived' | 'ephemeral';
  appSecretConfigured: boolean;
  subscribedFields: string[];
  events: WhatsAppWebhookEventRecord[];
}

interface ReservationsManagerProps {
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

type SortOption =
  | 'createdAt_desc'
  | 'createdAt_asc'
  | 'arrival_asc'
  | 'arrival_desc'
  | 'total_desc';

type RoomCategory = 'simple' | 'double' | 'familiale' | 'suite';

interface EditFormState {
  name: string;
  phone: string;
  email: string;
  arrival: string;
  departure: string;
  guestsCount: number;
  numRooms: number;
  roomType: RoomCategory;
  roomClim: 'oui' | 'non';
  total: string;
  paymentStatus: PaymentStatus;
  specialRequests: string;
  notePrivate: string;
}

interface DesktopMenuPosition {
  reservationNumber: string;
  top?: number;
  bottom?: number;
  right: number;
  maxHeight: number;
}

const fieldClass =
  'w-full min-h-[44px] rounded-xl bg-white border border-[#DED8CE] text-[#1C1714] placeholder-[#9B9186] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#9A6B1E] focus:ring-2 focus:ring-[#9A6B1E]/15 transition-colors';

const MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const STANDARD_ROOM_RATES = {
  suite: 60000,
  clim: 25000,
  vent: 20000,
} as const;

const CANCEL_QUICK_REASONS = [
  'Annulation demandée par le client',
  'Chambres indisponibles aux dates demandées',
  'Client injoignable / sans suite',
  'Doublon de demande',
];

function parseIsoUtc(iso?: string | null): Date | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T00:00:00Z`
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)
      ? `${trimmed}Z`
      : trimmed;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateTimeFr(iso?: string | null): string {
  const d = parseIsoUtc(iso);
  if (!d) return iso ? String(iso) : '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = MONTHS_FR[d.getUTCMonth()] || '';
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year} · ${hh}:${mm}`;
}

function formatShortDateFr(iso?: string | null): string {
  const d = parseIsoUtc(iso);
  if (!d) return iso ? String(iso) : '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = MONTHS_FR[d.getUTCMonth()] || '';
  return `${day} ${month}`;
}

function toInputDate(iso?: string | null): string {
  if (!iso) return '';
  const match = iso.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const d = parseIsoUtc(iso);
  if (!d) return '';
  return d.toISOString().slice(0, 10);
}

function formatXof(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}

function sanitizePhoneHref(phone?: string | null): string {
  if (!phone) return '';
  return phone.replace(/[^\d+]/g, '');
}

function buildWhatsAppDirectUrl(res: StoredReservation): string {
  const cleanDigits = (res.customer?.phone || '').replace(/\D/g, '');
  if (!cleanDigits) return '';
  const normalizedDigits =
    cleanDigits.length === 9 && /^(70|75|76|77|78)/.test(cleanDigits)
      ? `221${cleanDigits}`
      : cleanDigits;
  const text = `Bonjour ${res.customer?.name || ''}, concernant votre réservation ${res.reservationNumber} à l'Hôtel Le Pays (${formatShortDateFr(res.arrival)} au ${formatShortDateFr(res.departure)}) : `;
  return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(text)}`;
}

function getStatusMeta(status: ReservationStatus) {
  switch (status) {
    case 'confirmed':
      return {
        label: 'Confirmée',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />,
      };
    case 'cancelled':
      return {
        label: 'Annulée',
        cls: 'bg-red-50 text-red-800 border-red-200',
        icon: <Ban className="w-3.5 h-3.5 text-red-700 shrink-0" />,
      };
    case 'completed':
      return {
        label: 'Terminée',
        cls: 'bg-sky-50 text-sky-800 border-sky-200',
        icon: <ShieldCheck className="w-3.5 h-3.5 text-sky-700 shrink-0" />,
      };
    case 'pending':
    default:
      return {
        label: 'En attente',
        cls: 'bg-amber-50 text-amber-900 border-amber-200',
        icon: <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />,
      };
  }
}

function paymentLabel(paymentStatus?: PaymentStatus) {
  if (paymentStatus === 'paid') return 'Réglée';
  if (paymentStatus === 'partial') return 'Acompte réglé';
  return 'Non réglée';
}

function roomTypeLabel(type?: string): string {
  switch ((type || '').toLowerCase()) {
    case 'suite':
      return 'Suite';
    case 'familiale':
      return 'Familiale';
    case 'double':
      return 'Double';
    case 'simple':
    default:
      return 'Standard';
  }
}

function summarizeAccommodation(res: StoredReservation): string {
  const rooms = Object.values(res.rooms || {});
  const roomTypes =
    rooms.length > 0
      ? rooms
          .map(
            (r) =>
              `${roomTypeLabel(r.type)} (${r.clim === 'oui' || r.type === 'suite' ? 'Clim' : 'Vent.'})`
          )
          .join(', ')
      : `${res.numRooms || 1} chambre(s)`;
  return res.offer ? `${res.offer.title} · ${roomTypes}` : roomTypes;
}

function sourceLabel(source?: StoredReservation['source']): string | null {
  if (source === 'chatbot_link') return 'Chatbot';
  if (source === 'jotform_ai_agent') return 'Jotform AI';
  return null;
}

export default function ReservationsManager({ onNotify }: ReservationsManagerProps) {
  const [reservations, setReservations] = useState<StoredReservation[]>([]);
  const [stats, setStats] = useState<ReservationStats>({
    total: 0,
    pending: 0,
    confirmed: 0,
    cancelled: 0,
    completed: 0,
  });
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Pagination
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReservationStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<SortOption>('createdAt_desc');
  const [page, setPage] = useState(1);
  const pageSize = 12;
  const [totalCount, setTotalCount] = useState(0);

  // Sheets & Modals
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [opsSheetOpen, setOpsSheetOpen] = useState(false);

  const [selectedReservation, setSelectedReservation] = useState<StoredReservation | null>(null);
  const [selectedAuditLogs, setSelectedAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  const [editTarget, setEditTarget] = useState<StoredReservation | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);

  const [cancelTarget, setCancelTarget] = useState<StoredReservation | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StoredReservation | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // WhatsApp Webhook Info
  const [webhookInfo, setWebhookInfo] = useState<WebhookInfoState | null>(null);
  const [showVerifyToken, setShowVerifyToken] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Desktop Action Dropdown & Share PDF Modal
  const [openMenu, setOpenMenu] = useState<DesktopMenuPosition | null>(null);
  const [shareTarget, setShareTarget] = useState<StoredReservation | null>(null);
  const [shareVerificationUrl, setShareVerificationUrl] = useState<string>('');
  const [shareLoading, setShareLoading] = useState(false);
  const [sharePdfPending, setSharePdfPending] = useState(false);

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (dateFrom) count += 1;
    if (dateTo) count += 1;
    if (sort !== 'createdAt_desc') count += 1;
    return count;
  }, [dateFrom, dateTo, sort]);

  const buildQueryString = useCallback(
    (includePage = true) => {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (statusFilter !== 'all') sp.set('status', statusFilter);
      if (dateFrom) sp.set('from', dateFrom);
      if (dateTo) sp.set('to', dateTo);
      if (sort) sp.set('sort', sort);
      if (includePage) {
        sp.set('page', String(page));
        sp.set('pageSize', String(pageSize));
      }
      return sp.toString();
    },
    [q, statusFilter, dateFrom, dateTo, sort, page]
  );

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString(true);
      const res = await fetch(`/api/admin/reservations/?${qs}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        onNotify('error', data?.error || 'Impossible de charger les réservations.');
        return;
      }
      setReservations(Array.isArray(data.reservations) ? data.reservations : []);
      setTotalCount(Number(data.totalCount || 0));
      if (data.stats) setStats(data.stats);
      if (data.configStatus) setConfigStatus(data.configStatus);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
    } catch {
      onNotify('error', 'Erreur réseau lors du chargement des réservations.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, onNotify]);

  const fetchWebhookInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/whatsapp-webhook/', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setWebhookInfo({
          callbackUrl: data.callbackUrl || '',
          verifyToken: data.verifyToken || '',
          verifyTokenSource: data.verifyTokenSource || 'derived',
          appSecretConfigured: Boolean(data.appSecretConfigured),
          subscribedFields: Array.isArray(data.subscribedFields) ? data.subscribedFields : [],
          events: Array.isArray(data.events) ? data.events : [],
        });
      }
    } catch {
      // ignore webhook info fetch errors
    }
  }, []);

  const copyToClipboard = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 2000);
      onNotify('success', `${label} copié dans le presse-papiers.`);
    } catch {
      onNotify('error', 'Copie impossible depuis ce navigateur.');
    }
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void fetchReservations();
        void fetchWebhookInfo();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchReservations, fetchWebhookInfo]);

  useEffect(() => {
    if (!openMenu) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-reservation-menu]') ||
        target?.closest('[data-reservation-menu-trigger]')
      ) {
        return;
      }
      setOpenMenu(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target instanceof HTMLElement && target.closest('[data-reservation-menu]')) {
        return;
      }
      setOpenMenu(null);
    };

    const handleResize = () => {
      setOpenMenu(null);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [openMenu]);

  const toggleDesktopMenu = (
    resItem: StoredReservation,
    triggerEl: HTMLButtonElement
  ) => {
    if (openMenu?.reservationNumber === resItem.reservationNumber) {
      setOpenMenu(null);
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const right = Math.max(12, vw - rect.right);

    if (spaceBelow >= 300 || spaceBelow >= spaceAbove) {
      setOpenMenu({
        reservationNumber: resItem.reservationNumber,
        top: rect.bottom + 6,
        right,
        maxHeight: Math.min(460, Math.max(160, spaceBelow)),
      });
    } else {
      setOpenMenu({
        reservationNumber: resItem.reservationNumber,
        bottom: vh - rect.top + 6,
        right,
        maxHeight: Math.min(460, Math.max(160, spaceAbove)),
      });
    }
  };

  const openShareModal = async (resItem: StoredReservation) => {
    setShareTarget(resItem);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const fallbackUrl = `${origin}/verify-reservation/?ref=${encodeURIComponent(
      resItem.reservationNumber
    )}`;
    setShareVerificationUrl(fallbackUrl);
    setShareLoading(true);
    try {
      const r = await fetch(
        `/api/admin/reservations/${encodeURIComponent(resItem.reservationNumber)}/`,
        { credentials: 'include', cache: 'no-store' }
      );
      const data = await r.json();
      if (r.ok && typeof data?.verificationUrl === 'string' && data.verificationUrl) {
        setShareVerificationUrl(data.verificationUrl);
      }
    } catch {
      // keep fallback URL
    } finally {
      setShareLoading(false);
    }
  };

  const handleNativeSharePdf = async (resItem: StoredReservation) => {
    setSharePdfPending(true);
    try {
      const pdfUrl = `/api/admin/reservations/${encodeURIComponent(
        resItem.reservationNumber
      )}/pdf/`;
      const shareTitle = `Confirmation ${resItem.reservationNumber} — Hôtel Le Pays`;
      const shareText = `Réservation ${resItem.reservationNumber} (${resItem.customer?.name || 'Client'}) · ${formatShortDateFr(resItem.arrival)} → ${formatShortDateFr(resItem.departure)} · ${formatXof(resItem.total)}`;

      const response = await fetch(pdfUrl, { credentials: 'include', cache: 'no-store' });
      if (!response.ok) {
        throw new Error('PDF fetch failed');
      }
      const blob = await response.blob();
      const file = new File([blob], `confirmation-${resItem.reservationNumber}.pdf`, {
        type: 'application/pdf',
      });

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const navWithCanShare = navigator as Navigator & {
          canShare?: (data?: ShareData) => boolean;
        };
        if (navWithCanShare.canShare && navWithCanShare.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: shareTitle,
            text: shareText,
          });
          onNotify('success', 'Confirmation PDF partagée.');
          return;
        }
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareVerificationUrl,
        });
        onNotify('success', 'Lien officiel partagé.');
        return;
      }

      await copyToClipboard(shareVerificationUrl, 'share-url', 'Lien officiel');
      onNotify(
        'success',
        'Partage natif indisponible sur ce navigateur : lien officiel copié, utilisez WhatsApp, E-mail ou Télécharger ci-dessous.'
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      onNotify(
        'error',
        'Partage direct non supporté ici. Utilisez WhatsApp, E-mail ou Copie du lien.'
      );
    } finally {
      setSharePdfPending(false);
    }
  };

  const openDetails = async (resItem: StoredReservation) => {
    setSelectedReservation(resItem);
    setSelectedAuditLogs([]);
    setDetailLoading(true);
    try {
      const r = await fetch(
        `/api/admin/reservations/${encodeURIComponent(resItem.reservationNumber)}/`,
        { credentials: 'include', cache: 'no-store' }
      );
      const data = await r.json();
      if (r.ok && data?.reservation) {
        setSelectedReservation(data.reservation);
        setSelectedAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      }
    } catch {
      // keep initial item if refresh fails
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditor = (resItem: StoredReservation) => {
    const firstRoom = Object.values(resItem.rooms || {})[0];
    const rawType = (firstRoom?.type || 'double').toLowerCase();
    const roomType: RoomCategory =
      rawType === 'simple' ||
      rawType === 'double' ||
      rawType === 'familiale' ||
      rawType === 'suite'
        ? rawType
        : 'double';
    const roomClim: 'oui' | 'non' =
      roomType === 'suite' ? 'oui' : firstRoom?.clim === 'non' ? 'non' : 'oui';

    setEditTarget(resItem);
    setEditForm({
      name: resItem.customer?.name || '',
      phone: resItem.customer?.phone || '',
      email: resItem.customer?.email || '',
      arrival: toInputDate(resItem.arrival),
      departure: toInputDate(resItem.departure),
      guestsCount: resItem.guestsCount || firstRoom?.adults || 2,
      numRooms: resItem.numRooms || 1,
      roomType,
      roomClim,
      total: String(Math.round(resItem.total || 0)),
      paymentStatus: resItem.paymentStatus || 'unpaid',
      specialRequests: resItem.specialRequests || '',
      notePrivate: resItem.note_private || '',
    });
  };

  const editEstimatedTotal = useMemo(() => {
    if (!editForm) return 0;
    let nights = 1;
    if (editForm.arrival && editForm.departure) {
      const a = new Date(`${editForm.arrival}T14:00:00Z`).getTime();
      const d = new Date(`${editForm.departure}T11:00:00Z`).getTime();
      if (!Number.isNaN(a) && !Number.isNaN(d) && d > a) {
        nights = Math.max(1, Math.ceil((d - a) / 86400000));
      }
    }
    const perNight =
      editForm.roomType === 'suite'
        ? STANDARD_ROOM_RATES.suite
        : editForm.roomClim === 'oui'
          ? STANDARD_ROOM_RATES.clim
          : STANDARD_ROOM_RATES.vent;
    return perNight * Math.max(1, editForm.numRooms) * nights;
  }, [editForm]);

  const handlePatchAction = async (
    reservationNumber: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    const actionName = String(payload.action || 'update');
    setBusyKey(`${reservationNumber}:${actionName}`);
    try {
      const res = await fetch(
        `/api/admin/reservations/${encodeURIComponent(reservationNumber)}/`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        onNotify('error', data?.error || 'Action impossible.');
        return false;
      }
      onNotify('success', successMsg);
      if (selectedReservation?.reservationNumber === reservationNumber && data.reservation) {
        setSelectedReservation(data.reservation);
      }
      await fetchReservations();
      return true;
    } catch {
      onNotify('error', 'Erreur réseau pendant la mise à jour.');
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editForm) return;
    const ok = await handlePatchAction(
      editTarget.reservationNumber,
      {
        action: 'edit',
        customer: {
          name: editForm.name,
          phone: editForm.phone,
          email: editForm.email,
        },
        arrival: editForm.arrival ? `${editForm.arrival}T14:00:00Z` : undefined,
        departure: editForm.departure ? `${editForm.departure}T11:00:00Z` : undefined,
        guestsCount: Number(editForm.guestsCount) || 1,
        numRooms: Number(editForm.numRooms) || 1,
        roomType: editForm.roomType,
        roomClim: editForm.roomType === 'suite' ? 'oui' : editForm.roomClim,
        total: Number(editForm.total) || 0,
        paymentStatus: editForm.paymentStatus,
        specialRequests: editForm.specialRequests,
        note_private: editForm.notePrivate,
      },
      `Réservation ${editTarget.reservationNumber} modifiée.`
    );
    if (ok) {
      setEditTarget(null);
      setEditForm(null);
    }
  };

  const handleSendPdfOrWhatsApp = async (
    resItem: StoredReservation,
    channel: 'email' | 'whatsapp'
  ): Promise<boolean> => {
    const clientEmail = (resItem.customer?.email || '').trim();
    if (channel === 'email' && !clientEmail) {
      onNotify(
        'error',
        "Aucune adresse e-mail n'est enregistrée pour ce client. Ajoutez son e-mail via Modifier avant d'envoyer."
      );
      return false;
    }

    setBusyKey(`${resItem.reservationNumber}:${channel}`);
    try {
      const res = await fetch(
        `/api/admin/reservations/${encodeURIComponent(resItem.reservationNumber)}/send-pdf/`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        onNotify(
          'error',
          data?.error ||
            (channel === 'whatsapp'
              ? 'Envoi WhatsApp non confirmé.'
              : "Échec de l'envoi du PDF par e-mail.")
        );
        if (
          data?.reservation &&
          selectedReservation?.reservationNumber === resItem.reservationNumber
        ) {
          setSelectedReservation(data.reservation);
        }
        return false;
      }
      if (channel === 'email') {
        const mode = data?.result?.mode;
        if (mode === 'outbox') {
          onNotify(
            'success',
            `Document PDF préparé pour ${clientEmail} (enregistré dans la boîte d'envoi locale : configurez SMTP ou Resend pour l'envoi réel).`
          );
        } else {
          onNotify('success', `Document PDF envoyé par e-mail à ${clientEmail}.`);
        }
      } else {
        onNotify('success', 'Confirmation envoyée via WhatsApp Cloud API.');
      }
      if (data.reservation && selectedReservation?.reservationNumber === resItem.reservationNumber) {
        setSelectedReservation(data.reservation);
      }
      if (data.reservation && shareTarget?.reservationNumber === resItem.reservationNumber) {
        setShareTarget(data.reservation);
      }
      await fetchReservations();
      return true;
    } catch {
      onNotify('error', "Erreur réseau lors de l'envoi.");
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const ref = deleteTarget.reservationNumber;
    setBusyKey(`${ref}:delete`);
    try {
      const res = await fetch(`/api/admin/reservations/${encodeURIComponent(ref)}/`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        onNotify('error', data?.error || 'Impossible de supprimer cette réservation.');
        return;
      }
      onNotify('success', `Réservation ${ref} supprimée.`);
      setDeleteTarget(null);
      if (selectedReservation?.reservationNumber === ref) {
        setSelectedReservation(null);
      }
      await fetchReservations();
    } catch {
      onNotify('error', 'Erreur réseau lors de la suppression.');
    } finally {
      setBusyKey(null);
    }
  };

  const resetAllFilters = () => {
    setQ('');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
    setSort('createdAt_desc');
    setPage(1);
  };

  const applyDatePreset = (daysForward: number) => {
    const now = new Date();
    const start = now.toISOString().slice(0, 10);
    const end = new Date(now.getTime() + daysForward * 86400000).toISOString().slice(0, 10);
    setDateFrom(start);
    setDateTo(end);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const csvExportUrl = `/api/admin/reservations/?${buildQueryString(false)}&format=csv`;

  const statusTabs: Array<{ key: 'all' | ReservationStatus; label: string; count: number }> = [
    { key: 'all', label: 'Toutes', count: stats.total },
    { key: 'pending', label: 'En attente', count: stats.pending },
    { key: 'confirmed', label: 'Confirmées', count: stats.confirmed },
    { key: 'completed', label: 'Terminées', count: stats.completed },
    { key: 'cancelled', label: 'Annulées', count: stats.cancelled },
  ];

  return (
    <div className="space-y-5 lg:space-y-6 box-border">
      {/* KPI Interactive Bar (tap to filter) */}
      <section aria-label="Indicateurs de réservations">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5 lg:gap-4 box-border">
          {[
            {
              key: 'pending' as const,
              label: 'À confirmer',
              caption: 'En attente de validation',
              value: stats.pending,
              tone: 'text-[#8F6516]',
              iconBg: 'bg-[#FBF5E8] text-[#8F6516] border-[#EADAB5]',
              activeTone: 'border-[#8F6516] bg-[#FCF9F3] ring-1 ring-[#8F6516]/25',
              icon: <Clock className="w-4 h-4" />,
            },
            {
              key: 'confirmed' as const,
              label: 'Confirmées',
              caption: 'Séjours validés',
              value: stats.confirmed,
              tone: 'text-emerald-800',
              iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
              activeTone: 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-300',
              icon: <CheckCircle2 className="w-4 h-4" />,
            },
            {
              key: 'completed' as const,
              label: 'Terminées',
              caption: 'Séjours clôturés',
              value: stats.completed,
              tone: 'text-sky-800',
              iconBg: 'bg-sky-50 text-sky-700 border-sky-200/80',
              activeTone: 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-300',
              icon: <ShieldCheck className="w-4 h-4" />,
            },
            {
              key: 'cancelled' as const,
              label: 'Annulées',
              caption: 'Dossiers annulés',
              value: stats.cancelled,
              tone: 'text-[#7A1C1C]',
              iconBg: 'bg-[#FDF2F2] text-[#7A1C1C] border-[#F2CACA]',
              activeTone: 'border-[#7A1C1C] bg-[#FDF5F5] ring-1 ring-[#7A1C1C]/25',
              icon: <Ban className="w-4 h-4" />,
            },
            {
              key: 'all' as const,
              label: 'Total séjours',
              caption: 'Toutes les demandes',
              value: stats.total,
              tone: 'text-[#1C1714]',
              iconBg: 'bg-[#F9F3E6] text-[#8F6516] border-[#E7D5B3]',
              activeTone: 'border-[#8F6516] bg-[#FCF9F3] ring-1 ring-[#8F6516]/30',
              icon: <CalendarCheck className="w-4 h-4" />,
            },
          ].map((card, idx) => {
            const active = statusFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => {
                  setStatusFilter(card.key);
                  setPage(1);
                }}
                className={`w-full min-w-0 box-border text-left rounded-2xl border px-4 py-3.5 lg:px-5 lg:py-4 min-h-[88px] transition-all cursor-pointer shadow-[0_1px_4px_rgba(28,23,20,0.04)] ${
                  idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                } ${
                  active
                    ? card.activeTone
                    : 'bg-white border-[#E7E1D7] hover:border-[#CFC4B2] hover:shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-xs font-semibold text-[#5E544B] truncate">
                    {card.label}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    {card.icon}
                  </span>
                </div>
                <div
                  className={`text-2xl lg:text-[28px] leading-tight font-bold mt-2 tabular-nums font-dsb-mono ${card.tone}`}
                >
                  {card.value}
                </div>
                <div className="hidden sm:block text-[11px] text-[#7A6F64] mt-1 truncate">
                  {card.caption}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Search, Segmented Status Tabs & Operational Actions */}
      <section className="rounded-2xl bg-white border border-[#E7E1D7] p-4 lg:p-5 space-y-4 shadow-[0_1px_6px_rgba(28,23,20,0.04)] box-border">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input (explicit >= 38px left padding so loupe never overlaps placeholder) */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-[#877B6F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher par client, téléphone, e-mail ou référence..."
              className="w-full min-h-[44px] rounded-xl bg-[#FAF8F5] border border-[#DED8CE] text-[#1C1714] placeholder-[#8E8276] pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:bg-white focus:border-[#8F6516] focus:ring-2 focus:ring-[#8F6516]/15 transition-colors box-border"
            />
            {q && (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setPage(1);
                }}
                aria-label="Effacer la recherche"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[#6B6056] hover:text-[#1C1714] bg-transparent border-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Toolbar Buttons (flex-wrap prevents any clipping at 1280px+) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setFiltersSheetOpen(true)}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeAdvancedFilterCount > 0
                  ? 'bg-[#7A1C1C] text-white border-[#7A1C1C]'
                  : 'bg-[#FAF8F5] text-[#3A332C] border-[#DED8CE] hover:bg-[#F2ECE1]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>
                Filtres{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={fetchReservations}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#8F6516] hover:bg-[#775310] disabled:opacity-55 text-white text-xs font-semibold border border-[#8F6516] whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>

            <a
              href={csvExportUrl}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF8F5] text-[#3A332C] text-xs font-semibold no-underline whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-4 h-4 text-[#6B6056] shrink-0" />
              <span className="hidden sm:inline">Export CSV</span>
              <span className="sm:hidden">CSV</span>
            </a>

            <button
              type="button"
              onClick={() => setOpsSheetOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF8F5] text-[#3A332C] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Radio className="w-4 h-4 text-[#8F6516] shrink-0" />
              <span>Canaux &amp; Journal</span>
            </button>
          </div>
        </div>

        {/* Status Tabs + Desktop Active Filter Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0EAE0]">
          <div className="flex flex-wrap items-center gap-2">
            {statusTabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-2 ${
                    active
                      ? 'bg-[#7A1C1C] text-white border-[#7A1C1C] shadow-xs'
                      : 'bg-[#FAF8F5] text-[#4A4037] border-[#E7E1D7] hover:bg-[#F2ECE1] hover:text-[#1C1714]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-dsb-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[#6B6056]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {(q || statusFilter !== 'all' || activeAdvancedFilterCount > 0) && (
            <div className="flex items-center gap-3 text-xs text-[#6B6056] ml-auto">
              <span className="font-dsb-mono tabular-nums">
                {totalCount} résultat(s)
                {dateFrom ? ` · Du ${formatShortDateFr(dateFrom)}` : ''}
                {dateTo ? ` au ${formatShortDateFr(dateTo)}` : ''}
              </span>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A1C1C] hover:underline bg-transparent border-0 p-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* MOBILE APP CARD LIST (< md) */}
      <section aria-label="Liste des réservations mobile" className="md:hidden space-y-3">
        {loading && reservations.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3 animate-pulse"
              >
                <div className="flex justify-between items-center">
                  <div className="h-4 w-36 bg-[#EDE9E0] rounded" />
                  <div className="h-5 w-20 bg-[#EDE9E0] rounded-lg" />
                </div>
                <div className="h-3 w-48 bg-[#F4F1EA] rounded" />
                <div className="h-14 w-full bg-[#F7F6F3] rounded-xl" />
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-11 bg-[#F4F1EA] rounded-xl" />
                  <div className="h-11 bg-[#F4F1EA] rounded-xl" />
                  <div className="h-11 bg-[#F4F1EA] rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : reservations.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E6E2DA] px-5 py-10 text-center space-y-3">
            <Calendar className="w-8 h-8 text-[#9A6B1E] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#1C1714] m-0">
                Aucune réservation trouvée
              </p>
              <p className="text-xs text-[#6B6056] m-0">
                Ajustez votre recherche ou vos filtres pour afficher d&apos;autres demandes.
              </p>
            </div>
            {(q || statusFilter !== 'all' || activeAdvancedFilterCount > 0) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-[#1F1915] text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          reservations.map((item) => {
            const st = getStatusMeta(item.status);
            const telHref = sanitizePhoneHref(item.customer?.phone);
            const waHref = buildWhatsAppDirectUrl(item);
            const channel = sourceLabel(item.source);

            return (
              <article
                key={item.reservationNumber}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3"
              >
                {/* Header Row: Tap to inspect full sheet */}
                <button
                  type="button"
                  onClick={() => openDetails(item)}
                  className="w-full text-left bg-transparent border-0 p-0 cursor-pointer block"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-semibold text-[#1C1714] truncate m-0">
                        {item.customer?.name || 'Client sans nom'}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#6B6056]">
                        <span className="font-dsb-mono font-medium text-[#9A6B1E]">
                          {item.reservationNumber}
                        </span>
                        {channel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{channel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDateFr(item.createdAt)}</span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 ${st.cls}`}
                    >
                      {st.icon}
                      <span>{st.label}</span>
                    </span>
                  </div>
                </button>

                {/* Essential Stay & Amount Summary Surface */}
                <div
                  onClick={() => openDetails(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void openDetails(item);
                    }
                  }}
                  className="rounded-xl bg-[#F7F6F3] px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-[#1C1714] tabular-nums">
                      {formatShortDateFr(item.arrival)} → {formatShortDateFr(item.departure)}
                    </div>
                    <div className="text-xs text-[#5E544B] truncate">
                      {item.nights} nuit{item.nights > 1 ? 's' : ''} · {item.numRooms} ch.
                      {item.guestsCount ? ` · ${item.guestsCount} pers.` : ''}
                    </div>
                    <div className="text-[11px] text-[#7A6F64] truncate">
                      {summarizeAccommodation(item)}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="text-sm font-bold text-[#1C1714] font-dsb-mono tabular-nums">
                      {formatXof(item.total)}
                    </div>
                    <div className="text-[11px] font-medium text-[#6B6056]">
                      {paymentLabel(item.paymentStatus)}
                    </div>
                  </div>
                </div>

                {item.specialRequests && (
                  <p className="text-xs text-[#5E544B] m-0 line-clamp-2 leading-relaxed">
                    Note client : {item.specialRequests}
                  </p>
                )}

                {/* Direct Contact + Primary Workflow Actions (Thumb-friendly >=44px) */}
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {item.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyKey === `${item.reservationNumber}:validate`}
                      onClick={() =>
                        handlePatchAction(
                          item.reservationNumber,
                          { action: 'validate' },
                          `Réservation ${item.reservationNumber} confirmée.`
                        )
                      }
                      className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {busyKey === `${item.reservationNumber}:validate` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Confirmer</span>
                    </button>
                  )}

                  {item.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={busyKey === `${item.reservationNumber}:complete`}
                      onClick={() =>
                        handlePatchAction(
                          item.reservationNumber,
                          { action: 'complete' },
                          `Séjour ${item.reservationNumber} marqué terminé.`
                        )
                      }
                      className="flex-1 min-w-[120px] min-h-[44px] px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {busyKey === `${item.reservationNumber}:complete` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      <span>Terminer</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditor(item)}
                    className="min-h-[44px] px-3 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#9A6B1E]" />
                    <span>Modifier</span>
                  </button>

                  {item.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTarget(item);
                        setCancelReason('');
                      }}
                      className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-800 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Annuler</span>
                    </button>
                  )}

                  {telHref && (
                    <a
                      href={`tel:${telHref}`}
                      aria-label={`Appeler ${item.customer?.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] inline-flex items-center justify-center no-underline transition-colors"
                    >
                      <Phone className="w-4 h-4 text-[#6B6056]" />
                    </a>
                  )}

                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Contacter ${item.customer?.name} sur WhatsApp`}
                      className="min-w-[44px] min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center justify-center no-underline transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => openDetails(item)}
                    aria-label="Ouvrir la fiche complète"
                    className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#1F1915] hover:bg-[#3A3029] text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1 ml-auto transition-colors"
                  >
                    <span>Fiche</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* DESKTOP ERGONOMIC PMS DATA TABLE (>= md) */}
      <section
        aria-label="Tableau des réservations"
        className="hidden md:block rounded-2xl bg-white border border-[#E7E1D7] overflow-hidden shadow-[0_2px_14px_-6px_rgba(28,23,20,0.07)] box-border"
      >
        <div className="px-5 lg:px-6 py-4 border-b border-[#EFEAE0] bg-[#FCFBF8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-dsb-serif text-[17px] lg:text-[18px] leading-tight font-semibold text-[#1C1714] m-0">
              Registre des réservations
            </h2>
            <span className="font-dsb-mono tabular-nums text-[11px] font-medium px-2.5 py-0.5 rounded-lg bg-[#F5F1E8] border border-[#E7E1D7] text-[#5E544B] whitespace-nowrap">
              {totalCount} dossier{totalCount > 1 ? 's' : ''}
            </span>
          </div>
          <span className="text-xs text-[#7A6F64]">
            Cliquez sur une référence ou un client pour ouvrir la fiche détaillée
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full md:min-w-[880px] lg:min-w-0 text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#FAF8F4] border-b border-[#E7E1D7] text-[#5E544B] text-[11px] font-semibold uppercase tracking-[0.04em]">
                <th className="py-3.5 pl-5 xl:pl-6 pr-2.5 xl:pr-3 whitespace-nowrap">Référence</th>
                <th className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">Client</th>
                <th className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">Téléphone &amp; E-mail</th>
                <th className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">Séjour &amp; Hébergement</th>
                <th className="py-3.5 px-2 xl:px-3 text-center whitespace-nowrap">Nuits</th>
                <th className="py-3.5 px-2.5 xl:px-3 text-right whitespace-nowrap">Montant &amp; Règlement</th>
                <th className="py-3.5 px-2.5 xl:px-3 whitespace-nowrap">Statut</th>
                <th className="py-3.5 pl-2.5 xl:pl-3 pr-5 xl:pr-6 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {loading && reservations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[#6B6056] text-sm">
                    <Loader2 className="w-5 h-5 animate-spin inline-block mr-2 text-[#8F6516]" />
                    Chargement des réservations...
                  </td>
                </tr>
              ) : reservations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[#6B6056] text-sm">
                    Aucune réservation trouvée pour ces critères.
                  </td>
                </tr>
              ) : (
                reservations.map((item) => {
                  const st = getStatusMeta(item.status);
                  const channel = sourceLabel(item.source);
                  const isRowBusy = Boolean(
                    busyKey && busyKey.startsWith(`${item.reservationNumber}:`)
                  );
                  const isMenuOpen = openMenu?.reservationNumber === item.reservationNumber;
                  const customerEmail = (item.customer?.email || '').trim();

                  return (
                    <tr
                      key={item.reservationNumber}
                      className={`transition-colors group ${
                        isMenuOpen ? 'bg-[#FCF7ED]' : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <td className="py-4 pl-5 xl:pl-6 pr-2.5 xl:pr-3 whitespace-nowrap align-middle">
                        <button
                          type="button"
                          onClick={() => openDetails(item)}
                          className="font-dsb-mono text-[13px] font-bold text-[#8F6516] hover:text-[#7A1C1C] hover:underline bg-transparent border-0 p-0 cursor-pointer text-left block whitespace-nowrap"
                        >
                          {item.reservationNumber}
                        </button>
                        <div className="text-[11px] text-[#7A6F64] mt-1 whitespace-nowrap">
                          {formatShortDateFr(item.createdAt)}
                          {channel ? ` · ${channel}` : ''}
                        </div>
                      </td>

                      <td className="py-4 px-2.5 xl:px-3 align-middle max-w-[140px] xl:max-w-[175px]">
                        <button
                          type="button"
                          onClick={() => openDetails(item)}
                          className="text-[13px] font-semibold text-[#1C1714] hover:text-[#7A1C1C] truncate max-w-full block bg-transparent border-0 p-0 cursor-pointer text-left transition-colors"
                        >
                          {item.customer?.name || '—'}
                        </button>
                        <div className="text-[11px] text-[#7A6F64] mt-1 truncate">
                          {item.numRooms || 1} chambre{(item.numRooms || 1) > 1 ? 's' : ''}
                          {item.guestsCount ? ` · ${item.guestsCount} pers.` : ''}
                        </div>
                      </td>

                      <td className="py-4 px-2.5 xl:px-3 align-middle max-w-[175px] xl:max-w-[215px]">
                        <div className="flex items-center gap-1.5 text-xs text-[#1C1714] font-dsb-mono whitespace-nowrap">
                          <Phone className="w-3.5 h-3.5 text-[#8F6516] shrink-0" />
                          <span>{item.customer?.phone || '—'}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs mt-1 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-[#877B6F] shrink-0" />
                          {customerEmail ? (
                            <span
                              title={customerEmail}
                              className="text-[#5E544B] truncate"
                            >
                              {customerEmail}
                            </span>
                          ) : (
                            <span className="text-[#9B9186] italic">Non renseigné</span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-2.5 xl:px-3 align-middle max-w-[195px] xl:max-w-[250px]">
                        <div className="text-[13px] font-semibold text-[#1C1714] tabular-nums whitespace-nowrap">
                          {formatShortDateFr(item.arrival)} → {formatShortDateFr(item.departure)}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#5E544B] mt-1 min-w-0">
                          <BedDouble className="w-3.5 h-3.5 text-[#877B6F] shrink-0" />
                          <span
                            title={summarizeAccommodation(item)}
                            className="truncate"
                          >
                            {summarizeAccommodation(item)}
                          </span>
                        </div>
                        {item.specialRequests && (
                          <div
                            title={item.specialRequests}
                            className="text-[11px] text-[#7A6F64] mt-0.5 truncate"
                          >
                            Note : {item.specialRequests}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-2 xl:px-3 text-center whitespace-nowrap align-middle">
                        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-[#F7F3EA] border border-[#E7E1D7] font-dsb-mono text-xs font-semibold text-[#1C1714] tabular-nums">
                          {item.nights} nuit{item.nights > 1 ? 's' : ''}
                        </span>
                      </td>

                      <td className="py-4 px-2.5 xl:px-3 text-right whitespace-nowrap align-middle">
                        <div className="text-[13px] font-dsb-mono tabular-nums font-bold text-[#1C1714]">
                          {formatXof(item.total)}
                        </div>
                        <div
                          className={`inline-flex items-center justify-end gap-1.5 text-[11px] font-medium mt-1 ${
                            item.paymentStatus === 'paid'
                              ? 'text-emerald-700'
                              : item.paymentStatus === 'partial'
                                ? 'text-[#8F6516]'
                                : 'text-[#7A6F64]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.paymentStatus === 'paid'
                                ? 'bg-emerald-600'
                                : item.paymentStatus === 'partial'
                                  ? 'bg-[#8F6516]'
                                  : 'bg-[#A69C8E]'
                            }`}
                          />
                          <span>{paymentLabel(item.paymentStatus)}</span>
                        </div>
                      </td>

                      <td className="py-4 px-2.5 xl:px-3 whitespace-nowrap align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${st.cls}`}
                        >
                          {st.icon}
                          <span>{st.label}</span>
                        </span>
                      </td>

                      <td className="py-4 pl-2.5 xl:pl-3 pr-5 xl:pr-6 text-right whitespace-nowrap align-middle">
                        <button
                          type="button"
                          data-reservation-menu-trigger="true"
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          onClick={(e) => toggleDesktopMenu(item, e.currentTarget)}
                          className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-2xs ${
                            isMenuOpen
                              ? 'bg-[#7A1C1C] text-white border-[#7A1C1C]'
                              : 'bg-white hover:bg-[#FAF8F5] text-[#1C1714] border-[#DED8CE] hover:border-[#8F6516]'
                          }`}
                        >
                          {isRowBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <span>Actions</span>
                          )}
                          <ChevronDown
                            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                              isMenuOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pagination Bar (shared mobile + desktop) */}
      <div className="rounded-2xl bg-white border border-[#E7E1D7] px-5 lg:px-6 py-3.5 flex items-center justify-between gap-3 text-xs text-[#6B6056] box-border">
        <span className="font-dsb-mono tabular-nums">
          {totalCount} rés. · Page {page}/{totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[40px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-[#1C1714] cursor-pointer font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Précédent
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[40px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF8F5] disabled:opacity-40 text-[#1C1714] cursor-pointer font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Suivant
          </button>
        </div>
      </div>

      {/* SHEET 1: ADVANCED FILTERS & SORTING (Bottom Sheet on mobile) */}
      {filtersSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setFiltersSheetOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[88dvh] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#1C1714] m-0">
                Filtres &amp; Tri des séjours
              </h3>
              <button
                type="button"
                onClick={() => setFiltersSheetOpen(false)}
                aria-label="Fermer les filtres"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A4037] mb-1.5">
                  Ordre d&apos;affichage
                </label>
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as SortOption);
                    setPage(1);
                  }}
                  className={fieldClass}
                >
                  <option value="createdAt_desc">Demandes les plus récentes</option>
                  <option value="createdAt_asc">Demandes les plus anciennes</option>
                  <option value="arrival_asc">Prochaines arrivées</option>
                  <option value="arrival_desc">Arrivées les plus lointaines</option>
                  <option value="total_desc">Montant décroissant</option>
                </select>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#4A4037]">
                  Raccourcis de dates d&apos;arrivée
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "Aujourd'hui", days: 0 },
                    { label: '7 prochains jours', days: 7 },
                    { label: '30 prochains jours', days: 30 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyDatePreset(preset.days)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-xs font-medium text-[#1C1714] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4037] mb-1.5">
                    Du (arrivée)
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setPage(1);
                    }}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4037] mb-1.5">
                    Au (arrivée)
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setPage(1);
                    }}
                    className={fieldClass}
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setFiltersSheetOpen(false);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-semibold cursor-pointer"
              >
                Réinitialiser
              </button>
              <button
                type="button"
                onClick={() => setFiltersSheetOpen(false)}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1F1915] hover:bg-[#3A3029] text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Appliquer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 2: RESERVATION FULL DETAIL SHEET (Mobile Bottom Sheet / Desktop Modal) */}
      {selectedReservation && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setSelectedReservation(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[92dvh] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />

            {/* Sheet Header */}
            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-semibold text-[#1C1714] m-0 truncate">
                    {selectedReservation.customer?.name || 'Client'}
                  </h3>
                  {(() => {
                    const st = getStatusMeta(selectedReservation.status);
                    return (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${st.cls}`}
                      >
                        {st.icon}
                        <span>{st.label}</span>
                      </span>
                    );
                  })()}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6B6056]">
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        selectedReservation.reservationNumber,
                        'ref',
                        'Numéro de réservation'
                      )
                    }
                    className="inline-flex items-center gap-1 font-dsb-mono font-semibold text-[#9A6B1E] bg-transparent border-0 p-0 cursor-pointer"
                  >
                    <span>{selectedReservation.reservationNumber}</span>
                    {copiedField === 'ref' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-75" />
                    )}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>Créée le {formatDateTimeFr(selectedReservation.createdAt)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReservation(null)}
                aria-label="Fermer la fiche"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sheet Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F7F6F3]">
              {/* Direct Contact Quick Strip */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#9A6B1E]">Coordonnées client</span>
                  {sourceLabel(selectedReservation.source) && (
                    <span className="text-xs text-[#6B6056]">
                      Source : {sourceLabel(selectedReservation.source)}
                    </span>
                  )}
                </div>

                <div className="space-y-1 text-sm text-[#1C1714]">
                  <div className="font-semibold">{selectedReservation.customer?.name || '—'}</div>
                  <div className="text-xs text-[#5E544B] flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-dsb-mono">{selectedReservation.customer?.phone || '—'}</span>
                    {selectedReservation.customer?.email && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedReservation.customer.email}</span>
                      </>
                    )}
                  </div>
                </div>

                {(sanitizePhoneHref(selectedReservation.customer?.phone) ||
                  buildWhatsAppDirectUrl(selectedReservation)) && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {sanitizePhoneHref(selectedReservation.customer?.phone) && (
                      <a
                        href={`tel:${sanitizePhoneHref(selectedReservation.customer?.phone)}`}
                        className="min-h-[44px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-[#1C1714] text-xs font-semibold no-underline inline-flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-4 h-4 text-[#9A6B1E]" />
                        <span>Appeler</span>
                      </a>
                    )}
                    {buildWhatsAppDirectUrl(selectedReservation) && (
                      <a
                        href={buildWhatsAppDirectUrl(selectedReservation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold no-underline inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Stay & Financial Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2">
                  <div className="text-xs font-semibold text-[#9A6B1E] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Détails du séjour</span>
                  </div>
                  <div className="space-y-1 text-xs text-[#3A332C]">
                    <div>
                      Arrivée :{' '}
                      <strong className="text-[#1C1714]">
                        {formatDateTimeFr(selectedReservation.arrival)}
                      </strong>
                    </div>
                    <div>
                      Départ :{' '}
                      <strong className="text-[#1C1714]">
                        {formatDateTimeFr(selectedReservation.departure)}
                      </strong>
                    </div>
                    <div>
                      Durée :{' '}
                      <strong className="font-dsb-mono tabular-nums">
                        {selectedReservation.nights} nuit(s)
                      </strong>{' '}
                      · {selectedReservation.numRooms} chambre(s)
                      {selectedReservation.guestsCount
                        ? ` · ${selectedReservation.guestsCount} personne(s)`
                        : ''}
                    </div>
                    <div className="pt-1 text-[#5E544B]">
                      {summarizeAccommodation(selectedReservation)}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-[#9A6B1E] flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Montant &amp; Règlement</span>
                  </div>
                  <div className="text-xl font-bold text-[#1C1714] font-dsb-mono tabular-nums">
                    {formatXof(selectedReservation.total)}
                  </div>
                  {selectedReservation.appliedPromotion && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-950 space-y-0.5">
                      <div className="font-semibold">
                        Promotion : {selectedReservation.appliedPromotion.title}
                        {selectedReservation.appliedPromotion.promoCode
                          ? ` (${selectedReservation.appliedPromotion.promoCode})`
                          : ''}
                      </div>
                      <div className="text-[11px] font-dsb-mono tabular-nums">
                        Remise : -{formatXof(selectedReservation.appliedPromotion.discountAmountXof)}
                        {selectedReservation.subtotalBeforeDiscount
                          ? ` · Avant remise : ${formatXof(selectedReservation.subtotalBeforeDiscount)}`
                          : ''}
                      </div>
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] font-medium text-[#6B6056] mb-1">
                      Statut de paiement
                    </label>
                    <select
                      aria-label="Statut de paiement"
                      value={selectedReservation.paymentStatus || 'unpaid'}
                      onChange={(e) =>
                        handlePatchAction(
                          selectedReservation.reservationNumber,
                          {
                            action: 'updatePayment',
                            paymentStatus: e.target.value as PaymentStatus,
                          },
                          'Statut de paiement mis à jour.'
                        )
                      }
                      className={fieldClass}
                    >
                      <option value="unpaid">Non réglée</option>
                      <option value="partial">Acompte réglé</option>
                      <option value="paid">Réglée intégralement</option>
                    </select>
                  </div>
                </div>
              </div>

              {selectedReservation.cancellationReason && (
                <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-900">
                  <strong>Motif d&apos;annulation :</strong>{' '}
                  {selectedReservation.cancellationReason}
                </div>
              )}

              {(selectedReservation.specialRequests || selectedReservation.note_private) && (
                <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2 text-xs">
                  {selectedReservation.specialRequests && (
                    <div>
                      <span className="font-semibold text-[#9A6B1E] block mb-0.5">
                        Demandes particulières du client
                      </span>
                      <p className="text-[#3A332C] m-0 whitespace-pre-line">
                        {selectedReservation.specialRequests}
                      </p>
                    </div>
                  )}
                  {selectedReservation.note_private && (
                    <div className="pt-2 border-t border-[#F0ECE4]">
                      <span className="font-semibold text-[#4A4037] block mb-0.5">
                        Note interne réception
                      </span>
                      <p className="text-[#5E544B] m-0 whitespace-pre-line">
                        {selectedReservation.note_private}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Document & Notification Actions */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#9A6B1E]">
                  Documents &amp; Notifications officielles
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <a
                    href={`/api/admin/reservations/${encodeURIComponent(
                      selectedReservation.reservationNumber
                    )}/pdf/`}
                    className="min-h-[44px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-[#1C1714] text-xs font-semibold no-underline inline-flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-4 h-4 text-[#9A6B1E]" />
                    <span>Télécharger PDF</span>
                  </a>

                  <button
                    type="button"
                    disabled={
                      !selectedReservation.customer?.email?.trim() ||
                      busyKey === `${selectedReservation.reservationNumber}:email`
                    }
                    title={
                      selectedReservation.customer?.email?.trim()
                        ? `Envoyer le document PDF en 1 clic à ${selectedReservation.customer.email}`
                        : "Aucune adresse e-mail client enregistrée"
                    }
                    onClick={() => handleSendPdfOrWhatsApp(selectedReservation, 'email')}
                    className="min-h-[44px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] disabled:opacity-40 text-blue-800 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    {busyKey === `${selectedReservation.reservationNumber}:email` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>Envoyer PDF E-mail</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      (selectedReservation.status !== 'confirmed' &&
                        selectedReservation.status !== 'completed') ||
                      busyKey === `${selectedReservation.reservationNumber}:whatsapp`
                    }
                    onClick={() => handleSendPdfOrWhatsApp(selectedReservation, 'whatsapp')}
                    className="min-h-[44px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] disabled:opacity-40 text-emerald-800 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp API</span>
                  </button>
                </div>
              </div>

              {/* Reservation Audit Timeline */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#9A6B1E]">
                  <span className="inline-flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    <span>Historique de cette réservation</span>
                  </span>
                  {detailLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </div>
                {selectedAuditLogs.length === 0 ? (
                  <p className="text-xs text-[#7A6F64] m-0">
                    {detailLoading
                      ? 'Chargement de l’historique...'
                      : 'Aucune opération enregistrée.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap justify-between gap-2 text-xs py-2 px-3 rounded-xl bg-[#FAF9F6]"
                      >
                        <span className="text-[#1C1714]">{log.details || log.action}</span>
                        <span className="text-[#7A6F64] font-dsb-mono text-[11px]">
                          {formatDateTimeFr(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Bottom Workflow Actions */}
            <div className="px-4 sm:px-5 py-3 pb-safe border-t border-[#ECE8E0] bg-white flex flex-wrap items-center gap-2">
              {selectedReservation.status === 'pending' && (
                <button
                  type="button"
                  disabled={busyKey === `${selectedReservation.reservationNumber}:validate`}
                  onClick={() =>
                    handlePatchAction(
                      selectedReservation.reservationNumber,
                      { action: 'validate' },
                      `Réservation ${selectedReservation.reservationNumber} confirmée.`
                    )
                  }
                  className="flex-1 min-w-[130px] min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirmer</span>
                </button>
              )}

              {selectedReservation.status === 'confirmed' && (
                <button
                  type="button"
                  disabled={busyKey === `${selectedReservation.reservationNumber}:complete`}
                  onClick={() =>
                    handlePatchAction(
                      selectedReservation.reservationNumber,
                      { action: 'complete' },
                      `Réservation ${selectedReservation.reservationNumber} marquée terminée.`
                    )
                  }
                  className="flex-1 min-w-[130px] min-h-[44px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Marquer terminée</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = selectedReservation;
                  setSelectedReservation(null);
                  openEditor(target);
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5 text-[#9A6B1E]" />
                <span>Modifier</span>
              </button>

              {selectedReservation.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelTarget(selectedReservation);
                    setCancelReason('');
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Annuler</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteTarget(selectedReservation)}
                aria-label="Supprimer définitivement"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer inline-flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 3: EDIT RESERVATION BOTTOM SHEET */}
      {editTarget && editForm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => {
              setEditTarget(null);
              setEditForm(null);
            }}
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveEdit}
            className="relative z-10 w-full md:max-w-2xl bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[92dvh] overflow-hidden shadow-2xl dsb-sheet-enter"
          >
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />

            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#1C1714] m-0">
                  Modifier la réservation
                </h3>
                <p className="text-xs text-[#6B6056] font-dsb-mono m-0">
                  {editTarget.reservationNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setEditForm(null);
                }}
                aria-label="Fermer l'édition"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F7F6F3]">
              {/* Client */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3">
                <div className="text-xs font-semibold text-[#9A6B1E]">Client</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Nom complet
                    </label>
                    <input
                      type="text"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      E-mail
                    </label>
                    <input
                      type="email"
                      inputMode="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                </div>
              </div>

              {/* Stay & Rooms */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3">
                <div className="text-xs font-semibold text-[#9A6B1E]">Séjour &amp; Chambres</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Arrivée
                    </label>
                    <input
                      type="date"
                      required
                      value={editForm.arrival}
                      onChange={(e) => setEditForm({ ...editForm, arrival: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Départ
                    </label>
                    <input
                      type="date"
                      required
                      value={editForm.departure}
                      onChange={(e) => setEditForm({ ...editForm, departure: e.target.value })}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Personnes
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={80}
                      inputMode="numeric"
                      value={editForm.guestsCount}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          guestsCount: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Chambres
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      inputMode="numeric"
                      value={editForm.numRooms}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          numRooms: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                        })
                      }
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Catégorie
                    </label>
                    <select
                      value={editForm.roomType}
                      onChange={(e) => {
                        const nextType = e.target.value as RoomCategory;
                        setEditForm({
                          ...editForm,
                          roomType: nextType,
                          roomClim: nextType === 'suite' ? 'oui' : editForm.roomClim,
                        });
                      }}
                      className={fieldClass}
                    >
                      <option value="simple">Chambre Standard</option>
                      <option value="double">Chambre Double</option>
                      <option value="familiale">Chambre Familiale</option>
                      <option value="suite">Suite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Confort
                    </label>
                    <select
                      disabled={editForm.roomType === 'suite'}
                      value={editForm.roomType === 'suite' ? 'oui' : editForm.roomClim}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          roomClim: e.target.value === 'non' ? 'non' : 'oui',
                        })
                      }
                      className={`${fieldClass} disabled:opacity-60`}
                    >
                      <option value="oui">Climatisée</option>
                      <option value="non">Ventilée</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Financial & Notes */}
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#9A6B1E]">
                    Tarif &amp; Remarques
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditForm({ ...editForm, total: String(editEstimatedTotal) })
                    }
                    className="text-xs font-semibold text-[#9A6B1E] hover:underline bg-transparent border-0 p-1 cursor-pointer"
                  >
                    Recalculer ({formatXof(editEstimatedTotal)})
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Montant total (FCFA)
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={editForm.total}
                      onChange={(e) => setEditForm({ ...editForm, total: e.target.value })}
                      className={`${fieldClass} font-dsb-mono`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A4037] mb-1">
                      Paiement
                    </label>
                    <select
                      value={editForm.paymentStatus}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          paymentStatus: e.target.value as PaymentStatus,
                        })
                      }
                      className={fieldClass}
                    >
                      <option value="unpaid">Non réglée</option>
                      <option value="partial">Acompte réglé</option>
                      <option value="paid">Réglée</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4037] mb-1">
                    Demandes particulières du client
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.specialRequests}
                    onChange={(e) =>
                      setEditForm({ ...editForm, specialRequests: e.target.value })
                    }
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A4037] mb-1">
                    Note interne (réception uniquement)
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.notePrivate}
                    onChange={(e) => setEditForm({ ...editForm, notePrivate: e.target.value })}
                    placeholder="Ex : Lit bébé préparé en chambre 4..."
                    className={fieldClass}
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setEditForm(null);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busyKey === `${editTarget.reservationNumber}:edit`}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {busyKey === `${editTarget.reservationNumber}:edit` ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Enregistrer les modifications</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SHEET 4: CANCEL RESERVATION BOTTOM SHEET */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setCancelTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[88dvh] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[#1C1714] m-0">
                    Annuler la réservation
                  </h3>
                  <p className="text-xs text-[#6B6056] m-0 mt-0.5">
                    {cancelTarget.customer?.name} ·{' '}
                    <span className="font-dsb-mono">{cancelTarget.reservationNumber}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#4A4037]">
                  Motifs rapides :
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CANCEL_QUICK_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setCancelReason(reason)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                        cancelReason === reason
                          ? 'bg-[#1F1915] text-white border-[#1F1915]'
                          : 'bg-[#FAF9F6] text-[#3A332C] border-[#DED8CE] hover:bg-[#F1EFEA]'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#4A4037] mb-1.5">
                  Motif détaillé (obligatoire)
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Précisez la raison de l'annulation..."
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-semibold cursor-pointer"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={
                  cancelReason.trim().length < 3 ||
                  busyKey === `${cancelTarget.reservationNumber}:cancel`
                }
                onClick={async () => {
                  const ok = await handlePatchAction(
                    cancelTarget.reservationNumber,
                    { action: 'cancel', cancellationReason: cancelReason.trim() },
                    `Réservation ${cancelTarget.reservationNumber} annulée.`
                  );
                  if (ok) setCancelTarget(null);
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Confirmer l&apos;annulation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 5: DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#1C1714] m-0">
                Supprimer {deleteTarget.reservationNumber} ?
              </h3>
              <p className="text-xs text-[#5E544B] leading-relaxed m-0">
                Cette action est irréversible et retirera définitivement la réservation de{' '}
                <strong className="text-[#1C1714]">{deleteTarget.customer?.name}</strong> du
                registre. Une trace d&apos;audit reste conservée.
              </p>
            </div>
            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyKey === `${deleteTarget.reservationNumber}:delete`}
                onClick={handleDeleteConfirm}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET 6: OPERATIONS, CHANNELS, WEBHOOK & AUDIT LOG */}
      {opsSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setOpsSheetOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[90dvh] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#1C1714] m-0">
                  Canaux serveur, Webhook &amp; Journal
                </h3>
                <p className="text-xs text-[#6B6056] m-0">
                  État d&apos;envoi E-mail / WhatsApp Cloud API et historique récent
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpsSheetOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F7F6F3] text-xs">
              {configStatus && (
                <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2.5">
                  <div className="font-semibold text-[#9A6B1E]">État des canaux serveur</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-[#FAF9F6] p-3 flex items-start gap-2">
                      {configStatus.mailConfigured ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-[#1C1714]">Transport E-mail</div>
                        <div className="text-[#6B6056]">
                          {configStatus.mailConfigured ? 'SMTP / Resend actif' : 'Boîte locale'}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF9F6] p-3 flex items-start gap-2">
                      {configStatus.notificationEmailConfigured ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <Users className="w-4 h-4 text-[#6B6056] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-[#1C1714]">E-mail Réception</div>
                        <div className="text-[#6B6056]">
                          {configStatus.notificationEmailConfigured
                            ? 'Variable serveur définie'
                            : 'Fallback CMS / Admin'}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF9F6] p-3 flex items-start gap-2">
                      {configStatus.whatsappProviderConfigured &&
                      configStatus.notificationNumberConfigured ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold text-[#1C1714]">WhatsApp Cloud API</div>
                        <div className="text-[#6B6056]">
                          {configStatus.whatsappProviderConfigured &&
                          configStatus.notificationNumberConfigured
                            ? 'Configuré'
                            : 'Non configuré'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {webhookInfo && (
                <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#9A6B1E]">
                      Webhook WhatsApp Business API ({webhookInfo.events.length} événement(s))
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchWebhookInfo()}
                      className="min-h-[36px] px-3 rounded-lg bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] text-[11px] font-semibold border-0 cursor-pointer inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Actualiser</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#FAF9F6] p-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#4A4037]">Callback URL</div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 font-dsb-mono text-[11px] text-[#9A6B1E] break-all">
                          {webhookInfo.callbackUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void copyToClipboard(webhookInfo.callbackUrl, 'url', 'Callback URL')
                          }
                          className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-[#DED8CE] text-[#1C1714] inline-flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="Copier Callback URL"
                        >
                          {copiedField === 'url' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#FAF9F6] p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#4A4037]">
                          Verify Token (Meta)
                        </span>
                        <span className="text-[10px] text-[#7A6F64]">
                          {webhookInfo.appSecretConfigured ? 'HMAC actif' : 'Secret optionnel'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 font-dsb-mono text-[11px] text-[#9A6B1E] break-all">
                          {showVerifyToken
                            ? webhookInfo.verifyToken
                            : '••••••••••••••••••••••••'}
                        </code>
                        <button
                          type="button"
                          onClick={() => setShowVerifyToken((s) => !s)}
                          className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-[#DED8CE] text-[#1C1714] inline-flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="Afficher ou masquer le token"
                        >
                          {showVerifyToken ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void copyToClipboard(webhookInfo.verifyToken, 'token', 'Verify Token')
                          }
                          className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-[#DED8CE] text-[#1C1714] inline-flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="Copier Verify Token"
                        >
                          {copiedField === 'token' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-2.5">
                <div className="font-semibold text-[#9A6B1E]">Journal d&apos;activité récent</div>
                {auditLogs.length === 0 ? (
                  <p className="text-[#7A6F64] m-0">Aucune action enregistrée récemment.</p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {auditLogs.slice(0, 15).map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap justify-between gap-2 py-2 px-3 rounded-xl bg-[#FAF9F6]"
                      >
                        <div>
                          <span className="font-dsb-mono font-semibold text-[#9A6B1E]">
                            {log.reservationNumber}
                          </span>{' '}
                          <span className="text-[#1C1714]">
                            — {log.details || log.action}
                          </span>
                        </div>
                        <div className="text-[#7A6F64] font-dsb-mono text-[11px]">
                          {log.actorEmail} · {formatDateTimeFr(log.createdAt)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setOpsSheetOpen(false)}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#1F1915] text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP PORTAL DROPDOWN MENU (never clipped by table overflow or viewport bounds) */}
      {openMenu &&
        typeof document !== 'undefined' &&
        (() => {
          const item = reservations.find(
            (r) => r.reservationNumber === openMenu.reservationNumber
          );
          if (!item) return null;
          const canSendOfficial = item.status === 'confirmed' || item.status === 'completed';
          const clientEmail = (item.customer?.email || '').trim();
          const hasClientEmail = Boolean(clientEmail);

          return createPortal(
            <div
              role="menu"
              aria-label={`Actions pour ${item.reservationNumber}`}
              data-reservation-menu="true"
              style={{
                position: 'fixed',
                top: openMenu.top !== undefined ? `${openMenu.top}px` : undefined,
                bottom: openMenu.bottom !== undefined ? `${openMenu.bottom}px` : undefined,
                right: `${openMenu.right}px`,
                maxHeight: `${openMenu.maxHeight}px`,
              }}
              className="z-[70] w-64 rounded-2xl bg-white border border-[#DED8CE] shadow-[0_18px_42px_-12px_rgba(28,23,20,0.22)] overflow-y-auto p-1.5 text-xs"
            >
              {/* Context Header */}
              <div className="px-3 py-2 border-b border-[#F0ECE4] mb-1">
                <div className="font-semibold text-[#1C1714] truncate">
                  {item.customer?.name || 'Client'}
                </div>
                <div className="font-dsb-mono text-[11px] text-[#9A6B1E]">
                  {item.reservationNumber}
                </div>
              </div>

              {/* Group 1: Gestion */}
              <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#877B6F]">
                Gestion du séjour
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  void openDetails(item);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-[#1C1714] hover:bg-[#FAF8F4] font-medium border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
              >
                <Eye className="w-4 h-4 text-[#6B6056] shrink-0" />
                <span>Consulter la fiche</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  openEditor(item);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-[#1C1714] hover:bg-[#FAF8F4] font-medium border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
              >
                <Pencil className="w-4 h-4 text-[#9A6B1E] shrink-0" />
                <span>Modifier la réservation</span>
              </button>

              {item.status === 'pending' && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busyKey === `${item.reservationNumber}:validate`}
                  onClick={() => {
                    setOpenMenu(null);
                    void handlePatchAction(
                      item.reservationNumber,
                      { action: 'validate' },
                      `Réservation ${item.reservationNumber} confirmée.`
                    );
                  }}
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-emerald-800 hover:bg-emerald-50 font-semibold border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Confirmer la réservation</span>
                </button>
              )}

              {item.status === 'confirmed' && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={busyKey === `${item.reservationNumber}:complete`}
                  onClick={() => {
                    setOpenMenu(null);
                    void handlePatchAction(
                      item.reservationNumber,
                      { action: 'complete' },
                      `Réservation ${item.reservationNumber} marquée terminée.`
                    );
                  }}
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-sky-800 hover:bg-sky-50 font-semibold border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>Marquer séjour terminé</span>
                </button>
              )}

              {/* Group 2: PDF, Partage & Notifications */}
              <div className="my-1 border-t border-[#F0ECE4]" />
              <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#877B6F]">
                PDF, Partage &amp; Envois
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  void openShareModal(item);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-[#9A6B1E] hover:bg-[#FAF5EB] font-semibold border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
              >
                <Share2 className="w-4 h-4 text-[#9A6B1E] shrink-0" />
                <span>Partager le PDF</span>
              </button>

              <a
                role="menuitem"
                href={`/api/admin/reservations/${encodeURIComponent(
                  item.reservationNumber
                )}/pdf/`}
                onClick={() => setOpenMenu(null)}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-[#1C1714] hover:bg-[#FAF8F4] font-medium no-underline flex items-center gap-2.5 transition-colors"
              >
                <FileText className="w-4 h-4 text-[#6B6056] shrink-0" />
                <span>Télécharger le PDF</span>
              </a>

              <button
                type="button"
                role="menuitem"
                disabled={!hasClientEmail || busyKey === `${item.reservationNumber}:email`}
                onClick={() => {
                  setOpenMenu(null);
                  void handleSendPdfOrWhatsApp(item, 'email');
                }}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-blue-800 hover:bg-blue-50 disabled:opacity-45 disabled:cursor-not-allowed font-medium border-0 bg-transparent cursor-pointer flex items-start gap-2.5 transition-colors"
              >
                <Mail className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Envoyer PDF par e-mail</span>
                  <span className="block text-[10px] text-[#6B6056] truncate">
                    {hasClientEmail ? clientEmail : 'E-mail client non renseigné'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={!canSendOfficial || busyKey === `${item.reservationNumber}:whatsapp`}
                onClick={() => {
                  setOpenMenu(null);
                  void handleSendPdfOrWhatsApp(item, 'whatsapp');
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-emerald-800 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Envoyer via WhatsApp API</span>
              </button>

              {/* Group 3: Clôture / Suppression */}
              <div className="my-1 border-t border-[#F0ECE4]" />

              {item.status !== 'cancelled' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    setCancelTarget(item);
                    setCancelReason('');
                  }}
                  className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-amber-900 hover:bg-amber-50 font-medium border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
                >
                  <XCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Annuler (avec motif)</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  setDeleteTarget(item);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-red-700 hover:bg-red-50 font-medium border-0 bg-transparent cursor-pointer flex items-center gap-2.5 transition-colors"
              >
                <Trash2 className="w-4 h-4 text-red-600 shrink-0" />
                <span>Supprimer définitivement</span>
              </button>
            </div>,
            document.body
          );
        })()}

      {/* SHARE PDF MODAL */}
      {shareTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setShareTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl border border-[#E6E2DA] flex flex-col max-h-[90dvh] overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#1C1714] m-0">
                  Partager la confirmation PDF
                </h3>
                <p className="text-xs text-[#6B6056] m-0 mt-0.5">
                  {shareTarget.customer?.name} ·{' '}
                  <span className="font-dsb-mono text-[#9A6B1E]">
                    {shareTarget.reservationNumber}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                aria-label="Fermer le partage"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto bg-[#F7F6F3]">
              <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 flex items-center justify-between gap-3">
                <div className="text-xs space-y-0.5 min-w-0">
                  <div className="font-semibold text-[#1C1714]">
                    {formatShortDateFr(shareTarget.arrival)} →{' '}
                    {formatShortDateFr(shareTarget.departure)} ({shareTarget.nights} nuit
                    {shareTarget.nights > 1 ? 's' : ''})
                  </div>
                  <div className="text-[#6B6056] truncate">
                    {summarizeAccommodation(shareTarget)}
                  </div>
                </div>
                <div className="font-dsb-mono text-sm font-bold text-[#1C1714] shrink-0">
                  {formatXof(shareTarget.total)}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={
                    !shareTarget.customer?.email?.trim() ||
                    busyKey === `${shareTarget.reservationNumber}:email`
                  }
                  onClick={() => void handleSendPdfOrWhatsApp(shareTarget, 'email')}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {busyKey === `${shareTarget.reservationNumber}:email` ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Mail className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {shareTarget.customer?.email?.trim()
                      ? `Envoyer le PDF par e-mail à ${shareTarget.customer.email.trim()}`
                      : 'Aucun e-mail client enregistré'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={sharePdfPending || shareLoading}
                  onClick={() => void handleNativeSharePdf(shareTarget)}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {sharePdfPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                  <span>Partager le fichier PDF (Partage système)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hôtel Le Pays — Confirmation de réservation ${shareTarget.reservationNumber}\nClient : ${shareTarget.customer?.name || ''}\nSéjour : ${formatShortDateFr(shareTarget.arrival)} → ${formatShortDateFr(shareTarget.departure)} (${shareTarget.nights} nuit(s))\nMontant : ${formatXof(shareTarget.total)}\nAttestation officielle : ${shareVerificationUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold no-underline inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  <span>Partager via WhatsApp</span>
                </a>

                <button
                  type="button"
                  disabled={shareLoading}
                  onClick={() =>
                    void copyToClipboard(
                      shareVerificationUrl,
                      'share-url',
                      'Lien officiel de confirmation'
                    )
                  }
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {copiedField === 'share-url' ? (
                    <Check className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#9A6B1E]" />
                  )}
                  <span>
                    {copiedField === 'share-url'
                      ? 'Lien copié !'
                      : 'Copier le lien officiel'}
                  </span>
                </button>

                <a
                  href={`mailto:${encodeURIComponent(
                    shareTarget.customer?.email || ''
                  )}?subject=${encodeURIComponent(
                    `Confirmation de réservation ${shareTarget.reservationNumber} — Hôtel Le Pays`
                  )}&body=${encodeURIComponent(
                    `Bonjour ${shareTarget.customer?.name || ''},\n\nVoici votre lien officiel de confirmation pour votre réservation ${shareTarget.reservationNumber} du ${formatShortDateFr(shareTarget.arrival)} au ${formatShortDateFr(shareTarget.departure)} (${formatXof(shareTarget.total)}) :\n${shareVerificationUrl}\n\nCordialement,\nHôtel Le Pays — Sendou`
                  )}`}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold no-underline inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Mail className="w-4 h-4 text-blue-700" />
                  <span>Ouvrir messagerie (lien)</span>
                </a>

                <a
                  href={`/api/admin/reservations/${encodeURIComponent(
                    shareTarget.reservationNumber
                  )}/pdf/`}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold no-underline inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-[#6B6056]" />
                  <span>Télécharger le PDF</span>
                </a>
              </div>
            </div>

            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex justify-end">
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                className="w-full sm:w-auto min-h-[42px] px-5 rounded-xl bg-[#1F1915] text-white text-xs font-semibold border-0 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
