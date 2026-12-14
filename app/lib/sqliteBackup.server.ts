import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import type { DatabaseSync } from 'node:sqlite';
import type { SqliteBackupEntry } from '@/app/types/backend';
import {
  closeSqliteDb,
  getSqliteDb,
  performOnlineSqliteBackup,
  resolveSqliteDbPath,
  suppressSqliteExperimentalWarning,
} from '@/app/lib/sqlite.server';
import { invalidateCmsCache } from '@/app/lib/cmsStore.server';

const BACKUP_DIR = path.resolve(process.cwd(), 'app', 'data', 'backups', 'sqlite');
const SAFE_BACKUP_FILENAME_RE = /^cms-sqlite-[a-z0-9._-]+\.sqlite$/i;
const MAX_BACKUPS_TO_KEEP = 30;

function loadSqliteDbClass(): typeof DatabaseSync {
  suppressSqliteExperimentalWarning();
  const processWithBuiltin = process as unknown as {
    getBuiltinModule?: (id: string) => unknown;
  };
  if (typeof processWithBuiltin.getBuiltinModule === 'function') {
    const mod = processWithBuiltin.getBuiltinModule('node:sqlite') as
      | { DatabaseSync?: typeof DatabaseSync }
      | undefined;
    if (mod?.DatabaseSync) return mod.DatabaseSync;
  }
  const req = createRequire(import.meta.url);
  return (req('node:sqlite') as { DatabaseSync: typeof DatabaseSync }).DatabaseSync;
}

export function resolveSafeBackupPath(rawFilename: string): string {
  const decoded = path.basename((rawFilename || '').trim());
  if (!decoded || decoded !== rawFilename.trim() || !SAFE_BACKUP_FILENAME_RE.test(decoded)) {
    throw new Error('Nom de fichier de sauvegarde invalide.');
  }
  const resolved = path.resolve(BACKUP_DIR, decoded);
  if (!resolved.startsWith(`${BACKUP_DIR}${path.sep}`)) {
    throw new Error('Chemin de sauvegarde hors du répertoire autorisé.');
  }
  return resolved;
}

async function computeFileSha256(filePath: string): Promise<string> {
  const buffer = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sanitizeLabel(label?: string): string {
  if (!label || typeof label !== 'string') return 'manual';
  const cleaned = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return cleaned || 'manual';
}

export async function createManualSqliteBackup(
  actorEmail: string,
  label?: string
): Promise<SqliteBackupEntry> {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tag = sanitizeLabel(label);
  const filename = `cms-sqlite-${stamp}-${tag}.sqlite`;
  const destPath = resolveSafeBackupPath(filename);

  await performOnlineSqliteBackup(destPath);
  const stat = await fs.stat(destPath);
  const sha256 = await computeFileSha256(destPath);
  const createdAt = new Date().toISOString();

  try {
    const db = getSqliteDb();
    db.prepare(
      `INSERT INTO backup_audit (filename, kind, size_bytes, sha256, created_at, actor_email)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(filename, 'sqlite', stat.size, sha256, createdAt, actorEmail);
  } catch (err) {
    console.warn('[SqliteBackup] Failed to log backup audit row:', err);
  }

  // Keep backups bounded safely without touching non-backup files
  try {
    const all = await listSqliteBackups();
    if (all.length > MAX_BACKUPS_TO_KEEP) {
      const toPrune = all.slice(MAX_BACKUPS_TO_KEEP);
      for (const old of toPrune) {
        const oldPath = resolveSafeBackupPath(old.filename);
        await fs.unlink(oldPath).catch(() => undefined);
      }
    }
  } catch {
    // non-fatal pruning failure
  }

  return {
    filename,
    sizeBytes: stat.size,
    createdAt,
    sha256,
    kind: 'sqlite',
  };
}

export async function listSqliteBackups(): Promise<SqliteBackupEntry[]> {
  try {
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const entries = await fs.readdir(BACKUP_DIR, { withFileTypes: true });
    const validFiles = entries.filter(
      (e) => e.isFile() && SAFE_BACKUP_FILENAME_RE.test(e.name)
    );

    const results: SqliteBackupEntry[] = [];
    for (const file of validFiles) {
      const fullPath = resolveSafeBackupPath(file.name);
      const [stat, sha256] = await Promise.all([
        fs.stat(fullPath),
        computeFileSha256(fullPath),
      ]);
      results.push({
        filename: file.name,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
        sha256,
        kind: 'sqlite',
      });
    }

    results.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return results;
  } catch {
    return [];
  }
}

export async function readSqliteBackupBuffer(filename: string): Promise<{
  filename: string;
  buffer: Buffer;
  sha256: string;
}> {
  const safePath = resolveSafeBackupPath(filename);
  const buffer = await fs.readFile(safePath);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    filename: path.basename(safePath),
    buffer,
    sha256,
  };
}

export async function restoreSqliteBackup(
  filename: string,
  actorEmail: string
): Promise<{
  restoredFilename: string;
  preRestoreBackup: SqliteBackupEntry;
}> {
  const backupPath = resolveSafeBackupPath(filename);
  const stat = await fs.stat(backupPath);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error('Fichier de sauvegarde introuvable ou vide.');
  }

  // Validate backup integrity before overwriting active DB
  const SqliteDb = loadSqliteDbClass();
  const checkDb = new SqliteDb(backupPath, { open: true, readOnly: true });
  try {
    const tables = checkDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='cms_sections'"
      )
      .all() as Array<{ name?: string }>;
    if (tables.length === 0) {
      throw new Error('Le fichier sélectionné ne contient pas le schéma CMS SQLite valide.');
    }
  } finally {
    checkDb.close();
  }

  // Always create an automatic pre-restore safety backup first so no data is ever lost
  const preRestoreBackup = await createManualSqliteBackup(actorEmail, 'pre-restore');

  const activeDbPath = resolveSqliteDbPath();
  closeSqliteDb();

  // Remove stale WAL/SHM sidecars if present before atomic file replace
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${activeDbPath}${suffix}`;
    if (fsSync.existsSync(sidecar)) {
      await fs.unlink(sidecar).catch(() => undefined);
    }
  }

  const tmpDest = `${activeDbPath}.${Date.now()}.restore.tmp`;
  await fs.copyFile(backupPath, tmpDest);
  await fs.rename(tmpDest, activeDbPath);

  // Re-open cleanly and clear CMS memory cache
  getSqliteDb();
  invalidateCmsCache();

  return {
    restoredFilename: path.basename(backupPath),
    preRestoreBackup,
  };
}
