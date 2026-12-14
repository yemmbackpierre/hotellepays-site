export type BackendMode = 'sqlite_pocketbase' | 'firebase';

export interface SqliteBackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  sha256: string;
  kind: 'sqlite' | 'snapshot';
}

export interface BackendDomainAllocation {
  reservations: 'pocketbase' | 'firebase';
  clients: 'pocketbase' | 'firebase';
  auth: 'pocketbase' | 'firebase';
  rooms: 'pocketbase' | 'firebase';
  files: 'pocketbase' | 'firebase';
  admin: 'pocketbase' | 'firebase';
  cms: 'sqlite' | 'firebase';
  pages: 'sqlite' | 'firebase';
  articles: 'sqlite' | 'firebase';
  menus: 'sqlite' | 'firebase';
  galleries: 'sqlite' | 'firebase';
  settings: 'sqlite' | 'firebase';
}

export interface SqliteStatusInfo {
  enabled: boolean;
  path: string;
  exists: boolean;
  sizeBytes: number;
  journalMode: string;
  independentFromPocketBase: boolean;
  initializedTables: string[];
  hasStoredCmsContent: boolean;
  counts: {
    sections: number;
    pages: number;
    articles: number;
    menus: number;
    galleries: number;
    settings: number;
    roomsCatalog: number;
  };
  lastUpdatedAt: string | null;
}

export interface PocketBaseStatusInfo {
  enabled: boolean;
  primaryOperational: boolean;
  url: string;
  apiUrl: string;
  adminUrl: string;
  reachable: boolean;
  latencyMs: number | null;
  adminConfigured: boolean;
  statusMessage: string;
  localMirrorCounts: {
    reservations: number;
    clientProfiles: number;
    admins: number;
    auditLogs: number;
  };
}

export interface FirebaseStatusInfo {
  active: boolean;
  preservedIntact: boolean;
  clientConfigured: boolean;
  adminConfigured: boolean;
  firestoreEnvEnabled: boolean;
  projectId: string | null;
}

export interface BackendArchitectureStatus {
  activeMode: BackendMode;
  configuredMode: BackendMode;
  envOverride: BackendMode | null;
  selectionSource: 'env' | 'config_file' | 'default';
  autoMigration: false;
  routing: BackendDomainAllocation;
  sqlite: SqliteStatusInfo;
  pocketbase: PocketBaseStatusInfo;
  firebase: FirebaseStatusInfo;
  backups: SqliteBackupEntry[];
  updatedAt: string | null;
  updatedBy: string | null;
}
