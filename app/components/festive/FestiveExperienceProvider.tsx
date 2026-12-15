'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import type {
  ActiveScheduleEvaluation,
  FestiveEventRecord,
  VisitorMotionPreference,
} from '@/app/types/events';
import { matchesVisibilityScope } from '@/app/lib/schedulingEngine';
import { getFestiveFontStack } from '@/app/lib/festiveThemeUtils';
import FestiveCanvasOverlay from './FestiveCanvasOverlay';
import FestiveBannerAndPromoLayer from './FestiveBannerAndPromoLayer';

const MOTION_PREF_KEY = 'lepays_motion_pref';

function subscribeMotionPref(cb: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', cb);
  window.addEventListener('lepays-motion-pref-change', cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener('lepays-motion-pref-change', cb);
  };
}

function readMotionPrefSnapshot(defaultPref: VisitorMotionPreference): VisitorMotionPreference {
  if (typeof window === 'undefined') return defaultPref;
  try {
    const val = window.localStorage.getItem(MOTION_PREF_KEY);
    if (val === 'normal' || val === 'subtle' || val === 'off') return val;
  } catch {
    // ignore storage read error
  }
  return defaultPref;
}

function buildEvaluationFingerprint(ev: ActiveScheduleEvaluation): string {
  const promoSig = (ev.activePromotions || [])
    .map((p) => `${p.id}:${p.updatedAt}`)
    .join(',');
  return [
    ev.activeEvent?.id || 'none',
    ev.activeEvent?.updatedAt || '',
    ev.nextEvent?.id || 'none',
    ev.nextTransitionAtMs || 0,
    ev.globalDefaults?.defaultVisitorMotion || 'normal',
    ev.globalDefaults?.disableFestiveOnSensitivePayment ? '1' : '0',
    promoSig,
  ].join('|');
}

interface FestiveContextValue {
  evaluation: ActiveScheduleEvaluation;
  activeEvent: FestiveEventRecord | null;
  motionPref: VisitorMotionPreference;
  setMotionPref: (next: VisitorMotionPreference) => void;
  refreshSchedule: () => Promise<void>;
}

const FestiveContext = createContext<FestiveContextValue | null>(null);

export function useFestiveExperience() {
  return useContext(FestiveContext);
}

interface FestiveExperienceProviderProps {
  initialEvaluation: ActiveScheduleEvaluation;
  children: React.ReactNode;
}

