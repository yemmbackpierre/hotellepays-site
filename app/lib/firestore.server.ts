import admin from 'firebase-admin';
import type { Firestore } from 'firebase-admin/firestore';

type CertInput = Exclude<Parameters<typeof admin.credential.cert>[0], string>;
type ParsedServiceAccount = CertInput & {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
  project_id?: string;
  client_email?: string;
  private_key?: string;
};

function parseServiceAccount(rawValue?: string): ParsedServiceAccount | null {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return null;
  }

  let candidateJson = trimmed;
  if (!candidateJson.startsWith('{')) {
    if (candidateJson.length >= 32 && /^[A-Za-z0-9+/=]+$/.test(candidateJson)) {
      try {
        const decoded = Buffer.from(candidateJson, 'base64').toString('utf-8').trim();
        if (!decoded.startsWith('{')) {
          return null;
        }
        candidateJson = decoded;
      } catch {
        return null;
      }
    } else {
      return null;
    }
  }

  try {
    const parsed = JSON.parse(candidateJson) as ParsedServiceAccount | null;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const projectId = parsed.projectId || parsed.project_id;
    const clientEmail = parsed.clientEmail || parsed.client_email;
    const privateKey = parsed.privateKey || parsed.private_key;
    if (
      typeof projectId !== 'string' ||
      !projectId.trim() ||
      typeof clientEmail !== 'string' ||
      !clientEmail.trim() ||
      typeof privateKey !== 'string' ||
      !privateKey.trim()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

let adminDbInstance: Firestore | null = null;

if (!admin.apps.length) {
  const credentials = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  if (credentials) {
    try {
      admin.initializeApp({
        credential: admin.credential.cert(credentials),
        ...(process.env.FIREBASE_DATABASE_URL
          ? { databaseURL: process.env.FIREBASE_DATABASE_URL }
          : {}),
      });
      adminDbInstance = admin.firestore();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown initialization error';
      console.warn(`[Firebase Admin] Initialization skipped (${message}) — using fallback data`);
    }
  }
} else {
  adminDbInstance = admin.firestore();
}

export const adminDb: Firestore | null = adminDbInstance;

