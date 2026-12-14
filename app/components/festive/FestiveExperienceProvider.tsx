'use client';

import React, { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import type {
  ActiveScheduleEvaluation,
  VisitorMotionPreference,
} from '@/app/types/events';
import { matchesVisibilityScope } from '@/app/lib/schedulingEngine';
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

interface FestiveContextValue {
  evaluation: ActiveScheduleEvaluation;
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
        setEvaluation(data.evaluation);
      }
    } catch {
      // Silently preserve last known safe state if transient offline
    }
  }, []);

  // Autonomous exact transition timer (Africa/Dakar) + 60s drift heartbeat — zero cron job required
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const intervalId = window.setInterval(() => {
      void refreshSchedule();
    }, 60_000);

    let transitionTimerId: number | null = null;
    if (evaluation.nextTransitionAtMs && evaluation.serverNowMs) {
      const deltaMs = evaluation.nextTransitionAtMs - evaluation.serverNowMs;
      if (deltaMs > 0 && deltaMs < 24 * 60 * 60 * 1000) {
        transitionTimerId = window.setTimeout(() => {
          void refreshSchedule();
        }, deltaMs + 120);
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshSchedule();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      if (transitionTimerId !== null) {
        window.clearTimeout(transitionTimerId);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [evaluation.nextTransitionAtMs, evaluation.serverNowMs, refreshSchedule]);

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

  // Sync subtle CSS theme hook cleanly and restore on expiration
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (activeEvent) {
      root.setAttribute('data-festive-event', activeEvent.slug);
      root.style.setProperty('--festive-primary', activeEvent.theme.primaryColor);
      root.style.setProperty('--festive-secondary', activeEvent.theme.secondaryColor);
      root.style.setProperty('--festive-accent', activeEvent.theme.accentColor);
    } else {
      root.removeAttribute('data-festive-event');
      root.style.removeProperty('--festive-primary');
      root.style.removeProperty('--festive-secondary');
      root.style.removeProperty('--festive-accent');
    }
  }, [activeEvent]);

  return (
    <FestiveContext.Provider
      value={{
        evaluation,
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