export default function FestiveExperienceProvider({
  initialEvaluation,
  children,
}: FestiveExperienceProviderProps) {
  const pathname = usePathname() || '/';
  const [evaluation, setEvaluation] = useState<ActiveScheduleEvaluation>(initialEvaluation);
  const fingerprintRef = useRef<string>(buildEvaluationFingerprint(initialEvaluation));
  const clockOffsetMsRef = useRef<number>(0);

  useEffect(() => {
    clockOffsetMsRef.current = initialEvaluation.serverNowMs - Date.now();
  }, [initialEvaluation.serverNowMs]);

  const defaultPref = evaluation.globalDefaults?.defaultVisitorMotion || 'normal';
  const motionPref = useSyncExternalStore(
    subscribeMotionPref,
    () => readMotionPrefSnapshot(defaultPref),
    () => defaultPref
  );

  const setMotionPref = useCallback((next: VisitorMotionPreference) => {
    try {
      window.localStorage.setItem(MOTION_PREF_KEY, next);
      window.dispatchEvent(new Event('lepays-motion-pref-change'));
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/events/active/', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; evaluation?: ActiveScheduleEvaluation };
      if (data?.ok && data.evaluation) {
        clockOffsetMsRef.current = data.evaluation.serverNowMs - Date.now();
        const nextFp = buildEvaluationFingerprint(data.evaluation);
        // Never restart an already-running event animation unnecessarily on background polls
        if (nextFp !== fingerprintRef.current) {
          fingerprintRef.current = nextFp;
          setEvaluation(data.evaluation);
        }
      }
    } catch {
      // Silently preserve last known safe state if transient offline
    }
  }, []);

  // Autonomous exact transition timer (Africa/Dakar) + 30s heartbeat + 5s boundary watchdog
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const intervalId = window.setInterval(() => {
      void refreshSchedule();
    }, 30_000);

    let transitionTimerId: number | null = null;
    if (evaluation.nextTransitionAtMs) {
      const estimatedNow = Date.now() + clockOffsetMsRef.current;
      const deltaMs = evaluation.nextTransitionAtMs - estimatedNow;
      if (deltaMs <= 0) {
        transitionTimerId = window.setTimeout(() => {
          void refreshSchedule();
        }, 120);
      } else if (deltaMs < 24 * 60 * 60 * 1000) {
        transitionTimerId = window.setTimeout(() => {
          void refreshSchedule();
        }, deltaMs + 120);
      }
    }

    const boundaryWatchdog = window.setInterval(() => {
      if (!evaluation.nextTransitionAtMs) return;
      const estimatedNow = Date.now() + clockOffsetMsRef.current;
      if (estimatedNow >= evaluation.nextTransitionAtMs) {
        void refreshSchedule();
      }
    }, 5_000);

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshSchedule();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.clearInterval(boundaryWatchdog);
      if (transitionTimerId !== null) {
        window.clearTimeout(transitionTimerId);
      }
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, [evaluation.nextTransitionAtMs, refreshSchedule]);

  const isAdminRoute = pathname.startsWith('/lepays-dsb');
  const isSensitiveRoute =
    pathname.startsWith('/booking') || pathname.startsWith('/verify-reservation');

  const disableFestiveOnSensitive =
    evaluation.globalDefaults?.disableFestiveOnSensitivePayment !== false;

  const activeEvent =
    !isAdminRoute &&
    evaluation.activeEvent &&
    matchesVisibilityScope(
      pathname,
      evaluation.activeEvent.visibility,
      disableFestiveOnSensitive
    )
      ? evaluation.activeEvent
      : null;

  const visiblePromotions = isAdminRoute
    ? []
    : evaluation.activePromotions.filter((promo) =>
        matchesVisibilityScope(pathname, promo.visibility, false)
      );

  // Sync full festive CSS variables & intensity metadata on <html> and restore cleanly on expiration
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (activeEvent) {
      const normalizedIntensity =
        activeEvent.theme.intensity === 'normal'
          ? 'balanced'
          : activeEvent.theme.intensity || 'balanced';
      root.setAttribute('data-festive-event', activeEvent.slug);
      root.setAttribute('data-festive-intensity', normalizedIntensity);
      root.style.setProperty('--festive-primary', activeEvent.theme.primaryColor);
      root.style.setProperty('--festive-secondary', activeEvent.theme.secondaryColor);
      root.style.setProperty('--festive-accent', activeEvent.theme.accentColor);
      root.style.setProperty('--festive-banner-bg', activeEvent.theme.bannerBgColor);
      root.style.setProperty('--festive-banner-text', activeEvent.theme.bannerTextColor);
      root.style.setProperty(
        '--festive-font-display',
        getFestiveFontStack(activeEvent.theme.fontFamily)
      );
    } else {
      root.removeAttribute('data-festive-event');
      root.removeAttribute('data-festive-intensity');
      root.style.removeProperty('--festive-primary');
      root.style.removeProperty('--festive-secondary');
      root.style.removeProperty('--festive-accent');
      root.style.removeProperty('--festive-banner-bg');
      root.style.removeProperty('--festive-banner-text');
      root.style.removeProperty('--festive-font-display');
    }
  }, [activeEvent]);

  return (
    <FestiveContext.Provider
      value={{
        evaluation,
        activeEvent,
        motionPref,
        setMotionPref,
        refreshSchedule,
      }}
    >
      {!isAdminRoute && (
        <FestiveBannerAndPromoLayer
          activeEvent={activeEvent}
          activePromotions={visiblePromotions}
          motionPref={motionPref}
          onChangeMotionPref={setMotionPref}
          isSensitiveRoute={isSensitiveRoute}
        />
      )}
      {!isAdminRoute && activeEvent && !(isSensitiveRoute && disableFestiveOnSensitive) && (
        <FestiveCanvasOverlay theme={activeEvent.theme} motionPref={motionPref} />
      )}
      {children}
    </FestiveContext.Provider>
  );
}
