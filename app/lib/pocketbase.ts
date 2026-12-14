import PocketBase from 'pocketbase';
import { getActiveBackendMode } from '@/app/lib/backendConfig.server';
import type { AdminAuditEntry, StoredReservation } from '@/app/types/reservation';
import type { UserProfile } from '@/app/types/user';

export const DEFAULT_POCKETBASE_BASE_URL = 'https://hotellepays.com';

export function normalizePocketBaseBaseUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return DEFAULT_POCKETBASE_BASE_URL;
  let cleaned = trimmed.replace(/\/+$/, '');
  if (/\/api$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\/api$/i, '').replace(/\/+$/, '');
  } else if (/\/_$/.test(cleaned)) {
    cleaned = cleaned.replace(/\/_$/, '').replace(/\/+$/, '');
  }
  return cleaned || DEFAULT_POCKETBASE_BASE_URL;
}

export const getPocketBaseUrl = (): string =>
  normalizePocketBaseBaseUrl(process.env.PB_URL || process.env.NEXT_PUBLIC_PB_URL);

export const getPocketBaseApiUrl = (): string => `${getPocketBaseUrl()}/api/`;

export const getPocketBaseAdminUrl = (): string => `${getPocketBaseUrl()}/_/`;

export const getPocketBaseEndpoints = (): {
  baseUrl: string;
  apiUrl: string;
  adminUrl: string;
} => {
  const baseUrl = getPocketBaseUrl();
  return {
    baseUrl,
    apiUrl: `${baseUrl}/api/`,
    adminUrl: `${baseUrl}/_/`,
  };
};

const pb = new PocketBase(getPocketBaseUrl());

export const isPBEnabled = (): boolean => {
  if (process.env.PB_ENABLED === 'false') {
    return false;
  }
  if (process.env.PB_ENABLED === 'true' || process.env.NEXT_PUBLIC_PB_ENABLED === 'true') {
    return true;
  }
  // In the centralized architecture, PocketBase is primary when sqlite_pocketbase is active
  return getActiveBackendMode() === 'sqlite_pocketbase';
};

export const getPb = (): PocketBase => {
  const baseUrl = getPocketBaseUrl();
  if (pb.baseURL !== baseUrl) {
    pb.baseURL = baseUrl;
  }
  return pb;
};

export const getFileUrl = (
  record: Record<string, unknown>,
  fieldName: string,
  fileName?: string
): string => {
  try {
    const fileTarget =
      typeof fileName === 'string' && fileName ? fileName : String(record?.[fieldName] || '');
    if (!fileTarget) return '';
    return getPb().files.getURL(record as never, fileTarget);
  } catch {
    return '';
  }
};

export const getServerPocketBase = async (
  adminEmail?: string,
  adminPassword?: string
): Promise<PocketBase> => {
  const serverPb = new PocketBase(getPocketBaseUrl());
  const email = adminEmail || process.env.PB_ADMIN_EMAIL;
  const pass = adminPassword || process.env.PB_ADMIN_PASSWORD;

  if (email && pass) {
    try {
      await serverPb.collection('_superusers').authWithPassword(email, pass);
    } catch {
      try {
        // Fallback for PocketBase < v0.23 admins endpoint
        const legacyAdmins = (serverPb as unknown as {
          admins?: { authWithPassword: (e: string, p: string) => Promise<unknown> };
        }).admins;
        if (legacyAdmins) {
          await legacyAdmins.authWithPassword(email, pass);
        }
      } catch (err) {
        console.warn('[PocketBase] Admin authentication skipped/failed:', err);
      }
    }
  }

  return serverPb;
};

interface PbHealthCache {
  checkedUrl: string;
  reachable: boolean;
  latencyMs: number | null;
  statusMessage: string;
  checkedAt: number;
}

const g = globalThis as unknown as { __lepaysPbHealthCache?: PbHealthCache };

