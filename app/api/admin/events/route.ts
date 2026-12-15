import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getAdminSession } from '@/app/lib/adminAuth';
import { isSameOriginAdminRequest } from '@/app/lib/reservationVerification.server';
import { getSiteContent, saveSiteContent } from '@/app/lib/siteContent';
import { mergeSchedulingConfigBundle } from '@/app/lib/festivePresets';
import { evaluateActiveSchedule } from '@/app/lib/schedulingEngine';
import { appendAuditLog } from '@/app/lib/reservationsStore.server';
import type {
  AnimationIntensity,
  FestiveFontKey,
  ManualOverrideMode,
  SchedulingConfigBundle,
} from '@/app/types/events';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

const VALID_OVERRIDE_MODES: ManualOverrideMode[] = ['auto', 'force_active', 'force_inactive'];
const VALID_FONT_KEYS: FestiveFontKey[] = [
  'default',
  'playfair',
  'cormorant',
  'cinzel',
  'marcellus',
  'outfit',
];

function sanitizeColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && HEX_COLOR_RE.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function sanitizeSafeUrl(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return fallback;
}

function sanitizeOverrideMode(val: unknown): ManualOverrideMode {
  if (typeof val === 'string' && (VALID_OVERRIDE_MODES as string[]).includes(val)) {
    return val as ManualOverrideMode;
  }
  return 'auto';
}

function sanitizeIntensity(val: unknown): AnimationIntensity {
  if (val === 'subtle' || val === 'balanced' || val === 'immersive') return val;
  if (val === 'normal') return 'balanced';
  return 'balanced';
}

function sanitizeFontKey(val: unknown): FestiveFontKey {
  if (typeof val === 'string' && (VALID_FONT_KEYS as string[]).includes(val)) {
    return val as FestiveFontKey;
  }
  return 'playfair';
}

