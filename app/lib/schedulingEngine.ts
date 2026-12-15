import type {
  ActiveScheduleEvaluation,
  ComputedScheduleStatus,
  FestiveEventRecord,
  SchedulableItemBase,
  ScheduledPromotionRecord,
  SchedulingConfigBundle,
} from '@/app/types/events';

export const HOTEL_TIMEZONE = 'Africa/Dakar' as const;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

export interface DakarDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  timeStr: string;
  isoLike: string;
}

/**
 * Formats an instant (ms UTC) into exact Africa/Dakar calendar & clock parts.
 */
export function getDakarDateTimeParts(nowMs: number = Date.now()): DakarDateTimeParts {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: HOTEL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = fmt.formatToParts(new Date(safeMs));
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }

  const year = Number(map.year || 1970);
  const month = Number(map.month || 1);
  const day = Number(map.day || 1);
  let hour = Number(map.hour || 0);
  if (hour === 24) hour = 0;
  const minute = Number(map.minute || 0);
  const second = Number(map.second || 0);

  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${year}-${pad(month)}-${pad(day)}`;
  const timeStr = `${pad(hour)}:${pad(minute)}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr,
    timeStr,
    isoLike: `${dateStr}T${timeStr}:${pad(second)}`,
  };
}

/**
 * Parses a YYYY-MM-DD + HH:mm in Africa/Dakar into UTC epoch milliseconds.
 * Note: Africa/Dakar is UTC+00:00 year-round (no DST shifts).
 */
export function parseDakarDateTimeToUtcMs(
  dateStr?: string | null,
  timeStr?: string | null,
  isEndBoundary = false
): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const dm = DATE_RE.exec(dateStr.trim());
  if (!dm) return null;

  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  let hour = isEndBoundary ? 23 : 0;
  let minute = isEndBoundary ? 59 : 0;
  const second = isEndBoundary ? 59 : 0;
  const ms = isEndBoundary ? 999 : 0;

  if (timeStr && typeof timeStr === 'string' && TIME_RE.test(timeStr.trim())) {
    const tm = TIME_RE.exec(timeStr.trim())!;
    const h = Number(tm[1]);
    const m = Number(tm[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hour = h;
      minute = m;
    }
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  return Number.isFinite(utcMs) ? utcMs : null;
}

export function getScheduleWindowMs(
  item: Pick<SchedulableItemBase, 'startDate' | 'endDate' | 'startTime' | 'endTime'>
): {
  startMs: number | null;
  endMs: number | null;
  valid: boolean;
} {
  const startMs = parseDakarDateTimeToUtcMs(item.startDate, item.startTime || '00:00', false);
  const endMs = parseDakarDateTimeToUtcMs(item.endDate, item.endTime || '23:59', true);
  if (startMs === null || endMs === null || endMs < startMs) {
    return { startMs, endMs, valid: false };
  }
  return { startMs, endMs, valid: true };
}

/**
 * Precedence rules:
 * 1) archived -> 'archived'
 * 2) draft -> 'draft' (isolated to Studio)
 * 3) manualOverride === 'force_inactive' -> 'blocked_manual' (strictly overrides auto dates!)
 * 4) manualOverride === 'force_active' -> 'active' (strictly overrides auto dates & autoTriggerEnabled!)
 * 5) autoTriggerEnabled === false -> 'auto_paused' (auto triggering disabled, waits for manual activation)
 * 6) Africa/Dakar date/time check -> 'scheduled' | 'active' | 'expired'
 */
export function computeScheduleStatus(
  item: Pick<
    SchedulableItemBase,
    'startDate' | 'endDate' | 'startTime' | 'endTime' | 'manualState' | 'autoTriggerEnabled' | 'manualOverride'
  >,
  referenceNowMs: number = Date.now()
): ComputedScheduleStatus {
  if (item.manualState === 'archived') return 'archived';
  if (item.manualState === 'draft') return 'draft';

  const override = item.manualOverride || 'auto';
  if (override === 'force_inactive') return 'blocked_manual';
  if (override === 'force_active') return 'active';

  if (item.autoTriggerEnabled === false) return 'auto_paused';

  const { startMs, endMs, valid } = getScheduleWindowMs(item);
  if (!valid || startMs === null || endMs === null) {
    return 'expired';
  }

  if (referenceNowMs < startMs) return 'scheduled';
  if (referenceNowMs > endMs) return 'expired';
  return 'active';
}

export function sortByPriorityAndStart<T extends SchedulableItemBase>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const prioDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (prioDiff !== 0) return prioDiff;

    const winA = getScheduleWindowMs(a);
    const winB = getScheduleWindowMs(b);
    const durA =
      winA.startMs !== null && winA.endMs !== null
        ? winA.endMs - winA.startMs
        : Number.MAX_SAFE_INTEGER;
    const durB =
      winB.startMs !== null && winB.endMs !== null
        ? winB.endMs - winB.startMs
        : Number.MAX_SAFE_INTEGER;
    if (durA !== durB) return durA - durB;

    return (winB.startMs || 0) - (winA.startMs || 0);
  });
}

