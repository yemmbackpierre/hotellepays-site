import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import type { SqliteStatusInfo } from '@/app/types/backend';

interface NodeSqliteModule {
  DatabaseSync: typeof DatabaseSync;
  backup: (
    sourceDb: DatabaseSync,
    destPath: string | URL | Buffer
  ) => Promise<number>;
}

const DEFAULT_SQLITE_REL_PATH = path.join('app', 'data', 'cms-site.sqlite');

export function suppressSqliteExperimentalWarning(): void {
  const procGlobal = globalThis as unknown as { __lepaysSqliteWarnPatched?: boolean };
  if (procGlobal.__lepaysSqliteWarnPatched) return;
  procGlobal.__lepaysSqliteWarnPatched = true;

  const origEmit = process.emit as unknown as (
    event: string | symbol,
    ...args: unknown[]
  ) => boolean;

  (process as unknown as {
    emit: (event: string | symbol, ...args: unknown[]) => boolean;
  }).emit = function patchedEmit(event: string | symbol, ...args: unknown[]): boolean {
    if (event === 'warning') {
      const warn = args[0] as { name?: string; message?: string } | undefined;
      if (
        warn?.name === 'ExperimentalWarning' &&
        typeof warn?.message === 'string' &&
        warn.message.includes('SQLite')
      ) {
        return false;
      }
    }
    return origEmit.apply(this, [event, ...args]);
  };
}

function loadNodeSqlite(): NodeSqliteModule {
  suppressSqliteExperimentalWarning();
  const processWithBuiltin = process as unknown as {
    getBuiltinModule?: (id: string) => unknown;
  };
  if (typeof processWithBuiltin.getBuiltinModule === 'function') {
    const mod = processWithBuiltin.getBuiltinModule('node:sqlite') as
      | NodeSqliteModule
      | undefined;
    if (mod && typeof mod.DatabaseSync === 'function') {
      return mod;
    }
  }
  const req = createRequire(import.meta.url);
  return req('node:sqlite') as NodeSqliteModule;
}

