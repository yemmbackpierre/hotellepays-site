import { NextRequest, NextResponse } from 'next/server';
import { getAdminSession } from '@/app/lib/adminAuth';
import { readSqliteBackupBuffer } from '@/app/lib/sqliteBackup.server';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  try {
    const { filename } = await context.params;
    const decoded = decodeURIComponent(filename);
    const { filename: safeName, buffer, sha256 } = await readSqliteBackupBuffer(decoded);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'X-Backup-Sha256': sha256,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Sauvegarde introuvable.';
    const statusCode = msg.includes('invalide') || msg.includes('hors du répertoire') ? 400 : 404;
    return NextResponse.json({ error: msg }, { status: statusCode });
  }
}
