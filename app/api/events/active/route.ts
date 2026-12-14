import { NextResponse } from 'next/server';
import { getSiteContent } from '@/app/lib/siteContent';
import { evaluateActiveSchedule } from '@/app/lib/schedulingEngine';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const content = await getSiteContent();
    const evaluation = evaluateActiveSchedule(content.festiveConfig, Date.now());

    return NextResponse.json(
      {
        ok: true,
        evaluation,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err) {
    console.error('[API /events/active GET] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Impossible de charger la programmation événementielle.' },
      { status: 500 }
    );
  }
}