export function resolveSqliteDbPath(): string {
  const appRoot = path.resolve(process.cwd());
  const rawEnv = (process.env.SQLITE_DB_PATH || '').trim();

  if (!rawEnv) {
    return path.resolve(appRoot, DEFAULT_SQLITE_REL_PATH);
  }

  const resolved = path.isAbsolute(rawEnv)
    ? path.resolve(rawEnv)
    : path.resolve(appRoot, rawEnv);

  // Enforce strict separation from PocketBase's internal database (pb_data/data.db)
  const normalizedLower = resolved.replace(/\\/g, '/').toLowerCase();
  if (
    normalizedLower.includes('/pb_data/') ||
    normalizedLower.endsWith('/pb_data/data.db')
  ) {
    throw new Error(
      'SQLITE_DB_PATH doit être strictement indépendant de la base interne PocketBase (pb_data).'
    );
  }

  // Confine path inside workspace root (or system tmp during automated tests)
  const tmpRoot = path.resolve('/tmp');
  const insideWorkspace =
    resolved === appRoot || resolved.startsWith(`${appRoot}${path.sep}`);
  const insideTmp =
    resolved === tmpRoot || resolved.startsWith(`${tmpRoot}${path.sep}`);
  if (!insideWorkspace && !insideTmp) {
    throw new Error(
      'SQLITE_DB_PATH doit pointer vers un emplacement autorisé dans le projet.'
    );
  }

  return resolved;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS cms_sections (
  section_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS cms_pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  body_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cms_articles (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  published_date TEXT NOT NULL DEFAULT '',
  thumb TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  html_content TEXT NOT NULL DEFAULT '',
  images_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  comments_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cms_menus (
  menu_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cms_galleries (
  gallery_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cms_settings (
  setting_key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cms_rooms_catalog (
  slug TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backend_state (
  state_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backup_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TEXT NOT NULL,
  actor_email TEXT
);

CREATE TABLE IF NOT EXISTS cms_scheduled_experiences (
  item_id TEXT PRIMARY KEY,
  item_kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  manual_state TEXT NOT NULL DEFAULT 'draft',
  priority INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cms_articles_order ON cms_articles(sort_order, published_date DESC);
CREATE INDEX IF NOT EXISTS idx_cms_rooms_cat_order ON cms_rooms_catalog(category, sort_order);
CREATE INDEX IF NOT EXISTS idx_cms_sched_kind_prio ON cms_scheduled_experiences(item_kind, manual_state, priority DESC);
`;

interface SqliteGlobalState {
  db?: DatabaseSync;
  dbPath?: string;
}

const g = globalThis as unknown as { __lepaysSqliteState?: SqliteGlobalState };
if (!g.__lepaysSqliteState) {
  g.__lepaysSqliteState = {};
}

function applyPragmasAndSchema(db: DatabaseSync): void {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA cache_size = -16000;');
  // Schema initialization ONLY — zero automatic data migration
  db.exec(SCHEMA_SQL);
}

export function getSqliteDb(): DatabaseSync {
  const targetPath = resolveSqliteDbPath();
  const state = g.__lepaysSqliteState!;

  if (state.db && state.db.isOpen && state.dbPath === targetPath) {
    return state.db;
  }

  if (state.db && state.db.isOpen) {
    try {
      state.db.close();
    } catch {
      // ignore close errors during path switch
    }
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const { DatabaseSync: SqliteDb } = loadNodeSqlite();
  const db = new SqliteDb(targetPath, {
    open: true,
    enableForeignKeys: true,
    timeout: 5000,
  });

  applyPragmasAndSchema(db);
  state.db = db;
  state.dbPath = targetPath;
  return db;
}

export function closeSqliteDb(): void {
  const state = g.__lepaysSqliteState;
  if (state?.db && state.db.isOpen) {
    try {
      state.db.close();
    } catch {
      // ignore
    }
  }
  if (state) {
    state.db = undefined;
    state.dbPath = undefined;
  }
}

export function prepareStatement(sql: string): StatementSync {
  return getSqliteDb().prepare(sql);
}

export function runInSqliteTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getSqliteDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export async function performOnlineSqliteBackup(destPath: string): Promise<number> {
  const db = getSqliteDb();
  const { backup } = loadNodeSqlite();
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  return backup(db, destPath);
}

function queryTableCount(db: DatabaseSync, tableName: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${tableName}`).get() as
    | { cnt?: number | bigint }
    | undefined;
  return Number(row?.cnt || 0);
}

export function getSqliteStatus(): SqliteStatusInfo {
  const dbPath = resolveSqliteDbPath();
  const db = getSqliteDb();

  let exists = false;
  let sizeBytes = 0;
  try {
    const stat = fs.statSync(dbPath);
    exists = stat.isFile();
    sizeBytes = stat.size;
  } catch {
    exists = false;
  }

  const journalRow = db.prepare('PRAGMA journal_mode').get() as
    | { journal_mode?: string }
    | undefined;

  const tablesRows = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )
    .all() as Array<{ name?: string }>;

  const lastRow = db
    .prepare('SELECT MAX(updated_at) AS last_ts FROM cms_sections')
    .get() as { last_ts?: string | null } | undefined;

  const sectionsCount = queryTableCount(db, 'cms_sections');
  const pagesCount = queryTableCount(db, 'cms_pages');
  const articlesCount = queryTableCount(db, 'cms_articles');
  const menusCount = queryTableCount(db, 'cms_menus');
  const galleriesCount = queryTableCount(db, 'cms_galleries');
  const settingsCount = queryTableCount(db, 'cms_settings');
  const roomsCatalogCount = queryTableCount(db, 'cms_rooms_catalog');

  const normalizedPathLower = dbPath.replace(/\\/g, '/').toLowerCase();
  const independentFromPocketBase =
    !normalizedPathLower.includes('/pb_data/') &&
    !normalizedPathLower.endsWith('/data.db');

  return {
    enabled: true,
    path: path.relative(process.cwd(), dbPath) || dbPath,
    exists,
    sizeBytes,
    journalMode: String(journalRow?.journal_mode || 'wal').toUpperCase(),
    independentFromPocketBase,
    initializedTables: tablesRows
      .map((r) => String(r.name || ''))
      .filter(Boolean),
    hasStoredCmsContent: sectionsCount > 0,
    counts: {
      sections: sectionsCount,
      pages: pagesCount,
      articles: articlesCount,
      menus: menusCount,
      galleries: galleriesCount,
      settings: settingsCount,
      roomsCatalog: roomsCatalogCount,
    },
    lastUpdatedAt: lastRow?.last_ts ? String(lastRow.last_ts) : null,
  };
}