function sanitizeBundle(
  incoming: Partial<SchedulingConfigBundle>,
  current: SchedulingConfigBundle
): SchedulingConfigBundle {
  const merged = mergeSchedulingConfigBundle(current, incoming);
  const nowIso = new Date().toISOString();

  merged.events = merged.events.map((ev) => ({
    ...ev,
    name: String(ev.name || 'Événement').trim().slice(0, 140),
    description: String(ev.description || '').trim().slice(0, 600),
    startDate: DATE_RE.test(String(ev.startDate || '')) ? ev.startDate : '2026-12-01',
    endDate: DATE_RE.test(String(ev.endDate || '')) ? ev.endDate : '2026-12-31',
    startTime: TIME_RE.test(String(ev.startTime || '')) ? ev.startTime : '00:00',
    endTime: TIME_RE.test(String(ev.endTime || '')) ? ev.endTime : '23:59',
    priority: Math.max(0, Math.min(999, Math.round(Number(ev.priority) || 0))),
    autoTriggerEnabled: ev.autoTriggerEnabled !== false,
    manualOverride: sanitizeOverrideMode(ev.manualOverride),
    theme: {
      ...ev.theme,
      primaryColor: sanitizeColor(ev.theme.primaryColor, '#5A0A0A'),
      secondaryColor: sanitizeColor(ev.theme.secondaryColor, '#9A6B1E'),
      accentColor: sanitizeColor(ev.theme.accentColor, '#E5B869'),
      bannerBgColor: sanitizeColor(ev.theme.bannerBgColor, '#1F1915'),
      bannerTextColor: sanitizeColor(ev.theme.bannerTextColor, '#FAF8F5'),
      bannerTitle: String(ev.theme.bannerTitle || '').trim().slice(0, 160),
      bannerSubtitle: String(ev.theme.bannerSubtitle || '').trim().slice(0, 320),
      bannerCtaText: String(ev.theme.bannerCtaText || '').trim().slice(0, 60),
      bannerCtaLink: sanitizeSafeUrl(ev.theme.bannerCtaLink, '/booking/'),
      bannerImage: sanitizeSafeUrl(ev.theme.bannerImage, ''),
      decorationGifUrl: sanitizeSafeUrl(ev.theme.decorationGifUrl, ''),
      fontFamily: sanitizeFontKey(ev.theme.fontFamily),
      headerEmoji: String(ev.theme.headerEmoji || '').trim().slice(0, 16),
      headerBadgeText: String(ev.theme.headerBadgeText || '').trim().slice(0, 48),
      headerThemed: ev.theme.headerThemed !== false,
      intensity: sanitizeIntensity(ev.theme.intensity),
    },
    updatedAt: ev.updatedAt || nowIso,
  }));

  merged.promotions = merged.promotions.map((p) => {
    const rawPct = Number(p.commercialRule?.discountValue || 0);
    const clampedValue =
      p.commercialRule?.discountType === 'percent'
        ? Math.max(0, Math.min(70, Math.round(rawPct)))
        : Math.max(0, Math.round(rawPct));

    return {
      ...p,
      title: String(p.title || 'Offre').trim().slice(0, 140),
      description: String(p.description || '').trim().slice(0, 600),
      startDate: DATE_RE.test(String(p.startDate || '')) ? p.startDate : '2026-12-01',
      endDate: DATE_RE.test(String(p.endDate || '')) ? p.endDate : '2026-12-31',
      startTime: TIME_RE.test(String(p.startTime || '')) ? p.startTime : '00:00',
      endTime: TIME_RE.test(String(p.endTime || '')) ? p.endTime : '23:59',
      priority: Math.max(0, Math.min(999, Math.round(Number(p.priority) || 0))),
      autoTriggerEnabled: p.autoTriggerEnabled !== false,
      manualOverride: sanitizeOverrideMode(p.manualOverride),
      display: {
        ...p.display,
        badgeLabel: String(p.display?.badgeLabel || '').trim().slice(0, 50),
        ctaText: String(p.display?.ctaText || '').trim().slice(0, 50),
        ctaLink: sanitizeSafeUrl(p.display?.ctaLink, '/booking/'),
        imageUrl: sanitizeSafeUrl(p.display?.imageUrl, ''),
        accentColor: sanitizeColor(p.display?.accentColor, '#5A0A0A'),
        textColor: sanitizeColor(p.display?.textColor, '#FAF8F5'),
        minDwellSeconds: Math.max(10, Math.min(120, Math.round(Number(p.display?.minDwellSeconds) || 12))),
      },
      commercialRule: {
        ...p.commercialRule,
        discountValue: clampedValue,
        promoCode: p.commercialRule?.promoCode
          ? String(p.commercialRule.promoCode).trim().toUpperCase().slice(0, 32)
          : undefined,
        minNights: Math.max(1, Math.min(60, Math.round(Number(p.commercialRule?.minNights) || 1))),
      },
      updatedAt: p.updatedAt || nowIso,
    };
  });

  merged.updatedAt = nowIso;
  return merged;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  const content = await getSiteContent();
  const evaluation = evaluateActiveSchedule(content.festiveConfig, Date.now());
  return NextResponse.json({
    ok: true,
    festiveConfig: content.festiveConfig,
    evaluation,
  });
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
    const body = (await req.json()) as { festiveConfig?: Partial<SchedulingConfigBundle> };
    const incoming = body?.festiveConfig;
    if (!incoming || typeof incoming !== 'object') {
      return NextResponse.json(
        { error: 'Configuration événementielle manquante.' },
        { status: 400 }
      );
    }

    const current = await getSiteContent();
    const sanitized = sanitizeBundle(incoming, current.festiveConfig);
    const updated = await saveSiteContent({ festiveConfig: sanitized }, session.email);
    const evaluation = evaluateActiveSchedule(updated.festiveConfig, Date.now());

    await appendAuditLog({
      action: 'system.festive_events_updated',
      actorEmail: session.email,
      actorRole: 'admin',
      details: `Mise à jour de la programmation événementielle & commerciale (${updated.festiveConfig.events.length} événements, ${updated.festiveConfig.promotions.length} promotions).`,
    }).catch(() => {});

    revalidatePath('/', 'layout');

    return NextResponse.json({
      ok: true,
      festiveConfig: updated.festiveConfig,
      evaluation,
    });
  } catch (err) {
    console.error('[API /admin/events PUT] error:', err);
    return NextResponse.json(
      { error: 'Impossible de sauvegarder la programmation événementielle.' },
      { status: 400 }
    );
  }
}
