import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { NextRequest } from 'next/server';

export const SSO_TICKET_TTL_MS = 45_000;
export const SSO_TIMESTAMP_TOLERANCE_SEC = 30;
export const SSO_NONCE_TTL_MS = 90_000;

const SSO_STORE_PATH = path.join(process.cwd(), 'app', 'data', 'sso-tickets.json');

export interface SsoUserProfile {
  email: string;
  name: string;
  role: string;
  phone?: string;
}

interface SsoTicketRecord {
  ticket: string;
  user: SsoUserProfile;
  dolibarrUserId: string;
  dolibarrLogin: string;
  createdAt: number;
  expiresAt: number;
  consumed: boolean;
}

interface SsoNonceRecord {
  nonce: string;
  expiresAt: number;
}

interface SsoStoreData {
  tickets: Record<string, SsoTicketRecord>;
  nonces: Record<string, SsoNonceRecord>;
}

const globalForSso = globalThis as unknown as {
  __lepaysSsoQueue?: Promise<void>;
};

function enqueueSsoStoreOp<T>(fn: () => Promise<T>): Promise<T> {
  const base = globalForSso.__lepaysSsoQueue ?? Promise.resolve();
  const next = base.then(fn, fn);
  globalForSso.__lepaysSsoQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function getSsoSecret(): string | null {
  const secret = process.env.LEPAYS_SSO_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

export function getAllowedDolibarrOrigins(): string[] {
  const raw = process.env.DOLIBARR_ORIGIN?.trim();
  if (!raw) return [];

  const tokens = raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const origins = new Set<string>();
  for (const token of tokens) {
    try {
      const normalizedToken = /^https?:\/\//i.test(token) ? token : `https://${token}`;
      const parsed = new URL(normalizedToken);
      const isHttps = parsed.protocol === 'https:';
      const isLocalLoopback =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (isHttps || isLocalLoopback) {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return Array.from(origins);
}

function isPreviewOrLocalHost(req?: NextRequest): boolean {
  if (!req) return false;
  const rawHost =
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    req.nextUrl.hostname ||
    '';
  const hostname = rawHost.split(',')[0].trim().split(':')[0].toLowerCase();
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.run.app')
  );
}

export function buildIframeCspHeader(req?: NextRequest): string | null {
  const origins = getAllowedDolibarrOrigins();
  const isPreview = isPreviewOrLocalHost(req);

  if (!isPreview && origins.length === 0) {
    return null;
  }

  const ancestors = new Set<string>(["'self'"]);
  for (const origin of origins) {
    ancestors.add(origin);
  }
  if (isPreview) {
    ancestors.add('https://aistudio.google.com');
    ancestors.add('https://*.google.com');
    ancestors.add('https://*.googleusercontent.com');
    ancestors.add('https://*.usercontent.goog');
  }

  return `frame-ancestors ${Array.from(ancestors).join(' ')};`;
}

export function applyIframeCspHeaders(headers: Headers, req?: NextRequest): void {
  const csp = buildIframeCspHeader(req);
  if (csp) {
    headers.set('Content-Security-Policy', csp);
  }
  headers.delete('X-Frame-Options');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(aHex) || !/^[a-f0-9]{64}$/i.test(bHex)) {
    return false;
  }
  const bufA = Buffer.from(aHex.toLowerCase(), 'hex');
  const bufB = Buffer.from(bHex.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifySsoBodySignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  const normalizedHex = trimmed.toLowerCase().startsWith('sha256=')
    ? trimmed.slice('sha256='.length).trim()
    : trimmed;
  if (!/^[a-f0-9]{64}$/i.test(normalizedHex)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf-8')
    .digest('hex');

  return timingSafeHexEqual(normalizedHex, expectedHex);
}

export function verifyDolibarrApiDigest(
  userId: string,
  apiKey: string,
  apiDigest: string,
  secret: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(apiDigest)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${userId}|${apiKey}`, 'utf-8')
    .digest('hex');

  return timingSafeHexEqual(apiDigest, expectedHex);
}

export function isValidHexTicket(ticket: unknown): ticket is string {
  return typeof ticket === 'string' && /^[a-f0-9]{64}$/i.test(ticket.trim());
}

async function readSsoStore(): Promise<SsoStoreData> {
  try {
    const raw = await fs.readFile(SSO_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SsoStoreData>;
    return {
      tickets:
        parsed && parsed.tickets && typeof parsed.tickets === 'object'
          ? parsed.tickets
          : {},
      nonces:
        parsed && parsed.nonces && typeof parsed.nonces === 'object'
          ? parsed.nonces
          : {},
    };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { tickets: {}, nonces: {} };
    }
    return { tickets: {}, nonces: {} };
  }
}

async function writeSsoStore(data: SsoStoreData): Promise<void> {
  await fs.mkdir(path.dirname(SSO_STORE_PATH), { recursive: true });
  const tmpPath = `${SSO_STORE_PATH}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tmpPath, SSO_STORE_PATH);
}

function pruneExpired(store: SsoStoreData, now: number): boolean {
  let changed = false;
  for (const [key, record] of Object.entries(store.tickets)) {
    if (!record || record.consumed || now > record.expiresAt) {
      delete store.tickets[key];
      changed = true;
    }
  }
  for (const [key, record] of Object.entries(store.nonces)) {
    if (!record || now > record.expiresAt) {
      delete store.nonces[key];
      changed = true;
    }
  }
  return changed;
}

export async function registerSsoTicket(params: {
  ticket: string;
  nonce?: string;
  user: SsoUserProfile;
  dolibarrUserId: string;
  dolibarrLogin: string;
}): Promise<{ ok: true } | { ok: false; reason: 'replayed_nonce' | 'duplicate_ticket' }> {
  const normalizedTicket = params.ticket.trim().toLowerCase();
  const normalizedNonce = params.nonce?.trim()
    ? `n:${params.nonce.trim()}`
    : `t:${normalizedTicket}`;

  return enqueueSsoStoreOp(async () => {
    const now = Date.now();
    const store = await readSsoStore();
    pruneExpired(store, now);

    if (store.nonces[normalizedNonce]) {
      return { ok: false, reason: 'replayed_nonce' };
    }
    if (store.tickets[normalizedTicket]) {
      return { ok: false, reason: 'duplicate_ticket' };
    }

    store.nonces[normalizedNonce] = {
      nonce: normalizedNonce,
      expiresAt: now + SSO_NONCE_TTL_MS,
    };

    store.tickets[normalizedTicket] = {
      ticket: normalizedTicket,
      user: {
        email: params.user.email,
        name: params.user.name,
        role: params.user.role,
        ...(params.user.phone ? { phone: params.user.phone } : {}),
      },
      dolibarrUserId: params.dolibarrUserId,
      dolibarrLogin: params.dolibarrLogin,
      createdAt: now,
      expiresAt: now + SSO_TICKET_TTL_MS,
      consumed: false,
    };

    await writeSsoStore(store);
    return { ok: true };
  });
}

export async function consumeSsoTicket(
  ticketRaw: string | null
): Promise<{ user: SsoUserProfile; dolibarrUserId: string; dolibarrLogin: string } | null> {
  if (!isValidHexTicket(ticketRaw)) {
    return null;
  }
  const normalizedTicket = ticketRaw.trim().toLowerCase();

  return enqueueSsoStoreOp(async () => {
    const now = Date.now();
    const store = await readSsoStore();
    const pruned = pruneExpired(store, now);

    const record = store.tickets[normalizedTicket];
    if (!record || record.consumed || now > record.expiresAt) {
      if (record) {
        delete store.tickets[normalizedTicket];
      }
      if (pruned || record) {
        await writeSsoStore(store);
      }
      return null;
    }

    // Strict atomic single-use: delete immediately before returning user identity
    delete store.tickets[normalizedTicket];
    await writeSsoStore(store);

    return {
      user: record.user,
      dolibarrUserId: record.dolibarrUserId,
      dolibarrLogin: record.dolibarrLogin,
    };
  });
}