export async function checkPocketBaseHealth(forceRefresh = false): Promise<{
  reachable: boolean;
  latencyMs: number | null;
  statusMessage: string;
}> {
  const baseUrl = getPocketBaseUrl();
  const now = Date.now();
  if (
    !forceRefresh &&
    g.__lepaysPbHealthCache &&
    g.__lepaysPbHealthCache.checkedUrl === baseUrl &&
    now - g.__lepaysPbHealthCache.checkedAt < 15_000
  ) {
    return {
      reachable: g.__lepaysPbHealthCache.reachable,
      latencyMs: g.__lepaysPbHealthCache.latencyMs,
      statusMessage: g.__lepaysPbHealthCache.statusMessage,
    };
  }

  const started = Date.now();
  try {
    const res = await fetch(`${baseUrl}/api/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    const latencyMs = Date.now() - started;
    const result: PbHealthCache = res.ok
      ? {
          checkedUrl: baseUrl,
          reachable: true,
          latencyMs,
          statusMessage: `Connecté (${latencyMs} ms)`,
          checkedAt: now,
        }
      : {
          checkedUrl: baseUrl,
          reachable: false,
          latencyMs,
          statusMessage: `Service HTTP ${res.status} (mode secours local actif)`,
          checkedAt: now,
        };
    g.__lepaysPbHealthCache = result;
    return {
      reachable: result.reachable,
      latencyMs: result.latencyMs,
      statusMessage: result.statusMessage,
    };
  } catch {
    const result: PbHealthCache = {
      checkedUrl: baseUrl,
      reachable: false,
      latencyMs: null,
      statusMessage: 'Serveur PocketBase hors ligne — persistance locale sécurisée active',
      checkedAt: now,
    };
    g.__lepaysPbHealthCache = result;
    return {
      reachable: false,
      latencyMs: null,
      statusMessage: result.statusMessage,
    };
  }
}

export async function syncReservationToPocketBase(
  reservation: StoredReservation
): Promise<{ synced: boolean; warning?: string }> {
  if (!isPBEnabled()) return { synced: false };
  const health = await checkPocketBaseHealth();
  if (!health.reachable) return { synced: false };

  try {
    const serverPb = await getServerPocketBase();
    const filter = serverPb.filter('reservation_number = {:ref}', {
      ref: reservation.reservationNumber,
    });
    const existing = await serverPb
      .collection('bookings')
      .getFirstListItem(filter)
      .catch(() => null);

    const payload = {
      reservation_number: reservation.reservationNumber,
      checkIn: reservation.arrival,
      checkOut: reservation.departure,
      numRooms: reservation.numRooms,
      rooms: reservation.rooms,
      extras: reservation.extras,
      customer: reservation.customer,
      status: reservation.status,
      paymentStatus: reservation.paymentStatus || 'unpaid',
      total_amount: reservation.total,
      currency: reservation.currency?.code || 'XOF',
      offer: reservation.offer || null,
      nights: reservation.nights,
      guestsCount: reservation.guestsCount || 1,
      source: reservation.source || 'web',
      notes: reservation.specialRequests || reservation.note_private || '',
    };

    if (existing && typeof existing.id === 'string') {
      await serverPb.collection('bookings').update(existing.id, payload);
    } else {
      await serverPb.collection('bookings').create(payload);
    }
    return { synced: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { synced: false, warning: msg };
  }
}

export async function deleteReservationInPocketBase(
  reservationNumber: string
): Promise<boolean> {
  if (!isPBEnabled()) return false;
  const health = await checkPocketBaseHealth();
  if (!health.reachable) return false;

  try {
    const serverPb = await getServerPocketBase();
    const filter = serverPb.filter('reservation_number = {:ref}', {
      ref: reservationNumber,
    });
    const existing = await serverPb
      .collection('bookings')
      .getFirstListItem(filter)
      .catch(() => null);
    if (existing && typeof existing.id === 'string') {
      await serverPb.collection('bookings').delete(existing.id);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function syncClientProfileToPocketBase(
  profile: UserProfile
): Promise<boolean> {
  if (!isPBEnabled() || !profile.email) return false;
  const health = await checkPocketBaseHealth();
  if (!health.reachable) return false;

  try {
    const serverPb = await getServerPocketBase();
    const filter = serverPb.filter('email = {:email}', { email: profile.email });
    const existing = await serverPb
      .collection('clients')
      .getFirstListItem(filter)
      .catch(() => null);
    const payload = {
      email: profile.email,
      name: profile.name,
      phone: profile.phone,
      whatsapp: Boolean(profile.whatsapp),
      updatedAt: profile.updatedAt || new Date().toISOString(),
    };
    if (existing && typeof existing.id === 'string') {
      await serverPb.collection('clients').update(existing.id, payload);
    } else {
      await serverPb.collection('clients').create(payload);
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncAuditLogToPocketBase(entry: AdminAuditEntry): Promise<boolean> {
  if (!isPBEnabled()) return false;
  const health = await checkPocketBaseHealth();
  if (!health.reachable) return false;

  try {
    const serverPb = await getServerPocketBase();
    await serverPb.collection('admin_audit_logs').create({
      entryId: entry.id,
      action: entry.action,
      reservationNumber: entry.reservationNumber || '',
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      details: entry.details,
      createdAt: entry.createdAt,
    });
    return true;
  } catch {
    return false;
  }
}

export async function uploadFileToPocketBase(
  buffer: Buffer,
  filename: string,
  mimeType = 'application/octet-stream'
): Promise<{ ok: boolean; url?: string }> {
  if (!isPBEnabled()) return { ok: false };
  const health = await checkPocketBaseHealth();
  if (!health.reachable) return { ok: false };

  try {
    const serverPb = await getServerPocketBase();
    const formData = new FormData();
    const bytes = new Uint8Array(buffer);
    formData.append('file', new Blob([bytes], { type: mimeType }), filename);
    formData.append('filename', filename);
    const record = await serverPb.collection('files').create(formData);
    const fileUrl = serverPb.files.getURL(record as never, String(record.file || filename));
    return { ok: true, url: fileUrl };
  } catch {
    return { ok: false };
  }
}
