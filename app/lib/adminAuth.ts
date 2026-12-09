import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { cookies, headers } from 'next/headers';
import type { NextRequest } from 'next/server';

export const ADMIN_COOKIE_NAME = 'lepays_admin_session';

export function getAdminCookieConfig(req: NextRequest) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  const proto = (req.headers.get('x-forwarded-proto') || '').toLowerCase();
  const origin = (req.headers.get('origin') || '').toLowerCase();
  const referer = (req.headers.get('referer') || '').toLowerCase();

  const isLocalHost =
    host === 'localhost' ||
    host.startsWith('localhost:') ||
    host === '127.0.0.1' ||
    host.startsWith('127.0.0.1:');

  const isHttps =
    proto.includes('https') ||
    origin.startsWith('https://') ||
    referer.startsWith('https://') ||
    req.url.startsWith('https://') ||
    (!isLocalHost && process.env.NODE_ENV === 'production');

  return {
    httpOnly: true,
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  };
}

export interface AdminRecord {
  email: string;
  phone?: string;
  phones?: string[];
  password: string;
  name?: string;
  role?: string;
  api_key?: string;
}

export interface AdminSession {
  jti?: string;
  email: string;
  name: string;
  role: string;
  phone?: string;
  exp: number;
}

export const ALLOWED_ADMIN_ROLES = new Set(['superadmin', 'admin']);

const ADMINS_FILE_PATH = path.join(process.cwd(), 'app', 'data', 'admins.json');

const getSessionSecret = (): string => {
  if (process.env.ADMIN_SESSION_SECRET) {
    return process.env.ADMIN_SESSION_SECRET;
  }
  const globalAny = globalThis as unknown as { __lepaysSessionSecret?: string };
  if (!globalAny.__lepaysSessionSecret) {
    // Derive deterministic per-machine fallback secret when env var is not explicitly configured
    globalAny.__lepaysSessionSecret = crypto
      .createHash('sha256')
      .update(`${process.cwd()}:lepays-dsb-session-key`)
      .digest('hex');
  }
  return globalAny.__lepaysSessionSecret;
};

export async function readAdminsFromFile(): Promise<AdminRecord[]> {
  try {
    const raw = await fs.readFile(ADMINS_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is AdminRecord =>
          Boolean(item && typeof item.email === 'string' && typeof item.password === 'string')
      );
    }
    return [];
  } catch (err) {
    console.error('[AdminAuth] Failed to read admins.json:', err);
    return [];
  }
}

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(inputPassword: string, storedPassword: string): boolean {
  if (storedPassword.startsWith('sha256:')) {
    const expected = storedPassword.slice('sha256:'.length);
    const actual = crypto.createHash('sha256').update(inputPassword).digest('hex');
    return safeCompare(actual, expected);
  }
  if (storedPassword.startsWith('scrypt:')) {
    const parts = storedPassword.split(':');
    if (parts.length === 3) {
      const [, salt, expectedHex] = parts;
      const derived = crypto.scryptSync(inputPassword, salt, 64).toString('hex');
      return safeCompare(derived, expectedHex);
    }
    return false;
  }
  return safeCompare(inputPassword, storedPassword);
}

export function stripAllWhitespace(value: string): string {
  return value.replace(/[\s\u00A0\u200B-\u200F\u202A-\u202E\uFEFF]+/g, '');
}

function normalizePhoneDigits(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let digits = stripAllWhitespace(raw).replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return digits;
}

function phonesMatch(candidateRaw: string, storedRaw?: string | null): boolean {
  const a = normalizePhoneDigits(candidateRaw);
  const b = normalizePhoneDigits(storedRaw);
  if (a.length < 7 || b.length < 7) return false;
  if (a === b) return true;
  if (a.length === 9 && b === `221${a}`) return true;
  if (b.length === 9 && a === `221${b}`) return true;
  return false;
}