export function evaluateActiveSchedule(
  bundle: SchedulingConfigBundle,
  referenceNowMs: number = Date.now(),
  options?: { includeDraftIds?: string[] }
): ActiveScheduleEvaluation {
  const includeSet = new Set(options?.includeDraftIds || []);
  const events = Array.isArray(bundle?.events) ? bundle.events : [];
  const promotions = Array.isArray(bundle?.promotions) ? bundle.promotions : [];

  const activeEventsRaw: FestiveEventRecord[] = [];
  const scheduledEventsRaw: FestiveEventRecord[] = [];
  const transitionCandidates: number[] = [];

  for (const ev of events) {
    const effectiveManualState =
      includeSet.has(ev.id) && ev.manualState === 'draft' ? 'published' : ev.manualState;
    const status = computeScheduleStatus(
      { ...ev, manualState: effectiveManualState },
      referenceNowMs
    );
    const { startMs, endMs, valid } = getScheduleWindowMs(ev);
    const isAutoManaged =
      (ev.manualOverride || 'auto') === 'auto' && ev.autoTriggerEnabled !== false;

    if (status === 'active') {
      activeEventsRaw.push(ev);
      if (isAutoManaged && valid && endMs !== null && endMs + 1 > referenceNowMs) {
        transitionCandidates.push(endMs + 1);
      }
    } else if (status === 'scheduled' && valid && startMs !== null) {
      scheduledEventsRaw.push(ev);
      if (isAutoManaged && startMs > referenceNowMs) {
        transitionCandidates.push(startMs);
      }
    }
  }

  const activeEvents = sortByPriorityAndStart(activeEventsRaw);
  const scheduledSorted = [...scheduledEventsRaw].sort((a, b) => {
    const startA = getScheduleWindowMs(a).startMs ?? Number.MAX_SAFE_INTEGER;
    const startB = getScheduleWindowMs(b).startMs ?? Number.MAX_SAFE_INTEGER;
    if (startA !== startB) return startA - startB;
    return (Number(b.priority) || 0) - (Number(a.priority) || 0);
  });

  const activePromotionsRaw: ScheduledPromotionRecord[] = [];
  for (const promo of promotions) {
    const effectiveManualState =
      includeSet.has(promo.id) && promo.manualState === 'draft' ? 'published' : promo.manualState;
    const status = computeScheduleStatus(
      { ...promo, manualState: effectiveManualState },
      referenceNowMs
    );
    const { startMs, endMs, valid } = getScheduleWindowMs(promo);
    const isAutoManaged =
      (promo.manualOverride || 'auto') === 'auto' && promo.autoTriggerEnabled !== false;

    if (status === 'active') {
      activePromotionsRaw.push(promo);
      if (isAutoManaged && valid && endMs !== null && endMs + 1 > referenceNowMs) {
        transitionCandidates.push(endMs + 1);
      }
    } else if (
      isAutoManaged &&
      status === 'scheduled' &&
      valid &&
      startMs !== null &&
      startMs > referenceNowMs
    ) {
      transitionCandidates.push(startMs);
    }
  }

  const activePromotions = sortByPriorityAndStart(activePromotionsRaw);
  const nextTransitionAtMs =
    transitionCandidates.length > 0 ? Math.min(...transitionCandidates) : null;
  const parts = getDakarDateTimeParts(referenceNowMs);

  return {
    timezone: HOTEL_TIMEZONE,
    serverNowMs: referenceNowMs,
    dakarIsoNow: parts.isoLike,
    activeEvent: activeEvents[0] || null,
    activeEvents,
    nextEvent: scheduledSorted[0] || null,
    activePromotions,
    nextTransitionAtMs,
    globalDefaults: bundle?.globalDefaults || {
      defaultVisitorMotion: 'normal',
      disableFestiveOnSensitivePayment: true,
    },
  };
}

/**
 * Checks if a route matches an event or promotion visibility setting.
 */
export function matchesVisibilityScope(
  pathname: string,
  visibility: string,
  disableOnBookingOrPayment = true
): boolean {
  const path = (pathname || '/').toLowerCase();
  const isBookingOrPayment =
    path.startsWith('/booking') ||
    path.startsWith('/verify-reservation');

  if (disableOnBookingOrPayment && isBookingOrPayment) {
    if (visibility !== 'booking_only') {
      return false;
    }
  }

  switch (visibility) {
    case 'home_only':
      return path === '/' || path === '/home' || path === '/home/';
    case 'rooms_and_pricing':
      return (
        path === '/' ||
        path.startsWith('/rooms-suites') ||
        path.startsWith('/room-details') ||
        path.startsWith('/pricing')
      );
    case 'booking_only':
      return path.startsWith('/booking');
    case 'menu_only':
      return path.startsWith('/menu') || path === '/';
    case 'exclude_booking':
      return !isBookingOrPayment;
    case 'all_public':
    default:
      return true;
  }
}

export function formatDakarWindowLabel(
  item: Pick<SchedulableItemBase, 'startDate' | 'endDate' | 'startTime' | 'endTime'>
): string {
  const fmtDate = (d: string) => {
    const m = DATE_RE.exec(d);
    if (!m) return d;
    return `${m[3]}/${m[2]}/${m[1]}`;
  };
  return `${fmtDate(item.startDate)} ${item.startTime || '00:00'} → ${fmtDate(item.endDate)} ${item.endTime || '23:59'}`;
}
