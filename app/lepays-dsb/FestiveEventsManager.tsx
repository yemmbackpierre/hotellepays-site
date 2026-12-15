'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Loader2,
  Megaphone,
  Palette,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  AnimationControlsConfig,
  AnimationIntensity,
  CelebrationCategory,
  CharacterThemeKey,
  ComputedScheduleStatus,
  DecorationPresetKey,
  EventVisibilityScope,
  FestiveEventRecord,
  FestiveFontKey,
  LightEffectStyle,
  ManualOverrideMode,
  PromotionCategory,
  PromotionKind,
  PromotionVisibilityScope,
  ScheduledManualState,
  ScheduledPromotionRecord,
  SchedulingConfigBundle,
  TargetRoomCategory,
  VisitorMotionPreference,
} from '@/app/types/events';
import {
  createBlankFestiveEvent,
  createBlankPromotion,
  PRESET_FESTIVE_EVENTS,
} from '@/app/lib/festivePresets';
import {
  computeScheduleStatus,
  evaluateActiveSchedule,
  formatDakarWindowLabel,
} from '@/app/lib/schedulingEngine';
import { FESTIVE_FONT_OPTIONS } from '@/app/lib/festiveThemeUtils';
import { cardClass, ImageField, inputClass, labelClass } from './template_part/utils';
import FestivePreviewStudio from './FestivePreviewStudio';

