'use client';

import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  MessageCircle,
  Monitor,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import type {
  AnimationControlsConfig,
  ComputedScheduleStatus,
  FestiveEventRecord,
  ScheduledPromotionRecord,
  VisitorMotionPreference,
} from '@/app/types/events';
import {
  computeScheduleStatus,
  evaluateActiveSchedule,
  getDakarDateTimeParts,
  getScheduleWindowMs,
  parseDakarDateTimeToUtcMs,
} from '@/app/lib/schedulingEngine';
import FestiveCanvasOverlay from '@/app/components/festive/FestiveCanvasOverlay';
import FestiveBannerAndPromoLayer from '@/app/components/festive/FestiveBannerAndPromoLayer';

interface FestivePreviewStudioProps {
  eventToPreview: FestiveEventRecord;
  promotions: ScheduledPromotionRecord[];
  onUpdateEventDraft?: (next: FestiveEventRecord) => void;
}

const STATUS_LABELS: Record<
  ComputedScheduleStatus,
  { label: string; cls: string }
> = {
  draft: {
    label: 'Brouillon (isolé)',
    cls: 'bg-stone-100 text-stone-700 border-stone-200',
  },
  scheduled: {
    label: 'Programmé (futur)',
    cls: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  active: {
    label: 'Actif (en ligne)',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  expired: {
    label: 'Expiré (restauré)',
    cls: 'bg-red-50 text-red-800 border-red-200',
  },
  archived: {
    label: 'Archivé',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const QUICK_TOGGLES: Array<{ key: keyof AnimationControlsConfig; label: string }> = [
  { key: 'floatingParticles', label: 'Particules' },
  { key: 'snowflakes', label: 'Flocons' },
  { key: 'stars', label: 'Étoiles' },
  { key: 'hearts', label: 'Cœurs' },
  { key: 'flowers', label: 'Fleurs' },
  { key: 'lanterns', label: 'Lanternes' },
  { key: 'confetti', label: 'Confettis' },
  { key: 'animatedCharacters', label: 'Personnage SVG' },
  { key: 'lightEffects', label: 'Halo lumineux' },
  { key: 'animatedBanners', label: 'Bannière' },
  { key: 'sectionAnimations', label: 'Sections' },
  { key: 'backgroundDecorations', label: 'Fond décoré' },
];

export default function FestivePreviewStudio({
  eventToPreview,
  promotions,
  onUpdateEventDraft,
}: FestivePreviewStudioProps) {
  const [fallbackNowMs] = useState<number>(() => Date.now());
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [motionPref, setMotionPref] = useState<VisitorMotionPreference>('normal');
  const [simDate, setSimDate] = useState(() => getDakarDateTimeParts().dateStr);
  const [simTime, setSimTime] = useState(() => getDakarDateTimeParts().timeStr);
  const [forceVisualPreview, setForceVisualPreview] = useState(true);
  const [ctaClicks, setCtaClicks] = useState(0);

  const simulatedNowMs = useMemo(() => {
    return parseDakarDateTimeToUtcMs(simDate, simTime, false) ?? fallbackNowMs;
  }, [simDate, simTime, fallbackNowMs]);

  const simulatedDakarParts = useMemo(
    () => getDakarDateTimeParts(simulatedNowMs),
    [simulatedNowMs]
  );

  // Real status in Africa/Dakar at the simulated instant
  const realComputedStatus = useMemo(
    () => computeScheduleStatus(eventToPreview, simulatedNowMs),
    [eventToPreview, simulatedNowMs]
  );

  // Hypothetical status if manualState were 'published' (to verify start/end window on drafts)
  const windowStatusIfPublished = useMemo(
    () =>
      computeScheduleStatus(
        { ...eventToPreview, manualState: 'published' },
        simulatedNowMs
      ),
    [eventToPreview, simulatedNowMs]
  );

  const shouldRenderFestiveLayer = forceVisualPreview
    ? eventToPreview.manualState !== 'archived'
    : realComputedStatus === 'active';

  const simulatedPromos = useMemo(() => {
    const evalRes = evaluateActiveSchedule(
      {
        timezone: 'Africa/Dakar',
        events: [eventToPreview],
        promotions,
        globalDefaults: {
          defaultVisitorMotion: 'normal',
          disableFestiveOnSensitivePayment: true,
        },
      },
      simulatedNowMs
    );
    return evalRes.activePromotions;
  }, [eventToPreview, promotions, simulatedNowMs]);

  const setSimFromTimestamp = (ms: number) => {
    const p = getDakarDateTimeParts(ms);
    setSimDate(p.dateStr);
    setSimTime(p.timeStr);
  };

  const applyTimePreset = (kind: 'now' | 'before' | 'during' | 'after') => {
    if (kind === 'now') {
      setSimFromTimestamp(Date.now());
      return;
    }
    const { startMs, endMs } = getScheduleWindowMs(eventToPreview);
    if (kind === 'before' && startMs !== null) {
      setSimFromTimestamp(startMs - 3600_000);
    } else if (kind === 'during' && startMs !== null && endMs !== null) {
      setSimFromTimestamp(Math.round((startMs + endMs) / 2));
    } else if (kind === 'after' && endMs !== null) {
      setSimFromTimestamp(endMs + 3600_000);
    }
  };

  const toggleAnimation = (key: keyof AnimationControlsConfig) => {
    if (!onUpdateEventDraft) return;
    onUpdateEventDraft({
      ...eventToPreview,
      theme: {
        ...eventToPreview.theme,
        animations: {
          ...eventToPreview.theme.animations,
          [key]: !eventToPreview.theme.animations[key],
        },
      },
    });
  };

  const statusMeta = STATUS_LABELS[realComputedStatus];
  const windowMeta = STATUS_LABELS[windowStatusIfPublished];

  return (
    <div className="space-y-4">
      {/* Studio Control Toolbar */}
      <div className="rounded-2xl bg-white border border-[#E6E2DA] p-4 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F6516]">
              <Eye className="w-3.5 h-3.5" />
              <span>Studio de prévisualisation isolé · Sans impact public</span>
            </div>
            <h3 className="font-dsb-serif text-base sm:text-lg font-semibold text-[#1C1714] m-0">
              {eventToPreview.name}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Viewport Switcher */}
            <div
              role="group"
              aria-label="Format d'écran simulé"
              className="inline-flex items-center rounded-xl bg-[#F4F1EA] p-1 border border-[#E6E2DA]"
            >
              {(
                [
                  { id: 'desktop', label: 'Ordinateur', Icon: Monitor },
                  { id: 'tablet', label: 'Tablette', Icon: Tablet },
                  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                ] as const
              ).map((mode) => {
                const active = viewportMode === mode.id;
                const IconComp = mode.Icon;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewportMode(mode.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border-0 cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1F1915] text-[#E5B869] shadow-2xs'
                        : 'bg-transparent text-[#5E544B] hover:text-[#1C1714]'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Visitor Accessibility Sim */}
            <select
              aria-label="Mode d'animation visiteur simulé"
              value={motionPref}
              onChange={(e) => setMotionPref(e.target.value as VisitorMotionPreference)}
              className="min-h-[40px] rounded-xl border border-[#DED8CE] bg-[#FAF8F5] px-3 text-xs font-semibold text-[#1C1714]"
            >
              <option value="normal">Visiteur : Normales</option>
              <option value="subtle">Visiteur : Discrètes</option>
              <option value="off">Visiteur : Désactivées</option>
            </select>
          </div>
        </div>

        {/* Date & Time Simulator (Africa/Dakar) */}
        <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1714]">
              <CalendarClock className="w-4 h-4 text-[#8F6516]" />
              <span>Horloge simulée (Africa/Dakar) :</span>
            </span>
            <input
              type="date"
              aria-label="Date simulée"
              value={simDate}
              onChange={(e) => setSimDate(e.target.value)}
              className="min-h-[36px] rounded-lg border border-[#DED8CE] bg-white px-2.5 text-xs font-dsb-mono text-[#1C1714]"
            />
            <input
              type="time"
              aria-label="Heure simulée"
              value={simTime}
              onChange={(e) => setSimTime(e.target.value)}
              className="min-h-[36px] rounded-lg border border-[#DED8CE] bg-white px-2.5 text-xs font-dsb-mono text-[#1C1714]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyTimePreset('now')}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#F2ECE1] text-[11px] font-semibold text-[#1C1714] cursor-pointer"
            >
              Maintenant
            </button>
            <button
              type="button"
              onClick={() => applyTimePreset('before')}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#F2ECE1] text-[11px] font-semibold text-[#1C1714] cursor-pointer"
            >
              Avant début
            </button>
            <button
              type="button"
              onClick={() => applyTimePreset('during')}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#F2ECE1] text-[11px] font-semibold text-[#1C1714] cursor-pointer"
            >
              Pendant
            </button>
            <button
              type="button"
              onClick={() => applyTimePreset('after')}
              className="min-h-[32px] px-2.5 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#F2ECE1] text-[11px] font-semibold text-[#1C1714] cursor-pointer"
            >
              Après fin
            </button>
          </div>
        </div>

        {/* Status Verification Strip + Instant Preview Mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#6B6056]">Statut à l&apos;instant simulé :</span>
            <span className={`px-2.5 py-1 rounded-lg border font-semibold ${statusMeta.cls}`}>
              {statusMeta.label}
            </span>
            {eventToPreview.manualState === 'draft' && (
              <span className={`px-2.5 py-1 rounded-lg border font-medium ${windowMeta.cls}`}>
                Si publié : {windowMeta.label}
              </span>
            )}
            <span className="font-dsb-mono text-[11px] text-[#7A6F64] tabular-nums">
              {simulatedDakarParts.dateStr} · {simulatedDakarParts.timeStr} GMT
            </span>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-[#1C1714] m-0">
            <input
              type="checkbox"
              checked={forceVisualPreview}
              onChange={(e) => setForceVisualPreview(e.target.checked)}
              className="accent-[#5A0A0A] w-4 h-4"
            />
            <span>Forcer l&apos;aperçu du thème (même en brouillon ou hors dates)</span>
          </label>
        </div>

        {/* Quick Live Effect Checkboxes inside Studio */}
        {onUpdateEventDraft && (
          <div className="pt-2 border-t border-[#EFEAE0]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#7A6F64] mb-2">
              Réglage instantané des animations dans le Studio
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TOGGLES.map((t) => {
                const enabled = Boolean(eventToPreview.theme.animations[t.key]);
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => toggleAnimation(t.key)}
                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      enabled
                        ? 'bg-[#5A0A0A] text-white border-[#5A0A0A]'
                        : 'bg-[#FAF8F5] text-[#5E544B] border-[#E6E2DA] hover:bg-[#EFECE4]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Isolated Storefront Viewport Sandbox */}
      <div className="rounded-2xl bg-[#ECE7DD] border border-[#DDD5C7] p-3 sm:p-5 overflow-hidden">
        <div
          className={`mx-auto transition-all duration-300 bg-[#FAF8F5] border border-[#D8D0C2] shadow-2xl overflow-hidden relative ${
            viewportMode === 'mobile'
              ? 'max-w-[390px] rounded-[28px] border-[6px] border-[#1F1915]'
              : viewportMode === 'tablet'
                ? 'max-w-[768px] rounded-2xl'
                : 'w-full rounded-2xl'
          }`}
        >
          {/* Active Festive Overlay inside Studio Container ONLY */}
          {shouldRenderFestiveLayer && (
            <FestiveCanvasOverlay
              theme={eventToPreview.theme}
              motionPref={motionPref}
              viewportMode={viewportMode}
              contained={true}
            />
          )}

          {/* Slim Celebratory Banner */}
          <FestiveBannerAndPromoLayer
            activeEvent={shouldRenderFestiveLayer ? eventToPreview : null}
            activePromotions={simulatedPromos}
            motionPref={motionPref}
            onChangeMotionPref={setMotionPref}
            contained={true}
          />

          {/* Simulated Hotel Header */}
          <div className="relative z-10 bg-white/95 border-b border-[#E6E2DC] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="w-8 h-8 rounded-lg text-white font-dsb-serif text-xs font-bold inline-flex items-center justify-center"
                style={{
                  backgroundColor: shouldRenderFestiveLayer
                    ? eventToPreview.theme.primaryColor
                    : '#5A0A0A',
                }}
              >
                LP
              </span>
              <div>
                <div className="text-xs sm:text-sm font-bold text-[#1C1714] leading-tight">
                  Hôtel Le Pays · Sendou
                </div>
                <div className="text-[10px] text-[#7A6F64]">
                  {shouldRenderFestiveLayer ? eventToPreview.name : 'Identité permanente de l’hôtel'}
                </div>
              </div>
            </div>

            {viewportMode !== 'mobile' && (
              <div className="flex items-center gap-4 text-[11px] font-medium text-[#5E544B]">
                <span>Accueil</span>
                <span>Chambres</span>
                <span>Menu</span>
                <span>Contact</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCtaClicks((c) => c + 1)}
              className="min-h-[34px] px-3 rounded-lg text-white text-[11px] font-semibold border-0 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: shouldRenderFestiveLayer
                  ? eventToPreview.theme.primaryColor
                  : '#5A0A0A',
              }}
            >
              Réserver
            </button>
          </div>

          {/* Simulated Hero Showcase */}
          <div
            className="relative z-10 px-5 sm:px-8 py-10 sm:py-14 text-white transition-all duration-500"
            style={{
              background: shouldRenderFestiveLayer
                ? `linear-gradient(135deg, ${eventToPreview.theme.bannerBgColor} 0%, ${eventToPreview.theme.primaryColor} 100%)`
                : 'linear-gradient(135deg, #1F1915 0%, #5A0A0A 100%)',
            }}
          >
            <div className="max-w-xl space-y-3 relative z-20">
              <div
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]"
                style={{
                  color: shouldRenderFestiveLayer
                    ? eventToPreview.theme.accentColor
                    : '#E5B869',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sendou · Littoral de Dakar</span>
              </div>
              <h4 className="font-dsb-serif text-xl sm:text-3xl font-semibold text-white m-0 leading-tight">
                {shouldRenderFestiveLayer
                  ? eventToPreview.theme.bannerTitle || eventToPreview.name
                  : 'L’art de recevoir entre calme, piscine et océan'}
              </h4>
              <p className="text-xs sm:text-sm text-white/85 m-0 leading-relaxed">
                {shouldRenderFestiveLayer
                  ? eventToPreview.theme.bannerSubtitle || eventToPreview.description
                  : 'Chambres climatisées, suites confort et gastronomie locale à Sendou.'}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setCtaClicks((c) => c + 1)}
                  className="min-h-[40px] px-4 rounded-xl text-xs font-semibold border-0 cursor-pointer"
                  style={{
                    backgroundColor: shouldRenderFestiveLayer
                      ? eventToPreview.theme.accentColor
                      : '#E5B869',
                    color: '#1C1714',
                  }}
                >
                  {shouldRenderFestiveLayer
                    ? eventToPreview.theme.bannerCtaText || 'Réserver maintenant'
                    : 'Réserver votre séjour'}
                </button>
                <button
                  type="button"
                  onClick={() => setCtaClicks((c) => c + 1)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/20 text-white text-xs font-semibold border border-white/30 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          </div>

          {/* Simulated Content & Non-Obstruction Test */}
          <div className="relative z-10 p-5 space-y-4">
            <div
              className={`grid gap-3 ${
                viewportMode === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              <div className="rounded-xl bg-white border border-[#E6E2DC] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#1C1714]">
                  <span className="inline-flex items-center gap-1.5">
                    <BedDouble className="w-4 h-4 text-[#8F6516]" />
                    <span>Chambre Double Climatisée</span>
                  </span>
                  <span className="font-dsb-mono text-[#5A0A0A]">25 000 FCFA</span>
                </div>
                <p className="text-[11px] text-[#6B6056] m-0">
                  Vérifiez la lisibilité des tarifs et du contraste par-dessus les décors.
                </p>
              </div>

              <div className="rounded-xl bg-white border border-[#E6E2DC] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#1C1714]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Test d&apos;ergonomie CTA</span>
                  </span>
                  <span className="font-dsb-mono text-[11px] text-[#6B6056]">
                    {ctaClicks} clic(s)
                  </span>
                </div>
                <p className="text-[11px] text-[#6B6056] m-0">
                  {simulatedPromos.length > 0
                    ? `${simulatedPromos.length} promotion(s) active(s) à cette date.`
                    : 'Aucune promotion active à cette date simulée.'}
                </p>
              </div>
            </div>

            {!shouldRenderFestiveLayer && (
              <div className="rounded-xl bg-white border border-[#E6E2DC] px-3.5 py-2.5 text-xs text-[#5E544B] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#8F6516] shrink-0" />
                <span>
                  À la date simulée ({simulatedDakarParts.dateStr} {simulatedDakarParts.timeStr}),
                  cet événement n&apos;est pas actif : le site affiche l&apos;identité permanente de
                  l&apos;Hôtel Le Pays sans surcharge visuelle.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
