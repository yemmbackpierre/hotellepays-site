import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import type {
  BackendArchitectureStatus,
  BackendDomainAllocation,
  BackendMode,
  FirebaseStatusInfo,
} from '@/app/types/backend';
import { getSqliteDb, getSqliteStatus } from '@/app/lib/sqlite.server';
import { invalidateCmsCache } from '@/app/lib/cmsStore.server';
import { getPocketBaseEndpoints } from '@/app/lib/pocketbase';

const BACKEND_CONFIG_PATH = path.join(process.cwd(), 'app', 'data', 'backend-config.json');

interface PersistedBackendConfig {
  mode: BackendMode;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface BackendConfigCache {
  config: PersistedBackendConfig | null;
  loadedAt: number;
}

const g = globalThis as unknown as { __lepaysBackendConfigCache?: BackendConfigCache };
if (!g.__lepaysBackendConfigCache) {
  g.__lepaysBackendConfigCache = { config: null, loadedAt: 0 };
}

export function normalizeBackendMode(raw?: string | null): BackendMode | null {
  if (!raw) return null;
  const val = raw.trim().toLowerCase();
  if (val === 'sqlite_pocketbase' || val === 'sqlite+pocketbase' || val === 'default') {
    return 'sqlite_pocketbase';
  }
  if (val === 'firebase' || val === 'firestore') {
    return 'firebase';
  }
  return null;
}

export function invalidateBackendConfigCache(): void {
  if (g.__lepaysBackendConfigCache) {
    g.__lepaysBackendConfigCache.config = null;
    g.__lepaysBackendConfigCache.loadedAt = 0;
  }
}

export function readPersistedBackendConfigSync(): PersistedBackendConfig {
  const now = Date.now();
  const cache = g.__lepaysBackendConfigCache!;
  if (cache.config && now - cache.loadedAt < 10_000) {
    return cache.config;
  }

  let parsed: PersistedBackendConfig | null = null;
  try {
    const raw = fsSync.readFileSync(BACKEND_CONFIG_PATH, 'utf-8');
    const json = JSON.parse(raw) as Partial<PersistedBackendConfig>;
    const normalized = normalizeBackendMode(json?.mode);
    if (normalized) {
      parsed = {
        mode: normalized,
        updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : null,
        updatedBy: typeof json.updatedBy === 'string' ? json.updatedBy : null,
      };
    }
  } catch {
    // Config file optional; default is always sqlite_pocketbase
  }

  const resolved: PersistedBackendConfig = parsed || {
    mode: 'sqlite_pocketbase',
    updatedAt: null,
    updatedBy: null,
  };
  cache.config = resolved;
  cache.loadedAt = now;
  return resolved;
}

export function getBackendSelection(): {
  activeMode: BackendMode;
  configuredMode: BackendMode;
  envOverride: BackendMode | null;
  selectionSource: 'env' | 'config_file' | 'default';
  updatedAt: string | null;
  updatedBy: string | null;
} {
  const envOverride = normalizeBackendMode(process.env.ACTIVE_BACKEND);
  const persisted = readPersistedBackendConfigSync();
  const hasConfigFile = fsSync.existsSync(BACKEND_CONFIG_PATH);

  if (envOverride) {
    return {
      activeMode: envOverride,
      configuredMode: persisted.mode,
      envOverride,
      selectionSource: 'env',
      updatedAt: persisted.updatedAt,
      updatedBy: persisted.updatedBy,
    };
  }

  return {
    activeMode: persisted.mode,
    configuredMode: persisted.mode,
    envOverride: null,
    selectionSource: hasConfigFile ? 'config_file' : 'default',
    updatedAt: persisted.updatedAt,
    updatedBy: persisted.updatedBy,
  };
}

export function getActiveBackendMode(): BackendMode {
  return getBackendSelection().activeMode;
}

export function isFirebaseBackendActive(): boolean {
  return getActiveBackendMode() === 'firebase';
}

export function isSqlitePocketBaseActive(): boolean {
  return getActiveBackendMode() === 'sqlite_pocketbase';
}

export async function setActiveBackendMode(
  mode: BackendMode,
  actorEmail: string
): Promise<PersistedBackendConfig> {
  const normalized = normalizeBackendMode(mode);
  if (!normalized) {
    throw new Error('Mode backend invalide. Choisissez sqlite_pocketbase ou firebase.');
  }

  const nowIso = new Date().toISOString();
  const nextConfig: PersistedBackendConfig = {
    mode: normalized,
    updatedAt: nowIso,
    updatedBy: actorEmail,
  };

  await fs.mkdir(path.dirname(BACKEND_CONFIG_PATH), { recursive: true });
  const tmpPath = `${BACKEND_CONFIG_PATH}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(nextConfig, null, 2), 'utf-8');
  await fs.rename(tmpPath, BACKEND_CONFIG_PATH);

  // Mirror state marker in SQLite backend_state table
  try {
    const db = getSqliteDb();
    db.prepare(`
      INSERT INTO backend_state (state_key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(state_key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `).run('active_backend', JSON.stringify(nextConfig), nowIso);
  } catch (err) {
    console.warn('[BackendConfig] Failed to mirror state in SQLite:', err);
  }

  invalidateBackendConfigCache();
  invalidateCmsCache();
  return nextConfig;
}

export function getDomainRouting(mode: BackendMode): BackendDomainAllocation {
  if (mode === 'firebase') {
    return {
      reservations: 'firebase',
      clients: 'firebase',
      auth: 'firebase',
      rooms: 'firebase',
      files: 'firebase',
      admin: 'firebase',
      cms: 'firebase',
      pages: 'firebase',
      articles: 'firebase',
      menus: 'firebase',
      galleries: 'firebase',
      settings: 'firebase',
    };
  }

  return {
    reservations: 'pocketbase',
    clients: 'pocketbase',
    auth: 'pocketbase',
    rooms: 'pocketbase',
    files: 'pocketbase',
    admin: 'pocketbase',
    cms: 'sqlite',
    pages: 'sqlite',
    articles: 'sqlite',
    menus: 'sqlite',
    galleries: 'sqlite',
    settings: 'sqlite',
  };
}

export function getFirebaseStatusInfo(activeMode: BackendMode): FirebaseStatusInfo {
  const clientConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
  let adminConfigured = false;
  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '').trim();
  if (rawSa && rawSa.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawSa) as { project_id?: string; client_email?: string };
      adminConfigured = Boolean(parsed?.project_id && parsed?.client_email);
    } catch {
      adminConfigured = false;
    }
  }
  const firestoreEnvEnabled =
    process.env.FIRESTORE_ENABLED === 'true' ||
    process.env.NEXT_PUBLIC_FIRESTORE_ENABLED === 'true';

  return {
    active: activeMode === 'firebase',
    preservedIntact: true,
    clientConfigured,
    adminConfigured,
    firestoreEnvEnabled,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null,
  };
}

export async function countLocalOperationalRecords(): Promise<{
  reservations: number;
  clientProfiles: number;
  admins: number;
  auditLogs: number;
}> {
  const dataDir = path.join(process.cwd(), 'app', 'data');
  const readJsonCount = async (filename: string, isMap = false): Promise<number> => {
    try {
      const raw = await fs.readFile(path.join(dataDir, filename), 'utf-8');
      const parsed = JSON.parse(raw);
      if (isMap && parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return Object.keys(parsed).length;
      }
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  };

  const [reservations, clientProfiles, admins, auditLogs] = await Promise.all([
    readJsonCount('reservations.json', false),
    readJsonCount('client-profiles.json', true),
    readJsonCount('admins.json', false),
    readJsonCount('admin-audit-logs.json', false),
  ]);

  return { reservations, clientProfiles, admins, auditLogs };
}

export async function buildBackendArchitectureStatus(
  pbHealthFn: () => Promise<{
    reachable: boolean;
    latencyMs: number | null;
    statusMessage: string;
  }>,
  listBackupsFn: () => Promise<BackendArchitectureStatus['backups']>
): Promise<BackendArchitectureStatus> {
  const selection = getBackendSelection();
  const [sqlite, pbHealth, localMirrorCounts, backups] = await Promise.all([
    Promise.resolve().then(() => getSqliteStatus()),
    pbHealthFn(),
    countLocalOperationalRecords(),
    listBackupsFn(),
  ]);

  const pbEndpoints = getPocketBaseEndpoints();
  const pbAdminConfigured = Boolean(
    process.env.PB_ADMIN_EMAIL && process.env.PB_ADMIN_PASSWORD
  );

  return {
    activeMode: selection.activeMode,
    configuredMode: selection.configuredMode,
    envOverride: selection.envOverride,
    selectionSource: selection.selectionSource,
    autoMigration: false,
    routing: getDomainRouting(selection.activeMode),
    sqlite,
    pocketbase: {
      enabled: selection.activeMode === 'sqlite_pocketbase',
      primaryOperational: selection.activeMode === 'sqlite_pocketbase',
      url: pbEndpoints.baseUrl,
      apiUrl: pbEndpoints.apiUrl,
      adminUrl: pbEndpoints.adminUrl,
      reachable: pbHealth.reachable,
      latencyMs: pbHealth.latencyMs,
      adminConfigured: pbAdminConfigured,
      statusMessage: pbHealth.statusMessage,
      localMirrorCounts,
    },
    firebase: getFirebaseStatusInfo(selection.activeMode),
    backups,
    updatedAt: selection.updatedAt,
    updatedBy: selection.updatedBy,
  };
}