interface FestiveEventsManagerProps {
  initialConfig: SchedulingConfigBundle;
  onConfigSaved: (next: SchedulingConfigBundle) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

type ManagerSubTab = 'events' | 'promotions' | 'studio';

const ANIMATION_FIELDS: Array<{
  key: keyof AnimationControlsConfig;
  label: string;
  hint: string;
}> = [
  { key: 'floatingParticles', label: 'Particules flottantes', hint: 'Halo lumineux subtil' },
  { key: 'snowflakes', label: 'Flocons', hint: 'Chute douce (Noël / Hiver)' },
  { key: 'stars', label: 'Étoiles', hint: 'Scintillement céleste' },
  { key: 'hearts', label: 'Cœurs', hint: 'Ascension douce (Saint-Valentin)' },
  { key: 'flowers', label: 'Fleurs & pétales', hint: 'Effet floral délicat' },
  { key: 'lanterns', label: 'Lanternes', hint: 'Lanternes suspendues' },
  { key: 'confetti', label: 'Confettis', hint: 'Confettis or & bordeaux' },
  { key: 'themedEmojis', label: 'Emojis festifs flottants', hint: 'Emojis animés en bordure' },
  { key: 'animatedCharacters', label: 'Personnages animés', hint: 'Illustration SVG raffinée' },
  { key: 'lightEffects', label: 'Effets lumineux', hint: 'Lueur atmosphérique haute' },
  { key: 'animatedBanners', label: 'Bannières animées', hint: 'Bandeau supérieur discret' },
  { key: 'headerDecorations', label: 'Thème barre de titre', hint: 'Couleurs, emojis & badge menu' },
  { key: 'sectionAnimations', label: 'Animations des sections', hint: 'Transitions douces Hero' },
  { key: 'backgroundDecorations', label: 'Décorations de fond', hint: 'Voile ambiant subtil' },
];

const STATUS_META: Record<ComputedScheduleStatus, { label: string; cls: string }> = {
  draft: { label: 'Brouillon', cls: 'bg-stone-100 text-stone-700 border-stone-200' },
  scheduled: { label: 'Programmé', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  active: { label: 'Actif', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  expired: { label: 'Expiré', cls: 'bg-red-50 text-red-800 border-red-200' },
  archived: { label: 'Archivé', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  blocked_manual: { label: 'Désactivé manuel', cls: 'bg-rose-50 text-rose-900 border-rose-200' },
  auto_paused: { label: 'Auto désactivé', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
};

const CATEGORY_LABELS: Record<CelebrationCategory, string> = {
  international: 'Célébrations internationales',
  senegal_religious: 'Sénégal & Religieuses (dates variables)',
  hotel_tourism: 'Tourisme & Hôtel',
  custom: 'Personnalisés',
};

const PROMOTION_KINDS: Array<{
  value: PromotionKind;
  label: string;
  group: PromotionCategory;
}> = [
  { value: 'ad_banner', label: 'Bannière publicitaire', group: 'publicite' },
  { value: 'announcement', label: 'Annonce importante', group: 'publicite' },
  { value: 'marketing_campaign', label: 'Campagne marketing', group: 'publicite' },
  { value: 'promo_popup', label: 'Pop-up promotionnel (après 10s+)', group: 'publicite' },
  { value: 'room_discount', label: 'Réduction sur chambres', group: 'promotion_hoteliere' },
  { value: 'suite_discount', label: 'Réduction sur suites', group: 'promotion_hoteliere' },
  { value: 'weekend_offer', label: 'Offre week-end', group: 'promotion_hoteliere' },
  { value: 'last_minute', label: 'Offre dernière minute', group: 'promotion_hoteliere' },
  { value: 'seasonal_rate', label: 'Tarif saisonnier', group: 'promotion_hoteliere' },
  { value: 'long_stay', label: 'Offre longue durée', group: 'promotion_hoteliere' },
  { value: 'romantic_offer', label: 'Offre romantique', group: 'promotion_hoteliere' },
  { value: 'family_offer', label: 'Offre famille', group: 'promotion_hoteliere' },
  { value: 'holiday_offer', label: 'Offre vacances', group: 'promotion_hoteliere' },
  { value: 'promo_code', label: 'Code promo', group: 'promotion_hoteliere' },
  { value: 'special_menu', label: 'Menu spécial restaurant', group: 'contenu_evenementiel' },
  { value: 'hotel_event', label: 'Événement spécial hôtel', group: 'contenu_evenementiel' },
  { value: 'welcome_message', label: 'Message de bienvenue', group: 'contenu_evenementiel' },
  { value: 'temp_info', label: 'Information temporaire', group: 'contenu_evenementiel' },
  { value: 'news_highlight', label: 'Actualité / Mise en avant', group: 'contenu_evenementiel' },
  { value: 'special_campaign', label: 'Campagne spéciale', group: 'contenu_evenementiel' },
];

const ROOM_TARGETS: Array<{ value: TargetRoomCategory; label: string }> = [
  { value: 'simple', label: 'Simple' },
  { value: 'double', label: 'Double' },
  { value: 'familiale', label: 'Familiale' },
  { value: 'suite', label: 'Suite' },
];

export default function FestiveEventsManager({
  initialConfig,
  onConfigSaved,
  openMediaPicker,
  notify,
}: FestiveEventsManagerProps) {
  const [config, setConfig] = useState<SchedulingConfigBundle>(initialConfig);
  const [subTab, setSubTab] = useState<ManagerSubTab>('events');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CelebrationCategory>('all');
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialConfig.events[0]?.id || ''
  );
  const [selectedPromoId, setSelectedPromoId] = useState<string>(
    initialConfig.promotions[0]?.id || ''
  );
  const [promoCatFilter, setPromoCatFilter] = useState<'all' | PromotionCategory>('all');
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setClockNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const liveEval = useMemo(
    () => evaluateActiveSchedule(config, clockNowMs),
    [config, clockNowMs]
  );

  const selectedEvent = useMemo(
    () => config.events.find((e) => e.id === selectedEventId) || config.events[0] || null,
    [config.events, selectedEventId]
  );

  const selectedPromo = useMemo(
    () =>
      config.promotions.find((p) => p.id === selectedPromoId) ||
      config.promotions[0] ||
      null,
    [config.promotions, selectedPromoId]
  );

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'all') return config.events;
    return config.events.filter((e) => e.category === categoryFilter);
  }, [config.events, categoryFilter]);

  const filteredPromotions = useMemo(() => {
    if (promoCatFilter === 'all') return config.promotions;
    return config.promotions.filter((p) => p.category === promoCatFilter);
  }, [config.promotions, promoCatFilter]);

  const mutateConfig = (updater: (prev: SchedulingConfigBundle) => SchedulingConfigBundle) => {
    setConfig((prev) => updater(prev));
    setHasUnsavedChanges(true);
  };

  const updateSelectedEvent = (next: FestiveEventRecord) => {
    const withUpdatedTs = { ...next, updatedAt: new Date().toISOString() };
    mutateConfig((prev) => ({
      ...prev,
      events: prev.events.map((ev) => (ev.id === withUpdatedTs.id ? withUpdatedTs : ev)),
    }));
  };

  const updateSelectedPromo = (next: ScheduledPromotionRecord) => {
    const withUpdatedTs = { ...next, updatedAt: new Date().toISOString() };
    mutateConfig((prev) => ({
      ...prev,
      promotions: prev.promotions.map((p) => (p.id === withUpdatedTs.id ? withUpdatedTs : p)),
    }));
  };

  const handleSaveToServer = async (overrideBundle?: SchedulingConfigBundle) => {
    const payload = overrideBundle || config;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/events/', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ festiveConfig: payload }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        notify('error', data?.error || 'Impossible d’enregistrer la programmation.');
        return;
      }
      setConfig(data.festiveConfig);
      setHasUnsavedChanges(false);
      onConfigSaved(data.festiveConfig);
      notify(
        'success',
        'Programmation événementielle & commerciale enregistrée (fuseau Africa/Dakar).'
      );
    } catch {
      notify('error', 'Erreur réseau lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCustomEvent = () => {
    const created = createBlankFestiveEvent(config.events.length + 1);
    mutateConfig((prev) => ({
      ...prev,
      events: [created, ...prev.events],
    }));
    setSelectedEventId(created.id);
    setSubTab('events');
  };

  const handleDuplicateEvent = (ev: FestiveEventRecord) => {
    const nowIso = new Date().toISOString();
    const copy: FestiveEventRecord = {
      ...structuredClone(ev),
      id: `event-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug: `${ev.slug}-copie-${Date.now().toString().slice(-4)}`,
      name: `${ev.name} (Copie)`,
      manualState: 'draft',
      autoTriggerEnabled: ev.autoTriggerEnabled ?? true,
      manualOverride: 'auto',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mutateConfig((prev) => ({
      ...prev,
      events: [copy, ...prev.events],
    }));
    setSelectedEventId(copy.id);
    notify('success', `Événement « ${ev.name} » dupliqué en brouillon.`);
  };

  const handleRestoreMissingPresets = () => {
    const existingIds = new Set(config.events.map((e) => e.id));
    const missing = PRESET_FESTIVE_EVENTS.filter((p) => !existingIds.has(p.id));
    if (missing.length === 0) {
      notify('success', 'Tous les 19 thèmes prédéfinis sont déjà présents dans votre catalogue.');
      return;
    }
    mutateConfig((prev) => ({
      ...prev,
      events: [...prev.events, ...structuredClone(missing)],
    }));
    notify('success', `${missing.length} thème(s) prédéfini(s) restauré(s).`);
  };

  const handleDeleteEvent = (id: string) => {
    mutateConfig((prev) => {
      const remaining = prev.events.filter((e) => e.id !== id);
      if (selectedEventId === id) {
        setSelectedEventId(remaining[0]?.id || '');
      }
      return { ...prev, events: remaining };
    });
    setDeleteConfirmId(null);
  };

  const handleAddPromotion = (kind: PromotionKind = 'room_discount') => {
    const created = createBlankPromotion(kind);
    mutateConfig((prev) => ({
      ...prev,
      promotions: [created, ...prev.promotions],
    }));
    setSelectedPromoId(created.id);
    setSubTab('promotions');
  };

  const handleDuplicatePromo = (promo: ScheduledPromotionRecord) => {
    const nowIso = new Date().toISOString();
    const copy: ScheduledPromotionRecord = {
      ...structuredClone(promo),
      id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug: `${promo.slug}-copie-${Date.now().toString().slice(-4)}`,
      title: `${promo.title} (Copie)`,
      manualState: 'draft',
      autoTriggerEnabled: promo.autoTriggerEnabled ?? true,
      manualOverride: 'auto',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    mutateConfig((prev) => ({
      ...prev,
      promotions: [copy, ...prev.promotions],
    }));
    setSelectedPromoId(copy.id);
    notify('success', `Opération « ${promo.title} » dupliquée en brouillon.`);
  };

  const handleDeletePromo = (id: string) => {
    mutateConfig((prev) => {
      const remaining = prev.promotions.filter((p) => p.id !== id);
      if (selectedPromoId === id) {
        setSelectedPromoId(remaining[0]?.id || '');
      }
      return { ...prev, promotions: remaining };
    });
    setDeleteConfirmId(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Runtime Overview & Primary Save Bar */}
      <div className="rounded-2xl bg-white border border-[#E7E1D7] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#8F6516]">
              <Clock className="w-3.5 h-3.5" />
              <span>Horloge serveur : {liveEval.dakarIsoNow.replace('T', ' ')} (Africa/Dakar)</span>
            </span>
            <span aria-hidden="true" className="text-[#CFC7B9]">
              ·
            </span>
            <span className="text-[#5E544B] tabular-nums">
              {liveEval.activeEvent
                ? `Thème en ligne : ${liveEval.activeEvent.name}`
                : 'Identité permanente active (aucun thème festif forcé)'}
            </span>
            <span aria-hidden="true" className="text-[#CFC7B9]">
              ·
            </span>
            <span className="text-[#5E544B] tabular-nums">
              {liveEval.activePromotions.length} offre(s) / annonce(s) active(s)
            </span>
          </div>

          {hasUnsavedChanges && (
            <p className="text-xs font-semibold text-amber-800 m-0">
              Vous avez des modifications locales en attente. Cliquez sur « Enregistrer &amp; Publier » pour les appliquer côté serveur.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSaveToServer()}
            disabled={saving}
            className="min-h-[42px] px-4 rounded-xl bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-55 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shadow-2xs"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Enregistrement...' : 'Enregistrer & Publier'}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs Navigation + Global Accessibility Options */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Modules événements et promotions"
          className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#ECE8DF] border border-[#DFD8CA]"
        >
          {(
            [
              {
                id: 'events',
                label: `Événements festifs (${config.events.length})`,
                Icon: Sparkles,
              },
              {
                id: 'promotions',
                label: `Promotions & Publicités (${config.promotions.length})`,
                Icon: Megaphone,
              },
              {
                id: 'studio',
                label: 'Studio de prévisualisation',
                Icon: Eye,
              },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            const IconComp = tab.Icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-[#1C1714] shadow-xs'
                    : 'bg-transparent text-[#5E544B] hover:text-[#1C1714]'
                }`}
              >
                <IconComp className="w-3.5 h-3.5 text-[#9A6B1E]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Global Protection & Default Visitor Motion */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer m-0 text-[#3A332C]">
            <input
              type="checkbox"
              checked={config.globalDefaults.disableFestiveOnSensitivePayment}
              onChange={(e) =>
                mutateConfig((prev) => ({
                  ...prev,
                  globalDefaults: {
                    ...prev.globalDefaults,
                    disableFestiveOnSensitivePayment: e.target.checked,
                  },
                }))
              }
              className="accent-[#5A0A0A] w-4 h-4"
            />
            <span>Masquer effets sur paiement &amp; réservation</span>
          </label>

          <select
            aria-label="Intensité visiteur par défaut"
            value={config.globalDefaults.defaultVisitorMotion}
            onChange={(e) =>
              mutateConfig((prev) => ({
                ...prev,
                globalDefaults: {
                  ...prev.globalDefaults,
                  defaultVisitorMotion: e.target.value as VisitorMotionPreference,
                },
              }))
            }
            className="min-h-[38px] rounded-xl border border-[#DED8CE] bg-white px-3 text-xs font-medium text-[#1C1714]"
          >
            <option value="normal">Visiteurs : Ambiance normale</option>
            <option value="subtle">Visiteurs : Ambiance discrète</option>
            <option value="off">Visiteurs : Animations désactivées</option>
          </select>
        </div>
      </div>

      {/* ================= TAB 1: FESTIVE EVENTS ================= */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Event Catalog List */}
          <div className="xl:col-span-4 rounded-2xl bg-white border border-[#E7E1D7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-dsb-serif text-base font-semibold text-[#1C1714] m-0">
                Catalogue ({filteredEvents.length})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRestoreMissingPresets}
                  title="Restaurer d'éventuels thèmes prédéfinis supprimés"
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-[11px] font-semibold text-[#4A4037] cursor-pointer whitespace-nowrap"
                >
                  Prédéfinis
                </button>
                <button
                  type="button"
                  onClick={handleAddCustomEvent}
                  className="min-h-[34px] px-3 rounded-lg bg-[#5A0A0A] hover:bg-[#6B0F0F] text-white text-[11px] font-semibold border-0 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouveau</span>
                </button>
              </div>
            </div>

            <select
              aria-label="Filtrer par catégorie d'événement"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | CelebrationCategory)
              }
              className={inputClass}
            >
              <option value="all">Toutes les célébrations ({config.events.length})</option>
              <option value="international">Célébrations internationales</option>
              <option value="senegal_religious">Sénégal &amp; Religieuses (dates variables)</option>
              <option value="hotel_tourism">Tourisme &amp; Hôtel</option>
              <option value="custom">Événements personnalisés</option>
            </select>