export async function verifyAdminCredentials(
  identifier: string,
  password: string
): Promise<Omit<AdminRecord, 'password' | 'api_key'> | null> {
  const trimmedIdentifier = identifier.replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '').trim();
  if (!trimmedIdentifier || !password) return null;

  const admins = await readAdminsFromFile();
  const isEmailInput = trimmedIdentifier.includes('@');

  let match: AdminRecord | undefined;

  if (isEmailInput) {
    const normalizedEmail = trimmedIdentifier.toLowerCase();
    const candidates = admins.filter((a) => a.email.trim().toLowerCase() === normalizedEmail);
    match = candidates.find((a) => verifyPassword(password, a.password));
  } else {
    const compactPhoneInput = stripAllWhitespace(trimmedIdentifier);
    const inputDigits = normalizePhoneDigits(compactPhoneInput);
    if (inputDigits.length < 7) return null;

    // 1. Match strictly against each admin's own configured phone numbers first
    const directCandidates = admins.filter((a) => {
      const ownPhones: Array<string | undefined> = [
        a.phone,
        ...(Array.isArray(a.phones) ? a.phones : []),
      ];
      return ownPhones.some((p) => phonesMatch(compactPhoneInput, p));
    });
    match = directCandidates.find((a) => verifyPassword(password, a.password));

    // 2. Fallback to env phone numbers for superadmins only if no direct match succeeded
    if (!match) {
      const envCandidates = admins.filter((a) => {
        if ((a.role || 'admin').trim().toLowerCase() !== 'superadmin') return false;
        return [process.env.ADMIN_PHONE, process.env.NOTIFICATIONNUMBER].some((p) =>
          phonesMatch(compactPhoneInput, p)
        );
      });
      match = envCandidates.find((a) => verifyPassword(password, a.password));
    }
  }

  if (!match) return null;

  return {
    email: match.email,
    ...(match.phone ? { phone: match.phone } : {}),
    name: match.name || match.email.split('@')[0],
    role: match.role || 'admin',
  };
}

export function isAuthorizedAdminRole(role?: string | null): boolean {
  if (!role || typeof role !== 'string') return false;
  return ALLOWED_ADMIN_ROLES.has(role.trim().toLowerCase());
}

export async function findSsoAuthorizedAdmin(params: {
  apiKey: string;
  email?: string;
}): Promise<{ email: string; phone?: string; name: string; role: string } | null> {
  const candidateApiKey = params.apiKey.trim();
  const candidateEmail = (params.email || '').trim().toLowerCase();
  if (!candidateApiKey) return null;

  const admins = await readAdminsFromFile();

  // Match strictly by api_key (constant-time), preferring exact email match if multiple share an api_key
  const apiKeyMatches = admins.filter(
    (a) => typeof a.api_key === 'string' && a.api_key.trim().length > 0 && safeCompare(a.api_key.trim(), candidateApiKey)
  );

  let match: AdminRecord | undefined;
  if (apiKeyMatches.length > 0) {
    if (candidateEmail) {
      match = apiKeyMatches.find((a) => a.email.trim().toLowerCase() === candidateEmail) || apiKeyMatches[0];
    } else {
      match = apiKeyMatches[0];
    }
  }

  if (!match) return null;

  const role = (match.role || 'admin').trim();
  if (!isAuthorizedAdminRole(role)) {
    return null;
  }

  return {
    email: match.email,
    ...(match.phone ? { phone: match.phone } : {}),
    name: match.name || match.email.split('@')[0],
    role,
  };
}

export async function findAdminProfileByEmail(
  email: string
): Promise<{ email: string; phone?: string; name: string; role: string } | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const admins = await readAdminsFromFile();
  const match = admins.find((a) => a.email.trim().toLowerCase() === normalizedEmail);
  if (!match) return null;

  const role = (match.role || 'admin').trim();
  if (!isAuthorizedAdminRole(role)) {
    return null;
  }

  return {
    email: match.email,
    ...(match.phone ? { phone: match.phone } : {}),
    name: match.name || match.email.split('@')[0],
    role,
  };
}

export function createSessionToken(admin: {
  email: string;
  name?: string;
  role?: string;
  phone?: string;
}): string {
  const payload: AdminSession = {
    jti: crypto.randomBytes(16).toString('hex'),
    email: admin.email,
    name: admin.name || admin.email,
    role: admin.role || 'admin',
    ...(admin.phone ? { phone: admin.phone } : {}),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token?: string | null): AdminSession | null {
  if (!token || !token.includes('.')) return null;
  try {
    const [payloadB64, sig] = token.split('.');
    if (!payloadB64 || !sig) return null;

    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(payloadB64)
      .digest('base64url');

    if (!safeCompare(sig, expectedSig)) return null;

    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as AdminSession;
    if (!parsed || typeof parsed.email !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const cookieSession = verifySessionToken(cookieToken);
  if (cookieSession) {
    return cookieSession;
  }

  const headerStore = await headers();
  const authHeader = headerStore.get('authorization');
  if (authHeader && /^bearer\s+/i.test(authHeader)) {
    const bearerToken = authHeader.replace(/^bearer\s+/i, '').trim();
    return verifySessionToken(bearerToken);
  }

  return null;
}
