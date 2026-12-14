import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminSession } from '@/app/lib/adminAuth';
import { isSameOriginAdminRequest } from '@/app/lib/reservationVerification.server';
import { appendAuditLog } from '@/app/lib/reservationsStore.server';
import {
  buildBackendArchitectureStatus,
  getBackendSelection,
  normalizeBackendMode,
  setActiveBackendMode,
} from '@/app/lib/backendConfig.server';
import { checkPocketBaseHealth } from '@/app/lib/pocketbase';
import { manualSnapshotCmsToSqlite } from '@/app/lib/cmsStore.server';
import {
  createManualSqliteBackup,
  listSqliteBackups,
  restoreSqliteBackup,
} from '@/app/lib/sqliteBackup.server';

export async function GET(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  try {
    const forceRefresh = req.nextUrl.searchParams.get('refresh') === '1';
    const status = await buildBackendArchitectureStatus(
      () => checkPocketBaseHealth(forceRefresh),
      () => listSqliteBackups()
    );
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    console.error('[API /admin/system GET] error:', err);
    return NextResponse.json(
      { error: "Impossible de lire l'état de l'architecture backend." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  if (!isSameOriginAdminRequest(req)) {
    return NextResponse.json({ error: 'Origine de requête non autorisée.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as { mode?: string };
    const requested = normalizeBackendMode(body?.mode);
    if (!requested) {
      return NextResponse.json(
        { error: 'Mode backend invalide. Valeurs attendues : sqlite_pocketbase ou firebase.' },
        { status: 400 }
      );
    }

    const selection = getBackendSelection();
    if (selection.envOverride && selection.envOverride !== requested) {
      return NextResponse.json(
        {
          error: `La variable d'environnement ACTIVE_BACKEND=${selection.envOverride} force ce mode. Retirez ACTIVE_BACKEND pour autoriser la sélection dynamique.`,
        },
        { status: 409 }
      );
    }

    await setActiveBackendMode(requested, session.email);
    await appendAuditLog({
      action: 'system.backend_switched',
      actorEmail: session.email,
      actorRole: 'admin',
      details: `Architecture backend basculée vers : ${
        requested === 'sqlite_pocketbase'
          ? 'SQLite + PocketBase (Par défaut)'
          : 'Firebase (Alternative)'
      }`,
    });

    revalidatePath('/', 'layout');

    const status = await buildBackendArchitectureStatus(
      () => checkPocketBaseHealth(false),
      () => listSqliteBackups()
    );
    return NextResponse.json({ ok: true, status });
  } catch (err) {
    console.error('[API /admin/system PUT] error:', err);
    return NextResponse.json(
      { error: 'Impossible de modifier le mode backend.' },
      { status: 400 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  if (!isSameOriginAdminRequest(req)) {
    return NextResponse.json({ error: 'Origine de requête non autorisée.' }, { status: 403 });
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      label?: string;
      filename?: string;
    };
    const action = body?.action;

    if (action === 'backup_sqlite') {
      const backup = await createManualSqliteBackup(session.email, body.label);
      await appendAuditLog({
        action: 'system.sqlite_backup_created',
        actorEmail: session.email,
        actorRole: 'admin',
        details: `Sauvegarde SQLite créée : ${backup.filename} (${backup.sizeBytes} octets).`,
      });
      const status = await buildBackendArchitectureStatus(
        () => checkPocketBaseHealth(false),
        () => listSqliteBackups()
      );
      return NextResponse.json({ ok: true, backup, status });
    }

    if (action === 'snapshot_cms_to_sqlite') {
      const result = await manualSnapshotCmsToSqlite(session.email);
      await appendAuditLog({
        action: 'system.cms_snapshot_to_sqlite',
        actorEmail: session.email,
        actorRole: 'admin',
        details: `Enregistrement manuel du CMS dans SQLite (${result.sectionsWritten} sections, ${result.articlesCount} articles).`,
      });
      revalidatePath('/', 'layout');
      const status = await buildBackendArchitectureStatus(
        () => checkPocketBaseHealth(false),
        () => listSqliteBackups()
      );
      return NextResponse.json({ ok: true, snapshot: result, status });
    }

    if (action === 'restore_sqlite') {
      const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
      if (!filename) {
        return NextResponse.json(
          { error: 'Nom de fichier de sauvegarde manquant.' },
          { status: 400 }
        );
      }
      const restored = await restoreSqliteBackup(filename, session.email);
      await appendAuditLog({
        action: 'system.sqlite_backup_restored',
        actorEmail: session.email,
        actorRole: 'admin',
        details: `Base SQLite restaurée depuis ${restored.restoredFilename} (copie de sûreté : ${restored.preRestoreBackup.filename}).`,
      });
      revalidatePath('/', 'layout');
      const status = await buildBackendArchitectureStatus(
        () => checkPocketBaseHealth(false),
        () => listSqliteBackups()
      );
      return NextResponse.json({ ok: true, restored, status });
    }

    if (action === 'test_pocketbase') {
      const pbHealth = await checkPocketBaseHealth(true);
      const status = await buildBackendArchitectureStatus(
        async () => pbHealth,
        () => listSqliteBackups()
      );
      return NextResponse.json({ ok: true, pbHealth, status });
    }

    return NextResponse.json({ error: 'Action système non reconnue.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Action système impossible.';
    console.error('[API /admin/system POST] error:', err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