            <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
              {filteredEvents.map((ev) => {
                const status = computeScheduleStatus(ev, clockNowMs);
                const stMeta = STATUS_META[status];
                const isSelected = selectedEvent?.id === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setSelectedEventId(ev.id)}
                    className={`w-full text-left rounded-xl border p-3 cursor-pointer transition-all space-y-1.5 ${
                      isSelected
                        ? 'bg-[#FAF3E6] border-[#9A6B1E] ring-1 ring-[#9A6B1E]/25'
                        : 'bg-[#FAF9F6] border-[#E6E2DA] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                          style={{ backgroundColor: ev.theme.primaryColor }}
                        />
                        <span className="text-xs font-semibold text-[#1C1714] truncate">
                          {ev.name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#6B6056] font-dsb-mono tabular-nums">
                      <span>{formatDakarWindowLabel(ev)}</span>
                      <span>Prio {ev.priority}</span>
                    </div>

                    {ev.isVariableDate && (
                      <div className="text-[10px] font-medium text-[#8F6516]">
                        Date variable ajustable chaque année
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Detailed Event Editor */}
          <div className="xl:col-span-8">
            {selectedEvent ? (
              <div className="rounded-2xl bg-white border border-[#E7E1D7] p-4 sm:p-6 space-y-5">
                {/* Editor Top Actions */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECE8E0]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-dsb-serif text-lg sm:text-xl font-semibold text-[#1C1714] m-0">
                        {selectedEvent.name}
                      </h2>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                          STATUS_META[computeScheduleStatus(selectedEvent, clockNowMs)].cls
                        }`}
                      >
                        {STATUS_META[computeScheduleStatus(selectedEvent, clockNowMs)].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B6056] m-0">
                      {CATEGORY_LABELS[selectedEvent.category]} · Fuseau horaire Africa/Dakar
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubTab('studio')}
                      className="min-h-[38px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F2ECE1] text-xs font-semibold text-[#1C1714] cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#9A6B1E]" />
                      <span>Tester dans le Studio</span>
                    </button>

                    {selectedEvent.manualState !== 'published' ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedEvent({ ...selectedEvent, manualState: 'published' })
                        }
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Activer / Programmer</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedEvent({ ...selectedEvent, manualState: 'draft' })
                        }
                        className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Passer en brouillon
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDuplicateEvent(selectedEvent)}
                      title="Dupliquer cet événement"
                      className="min-h-[38px] px-3 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-xs font-semibold text-[#3A332C] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Dupliquer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedEvent({
                          ...selectedEvent,
                          manualState:
                            selectedEvent.manualState === 'archived' ? 'draft' : 'archived',
                        })
                      }
                      title="Archiver ou désarchiver"
                      className="min-h-[38px] px-3 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-xs font-semibold text-[#3A332C] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {selectedEvent.manualState === 'archived' ? 'Restaurer' : 'Archiver'}
                      </span>
                    </button>

                    {deleteConfirmId === selectedEvent.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(selectedEvent.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold border-0 cursor-pointer"
                        >
                          Confirmer suppression
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-[#DED8CE] bg-white text-xs cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(selectedEvent.id)}
                        aria-label="Supprimer l'événement"
                        className="min-w-[38px] min-h-[38px] rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {selectedEvent.isVariableDate && (
                  <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950">
                    <strong>Événement à date variable :</strong> ajustez les dates de début et de fin
                    ci-dessous selon le calendrier officiel de l&apos;année en cours avant de publier.
                  </div>
                )}

                {/* General Info & Scheduling */}
                <div className={cardClass}>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8F6516]">
                    <Calendar className="w-4 h-4" />
                    <span>Identité &amp; Programmation autonome (Africa/Dakar)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className={labelClass}>Nom de l&apos;événement</label>
                      <input
                        type="text"
                        value={selectedEvent.name}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, name: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Catégorie</label>
                      <select
                        value={selectedEvent.category}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            category: e.target.value as CelebrationCategory,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="international">Célébration internationale</option>
                        <option value="senegal_religious">Sénégalaise / Religieuse</option>
                        <option value="hotel_tourism">Tourisme &amp; Hôtel</option>
                        <option value="custom">Personnalisé</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Description interne &amp; accueil</label>
                      <textarea
                        rows={2}
                        value={selectedEvent.description}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, description: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Date de début (Africa/Dakar)</label>
                      <input
                        type="date"
                        value={selectedEvent.startDate}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, startDate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Date de fin (Africa/Dakar)</label>
                      <input
                        type="date"
                        value={selectedEvent.endDate}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, endDate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Heure de début</label>
                      <input
                        type="time"
                        value={selectedEvent.startTime}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, startTime: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Heure de fin</label>
                      <input
                        type="time"
                        value={selectedEvent.endTime}
                        onChange={(e) =>
                          updateSelectedEvent({ ...selectedEvent, endTime: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>État de publication</label>
                      <select
                        value={selectedEvent.manualState}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            manualState: e.target.value as ScheduledManualState,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="draft">Brouillon (Studio uniquement)</option>
                        <option value="published">Publié (Activation auto selon dates)</option>
                        <option value="archived">Archivé</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Pages ciblées (Visibilité)</label>
                      <select
                        value={selectedEvent.visibility}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            visibility: e.target.value as EventVisibilityScope,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="exclude_booking">
                          Site public (hors tunnel de réservation)
                        </option>
                        <option value="all_public">Toutes les pages publiques</option>
                        <option value="home_only">Page d&apos;accueil uniquement</option>
                        <option value="rooms_and_pricing">Chambres &amp; Tarifs uniquement</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Priorité en cas de chevauchement (0 à 999)</label>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        value={selectedEvent.priority}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            priority: Number(e.target.value) || 0,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                        <input
                          type="checkbox"
                          checked={selectedEvent.isVariableDate}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              isVariableDate: e.target.checked,
                            })
                          }
                          className="accent-[#5A0A0A] w-4 h-4"
                        />
                        <span>Marquer comme date variable (rappel annuel)</span>
                      </label>
                    </div>
                  </div>

                  {/* Independent Triggering Modes (Auto vs Manual Override) */}
                  <div className="pt-3 mt-1 border-t border-[#ECE7DD] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#1C1714]">
                          Modes de déclenchement indépendants
                        </div>
                        <p className="text-[11px] text-[#6B6056] m-0">
                          Le contrôle manuel est toujours prioritaire : une désactivation manuelle bloque le déclenchement automatique tant qu&apos;il reste actif.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1714] cursor-pointer m-0 bg-white border border-[#DED8CE] rounded-xl px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selectedEvent.autoTriggerEnabled !== false}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              autoTriggerEnabled: e.target.checked,
                            })
                          }
                          className="accent-[#5A0A0A] w-4 h-4"
                        />
                        <span>Déclenchement automatique (Africa/Dakar)</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            mode: 'auto' as ManualOverrideMode,
                            label: 'Suivre programmation auto',
                            desc: 'S’active et expire selon dates/heures si l’auto est activé.',
                          },
                          {
                            mode: 'force_active' as ManualOverrideMode,
                            label: 'Forcer l’activation',
                            desc: 'Active immédiatement l’événement (prioritaire sur les dates).',
                          },
                          {
                            mode: 'force_inactive' as ManualOverrideMode,
                            label: 'Forcer la désactivation',
                            desc: 'Coupe l’événement et bloque toute réactivation automatique.',
                          },
                        ]
                      ).map((opt) => {
                        const currentOverride = selectedEvent.manualOverride || 'auto';
                        const active = currentOverride === opt.mode;
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() =>
                              updateSelectedEvent({
                                ...selectedEvent,
                                manualOverride: opt.mode,
                              })
                            }
                            className={`text-left rounded-xl border p-2.5 cursor-pointer transition-colors ${
                              active
                                ? opt.mode === 'force_active'
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                                  : opt.mode === 'force_inactive'
                                    ? 'bg-rose-50 border-rose-500 text-rose-950'
                                    : 'bg-[#FAF3E6] border-[#9A6B1E] text-[#1C1714]'
                                : 'bg-white border-[#DED8CE] text-[#4A4037] hover:bg-[#FAF9F6]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{opt.label}</div>
                            <div className="text-[11px] opacity-80 mt-0.5 leading-snug">
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Colors, Banner & Character Direction */}
                <div className={cardClass}>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8F6516]">
                    <Palette className="w-4 h-4" />
                    <span>Direction artistique, Couleurs &amp; Bannière</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {(
                      [
                        { key: 'primaryColor', label: 'Principale' },
                        { key: 'secondaryColor', label: 'Secondaire' },
                        { key: 'accentColor', label: 'Accent / Or' },
                        { key: 'bannerBgColor', label: 'Fond bannière' },
                        { key: 'bannerTextColor', label: 'Texte bannière' },
                      ] as const
                    ).map((c) => (
                      <div key={c.key}>
                        <label className={labelClass}>{c.label}</label>
                        <div className="flex items-center gap-1.5 rounded-xl border border-[#DED8CE] bg-white px-2 py-1.5">
                          <input
                            type="color"
                            value={selectedEvent.theme[c.key]}
                            onChange={(e) =>
                              updateSelectedEvent({
                                ...selectedEvent,
                                theme: { ...selectedEvent.theme, [c.key]: e.target.value },
                              })
                            }
                            className="w-7 h-7 rounded cursor-pointer border-0 p-0 bg-transparent shrink-0"
                          />
                          <input
                            type="text"
                            value={selectedEvent.theme[c.key]}
                            onChange={(e) =>
                              updateSelectedEvent({
                                ...selectedEvent,
                                theme: { ...selectedEvent.theme, [c.key]: e.target.value },
                              })
                            }
                            className="w-full text-xs font-dsb-mono bg-transparent border-0 focus:outline-none text-[#1C1714]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className={labelClass}>Titre de la bannière</label>
                      <input
                        type="text"
                        value={selectedEvent.theme.bannerTitle}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: { ...selectedEvent.theme, bannerTitle: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Sous-titre / Message</label>
                      <input
                        type="text"
                        value={selectedEvent.theme.bannerSubtitle}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: { ...selectedEvent.theme, bannerSubtitle: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Texte du bouton CTA</label>
                      <input
                        type="text"
                        value={selectedEvent.theme.bannerCtaText}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: { ...selectedEvent.theme, bannerCtaText: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Lien de destination CTA</label>
                      <input
                        type="text"
                        value={selectedEvent.theme.bannerCtaLink}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: { ...selectedEvent.theme, bannerCtaLink: e.target.value },
                          })
                        }
                        placeholder="/booking/"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <ImageField
                    label="Image / Illustration événementielle optionnelle"
                    value={selectedEvent.theme.bannerImage}
                    onChange={(val) =>
                      updateSelectedEvent({
                        ...selectedEvent,
                        theme: { ...selectedEvent.theme, bannerImage: val },
                      })
                    }
                    onOpenPicker={openMediaPicker}
                    onNotify={notify}
                  />

                  <ImageField
                    label="GIF animé ou médaillon décoratif flottant optionnel"
                    value={selectedEvent.theme.decorationGifUrl || ''}
                    onChange={(val) =>
                      updateSelectedEvent({
                        ...selectedEvent,
                        theme: { ...selectedEvent.theme, decorationGifUrl: val },
                      })
                    }
                    onOpenPicker={openMediaPicker}
                    onNotify={notify}
                  />

                  {/* Header Navigation Theming & Typography */}
                  <div className="pt-2 border-t border-[#ECE7DD] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1714]">
                        Barre de titre, Navigation &amp; Typographie festive
                      </span>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1714] cursor-pointer m-0">
                        <input
                          type="checkbox"
                          checked={selectedEvent.theme.headerThemed !== false}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                headerThemed: e.target.checked,
                              },
                            })
                          }
                          className="accent-[#5A0A0A] w-4 h-4"
                        />
                        <span>Adapter la barre de navigation au thème</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className={labelClass}>Police / Typographie festive</label>
                        <select
                          value={selectedEvent.theme.fontFamily || 'playfair'}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                fontFamily: e.target.value as FestiveFontKey,
                              },
                            })
                          }
                          className={inputClass}
                        >
                          {FESTIVE_FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>Emoji décoratif barre de titre</label>
                        <input
                          type="text"
                          placeholder="Ex: 🎄 ou 🌙 ou 💖"
                          value={selectedEvent.theme.headerEmoji || ''}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                headerEmoji: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Badge court dans la barre de titre</label>
                        <input
                          type="text"
                          placeholder="Ex: Fêtes de Noël"
                          value={selectedEvent.theme.headerBadgeText || ''}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                headerBadgeText: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className={labelClass}>Thème visuel</label>
                      <select
                        value={selectedEvent.theme.decorationPreset}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: {
                              ...selectedEvent.theme,
                              decorationPreset: e.target.value as DecorationPresetKey,
                            },
                          })
                        }
                        className={inputClass}
                      >
                        <option value="christmas">Noël</option>
                        <option value="new_year">Nouvel An</option>
                        <option value="valentine">Saint-Valentin</option>
                        <option value="easter">Pâques</option>
                        <option value="womens_day">8 Mars</option>
                        <option value="ramadan">Ramadan</option>
                        <option value="korite">Korité</option>
                        <option value="tabaski">Tabaski</option>
                        <option value="magal">Magal de Touba</option>
                        <option value="maouloud">Maouloud</option>
                        <option value="senegal_cultural">Culture Sénégal</option>
                        <option value="tourism_season">Saison touristique</option>
                        <option value="school_holidays">Vacances scolaires</option>
                        <option value="summer_holidays">Grandes vacances</option>
                        <option value="wedding_season">Saison mariages</option>
                        <option value="special_weekend">Week-end spécial</option>
                        <option value="year_end">Fin d&apos;année</option>
                        <option value="hotel_special">Journée hôtel</option>
                        <option value="custom">Sur mesure</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Personnage SVG animé</label>
                      <select
                        value={selectedEvent.theme.characterTheme}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: {
                              ...selectedEvent.theme,
                              characterTheme: e.target.value as CharacterThemeKey,
                            },
                          })
                        }
                        className={inputClass}
                      >
                        <option value="none">Aucun</option>
                        <option value="crescent_lantern_bearer">Croissant &amp; Lanterne</option>
                        <option value="tabaski_ram">Emblème Tabaski</option>
                        <option value="santa_sleigh">Traîneau Noël</option>
                        <option value="new_year_champagne">Coupes Nouvel An</option>
                        <option value="valentine_hearts">Cœurs Romantiques</option>
                        <option value="easter_spring">Printemps / Pâques</option>
                        <option value="womens_day_floral">Floral 8 Mars</option>
                        <option value="wedding_arch">Arche Mariage</option>
                        <option value="sun_umbrella">Soleil &amp; Détente</option>
                        <option value="festive_host">Accueil Téranga</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Effet lumineux</label>
                      <select
                        value={selectedEvent.theme.lightEffect}
                        onChange={(e) =>
                          updateSelectedEvent({
                            ...selectedEvent,
                            theme: {
                              ...selectedEvent.theme,
                              lightEffect: e.target.value as LightEffectStyle,
                            },
                          })
                        }
                        className={inputClass}
                      >
                        <option value="none">Aucun</option>
                        <option value="warm_halo">Halo chaleureux</option>
                        <option value="gold_shimmer">Scintillement or</option>
                        <option value="crescent_glow">Lueur nocturne</option>
                        <option value="rose_aura">Aura dorée &amp; rose</option>
                        <option value="emerald_lantern">Lanterne émeraude</option>
                        <option value="aurora_subtle">Aurore subtile</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Vitesse &amp; Ambiance</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          aria-label="Vitesse des animations"
                          value={selectedEvent.theme.speed}
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                speed: e.target.value as 'slow' | 'normal' | 'lively',
                              },
                            })
                          }
                          className={inputClass}
                        >
                          <option value="slow">Douce</option>
                          <option value="normal">Normale</option>
                          <option value="lively">Vive</option>
                        </select>
                        <select
                          aria-label="Niveau d'ambiance festive"
                          value={
                            selectedEvent.theme.intensity === 'normal'
                              ? 'balanced'
                              : selectedEvent.theme.intensity || 'balanced'
                          }
                          onChange={(e) =>
                            updateSelectedEvent({
                              ...selectedEvent,
                              theme: {
                                ...selectedEvent.theme,
                                intensity: e.target.value as AnimationIntensity,
                              },
                            })
                          }
                          className={inputClass}
                        >
                          <option value="subtle">Discret</option>
                          <option value="balanced">Équilibré</option>
                          <option value="immersive">Immersif</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 14 Independent Animation Controls */}
                <div className={cardClass}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#8F6516]">
                      Activation / Désactivation individuelle des animations (14 contrôles)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedEvent({
                          ...selectedEvent,
                          theme: {
                            ...selectedEvent.theme,
                            animations: {
                              floatingParticles: false,
                              snowflakes: false,
                              stars: false,
                              hearts: false,
                              flowers: false,
                              lanterns: false,
                              confetti: false,
                              animatedCharacters: false,
                              lightEffects: false,
                              animatedBanners: false,
                              sectionAnimations: false,
                              backgroundDecorations: false,
                              themedEmojis: false,
                              headerDecorations: false,
                            },
                          },
                        })
                      }
                      className="text-[11px] font-semibold text-[#5A0A0A] hover:underline bg-transparent border-0 cursor-pointer"
                    >
                      Tout décocher
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {ANIMATION_FIELDS.map((field) => {
                      const checked = Boolean(selectedEvent.theme.animations[field.key]);
                      return (
                        <label
                          key={field.key}
                          className={`rounded-xl border p-3 cursor-pointer flex items-start gap-2.5 transition-colors m-0 ${
                            checked
                              ? 'bg-white border-[#9A6B1E]'
                              : 'bg-[#F5F2EC] border-[#E6E2DA] opacity-80'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              updateSelectedEvent({
                                ...selectedEvent,
                                theme: {
                                  ...selectedEvent.theme,
                                  animations: {
                                    ...selectedEvent.theme.animations,
                                    [field.key]: e.target.checked,
                                  },
                                },
                              })
                            }
                            className="accent-[#5A0A0A] w-4 h-4 mt-0.5 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1C1714] leading-tight">
                              {field.label}
                            </div>
                            <div className="text-[11px] text-[#6B6056] mt-0.5 leading-tight">
                              {field.hint}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[#E7E1D7] p-8 text-center text-sm text-[#6B6056]">
                Aucun événement sélectionné. Créez un événement ou restaurez les thèmes prédéfinis.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: UNIVERSAL PROMOTIONS, ADS & CONTENTS ================= */}
      {subTab === 'promotions' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Promotions Catalog */}
          <div className="xl:col-span-4 rounded-2xl bg-white border border-[#E7E1D7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-dsb-serif text-base font-semibold text-[#1C1714] m-0">
                Opérations ({filteredPromotions.length})
              </h2>
              <button
                type="button"
                onClick={() => handleAddPromotion('room_discount')}
                className="min-h-[34px] px-3 rounded-lg bg-[#5A0A0A] hover:bg-[#6B0F0F] text-white text-[11px] font-semibold border-0 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle offre</span>
              </button>
            </div>

            <select
              aria-label="Filtrer les opérations"
              value={promoCatFilter}
              onChange={(e) =>
                setPromoCatFilter(e.target.value as 'all' | PromotionCategory)
              }
              className={inputClass}
            >
              <option value="all">Toutes ({config.promotions.length})</option>
              <option value="promotion_hoteliere">Promotions hôtelières &amp; Codes promo</option>
              <option value="publicite">Publicités, Annonces &amp; Pop-ups</option>
              <option value="contenu_evenementiel">Menus spéciaux &amp; Contenus</option>
            </select>

            <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
              {filteredPromotions.map((promo) => {
                const status = computeScheduleStatus(promo, clockNowMs);
                const stMeta = STATUS_META[status];
                const isSelected = selectedPromo?.id === promo.id;
                return (
                  <button
                    key={promo.id}
                    type="button"
                    onClick={() => setSelectedPromoId(promo.id)}
                    className={`w-full text-left rounded-xl border p-3 cursor-pointer transition-all space-y-1.5 ${
                      isSelected
                        ? 'bg-[#FAF3E6] border-[#9A6B1E] ring-1 ring-[#9A6B1E]/25'
                        : 'bg-[#FAF9F6] border-[#E6E2DA] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1714] truncate">
                        {promo.title}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#6B6056]">
                      <span>
                        {PROMOTION_KINDS.find((k) => k.value === promo.kind)?.label || promo.kind}
                      </span>
                      {promo.commercialRule?.appliesDiscount && (
                        <span className="font-dsb-mono font-semibold text-[#5A0A0A]">
                          -
                          {promo.commercialRule.discountType === 'percent'
                            ? `${promo.commercialRule.discountValue}%`
                            : `${promo.commercialRule.discountValue} FCFA`}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-[#7A6F64] font-dsb-mono tabular-nums">
                      {formatDakarWindowLabel(promo)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Promotion & Commercial Rules Editor */}
          <div className="xl:col-span-8">
            {selectedPromo ? (
              <div className="rounded-2xl bg-white border border-[#E7E1D7] p-4 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECE8E0]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-dsb-serif text-lg sm:text-xl font-semibold text-[#1C1714] m-0">
                        {selectedPromo.title}
                      </h2>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                          STATUS_META[computeScheduleStatus(selectedPromo, clockNowMs)].cls
                        }`}
                      >
                        {STATUS_META[computeScheduleStatus(selectedPromo, clockNowMs)].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B6056] m-0">
                      Validation commerciale calculée côté serveur (Africa/Dakar)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedPromo.manualState !== 'published' ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedPromo({ ...selectedPromo, manualState: 'published' })
                        }
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Publier</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedPromo({ ...selectedPromo, manualState: 'draft' })
                        }
                        className="min-h-[38px] px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                      >
                        Brouillon
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDuplicatePromo(selectedPromo)}
                      className="min-h-[38px] px-3 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-xs font-semibold text-[#3A332C] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Dupliquer</span>
                    </button>

                    {deleteConfirmId === selectedPromo.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(selectedPromo.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-red-600 text-white text-xs font-semibold border-0 cursor-pointer"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-[#DED8CE] bg-white text-xs cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(selectedPromo.id)}
                        aria-label="Supprimer cette promotion"
                        className="min-w-[38px] min-h-[38px] rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* General + Dates */}
                <div className={cardClass}>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8F6516]">
                    <Tag className="w-4 h-4" />
                    <span>Type d&apos;opération &amp; Fenêtre de programmation</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className={labelClass}>Titre public</label>
                      <input
                        type="text"
                        value={selectedPromo.title}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, title: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Nature de l&apos;opération</label>
                      <select
                        value={selectedPromo.kind}
                        onChange={(e) => {
                          const nextKind = e.target.value as PromotionKind;
                          const matched = PROMOTION_KINDS.find((k) => k.value === nextKind);
                          updateSelectedPromo({
                            ...selectedPromo,
                            kind: nextKind,
                            category: matched?.group || selectedPromo.category,
                          });
                        }}
                        className={inputClass}
                      >
                        {PROMOTION_KINDS.map((k) => (
                          <option key={k.value} value={k.value}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Description détaillée</label>
                      <textarea
                        rows={2}
                        value={selectedPromo.description}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, description: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Date de début (Africa/Dakar)</label>
                      <input
                        type="date"
                        value={selectedPromo.startDate}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, startDate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Date de fin (Africa/Dakar)</label>
                      <input
                        type="date"
                        value={selectedPromo.endDate}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, endDate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Heure de début</label>
                      <input
                        type="time"
                        value={selectedPromo.startTime}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, startTime: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Heure de fin</label>
                      <input
                        type="time"
                        value={selectedPromo.endTime}
                        onChange={(e) =>
                          updateSelectedPromo({ ...selectedPromo, endTime: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>État</label>
                      <select
                        value={selectedPromo.manualState}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            manualState: e.target.value as ScheduledManualState,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="draft">Brouillon</option>
                        <option value="published">Publié (auto selon dates)</option>
                        <option value="archived">Archivé</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Pages ciblées</label>
                      <select
                        value={selectedPromo.visibility}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            visibility: e.target.value as PromotionVisibilityScope,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="all_public">Tout le site public</option>
                        <option value="home_only">Accueil uniquement</option>
                        <option value="rooms_and_pricing">Chambres &amp; Tarifs</option>
                        <option value="booking_only">Formulaire de réservation</option>
                        <option value="menu_only">Menu restaurant</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Priorité manuelle</label>
                      <select
                        value={selectedPromo.manualOverride || 'auto'}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            manualOverride: e.target.value as ManualOverrideMode,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="auto">Auto (selon dates/heures)</option>
                        <option value="force_active">Forcer actif maintenant</option>
                        <option value="force_inactive">Forcer désactivé</option>
                      </select>
                    </div>

                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                        <input
                          type="checkbox"
                          checked={selectedPromo.autoTriggerEnabled !== false}
                          onChange={(e) =>
                            updateSelectedPromo({
                              ...selectedPromo,
                              autoTriggerEnabled: e.target.checked,
                            })
                          }
                          className="accent-[#5A0A0A] w-4 h-4"
                        />
                        <span>Déclenchement automatique selon dates</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Display Conditions */}
                <div className={cardClass}>
                  <div className="text-xs font-semibold text-[#8F6516]">
                    Affichage, Bannières &amp; Pop-up (respectueux de la navigation)
                  </div>
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                      <input
                        type="checkbox"
                        checked={selectedPromo.display.showBanner}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            display: { ...selectedPromo.display, showBanner: e.target.checked },
                          })
                        }
                        className="accent-[#5A0A0A] w-4 h-4"
                      />
                      <span>Afficher en bannière fine supérieure</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                      <input
                        type="checkbox"
                        checked={selectedPromo.display.showPopup}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            display: { ...selectedPromo.display, showPopup: e.target.checked },
                          })
                        }
                        className="accent-[#5A0A0A] w-4 h-4"
                      />
                      <span>Activer le pop-up modéré (après 10s+, 1 fois/session)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Libellé court</label>
                      <input
                        type="text"
                        value={selectedPromo.display.badgeLabel}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            display: { ...selectedPromo.display, badgeLabel: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Bouton CTA</label>
                      <input
                        type="text"
                        value={selectedPromo.display.ctaText}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            display: { ...selectedPromo.display, ctaText: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Lien CTA</label>
                      <input
                        type="text"
                        value={selectedPromo.display.ctaLink}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            display: { ...selectedPromo.display, ctaLink: e.target.value },
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <ImageField
                    label="Visuel promotionnel optionnel"
                    value={selectedPromo.display.imageUrl}
                    onChange={(val) =>
                      updateSelectedPromo({
                        ...selectedPromo,
                        display: { ...selectedPromo.display, imageUrl: val },
                      })
                    }
                    onOpenPicker={openMediaPicker}
                    onNotify={notify}
                  />
                </div>

                {/* Server-Verified Commercial Pricing Rule */}
                <div className={cardClass}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#8F6516]">
                      Règle tarifaire vérifiée côté serveur
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1C1714] cursor-pointer m-0">
                      <input
                        type="checkbox"
                        checked={selectedPromo.commercialRule.appliesDiscount}
                        onChange={(e) =>
                          updateSelectedPromo({
                            ...selectedPromo,
                            commercialRule: {
                              ...selectedPromo.commercialRule,
                              appliesDiscount: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#5A0A0A] w-4 h-4"
                      />
                      <span>Appliquer une remise commerciale</span>
                    </label>
                  </div>

                  {selectedPromo.commercialRule.appliesDiscount && (
                    <div className="space-y-3.5 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={labelClass}>Type de remise</label>
                          <select
                            value={selectedPromo.commercialRule.discountType}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  discountType: e.target.value as 'percent' | 'fixed_xof',
                                },
                              })
                            }
                            className={inputClass}
                          >
                            <option value="percent">Pourcentage (%)</option>
                            <option value="fixed_xof">Montant fixe (FCFA)</option>
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>
                            Valeur (
                            {selectedPromo.commercialRule.discountType === 'percent'
                              ? '% max 70'
                              : 'FCFA'}
                            )
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={
                              selectedPromo.commercialRule.discountType === 'percent' ? 70 : 1000000
                            }
                            value={selectedPromo.commercialRule.discountValue}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  discountValue: Number(e.target.value) || 0,
                                },
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Code promo (optionnel)</label>
                          <input
                            type="text"
                            placeholder="Ex: TERANGA10"
                            value={selectedPromo.commercialRule.promoCode || ''}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  promoCode: e.target.value.toUpperCase(),
                                },
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass}>Nuits minimum requises</label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={selectedPromo.commercialRule.minNights || 1}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  minNights: Math.max(1, Number(e.target.value) || 1),
                                },
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>
                            Catégories de chambres ciblées (vide = toutes)
                          </label>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {ROOM_TARGETS.map((rt) => {
                              const active = selectedPromo.commercialRule.targetRoomTypes.includes(
                                rt.value
                              );
                              return (
                                <button
                                  key={rt.value}
                                  type="button"
                                  onClick={() => {
                                    const curr = selectedPromo.commercialRule.targetRoomTypes;
                                    const next = active
                                      ? curr.filter((x) => x !== rt.value)
                                      : [...curr, rt.value];
                                    updateSelectedPromo({
                                      ...selectedPromo,
                                      commercialRule: {
                                        ...selectedPromo.commercialRule,
                                        targetRoomTypes: next,
                                      },
                                    });
                                  }}
                                  className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                                    active
                                      ? 'bg-[#5A0A0A] text-white border-[#5A0A0A]'
                                      : 'bg-white text-[#3A332C] border-[#DED8CE]'
                                  }`}
                                >
                                  {rt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-4 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPromo.commercialRule.weekendOnly)}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  weekendOnly: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#5A0A0A] w-4 h-4"
                          />
                          <span>Arrivée week-end uniquement (Ven–Dim)</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1C1714] cursor-pointer m-0">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedPromo.commercialRule.automaticApply)}
                            onChange={(e) =>
                              updateSelectedPromo({
                                ...selectedPromo,
                                commercialRule: {
                                  ...selectedPromo.commercialRule,
                                  automaticApply: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#5A0A0A] w-4 h-4"
                          />
                          <span>Application automatique (si aucun code saisi)</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[#E7E1D7] p-8 text-center text-sm text-[#6B6056]">
                Sélectionnez une opération ou créez-en une nouvelle.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: ISOLATED PREVIEW STUDIO ================= */}
      {subTab === 'studio' && selectedEvent && (
        <FestivePreviewStudio
          eventToPreview={selectedEvent}
          promotions={config.promotions}
          onUpdateEventDraft={updateSelectedEvent}
        />
      )}
    </div>
  );
}
