'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Flame,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { BackendArchitectureStatus, BackendMode } from '@/app/types/backend';

interface BackendArchitectureManagerProps {
  onNotify: (type: 'success' | 'error', message: string) => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const DOMAIN_ROWS: Array<{
  key: keyof BackendArchitectureStatus['routing'];
  label: string;
  category: 'Opérationnel' | 'CMS & Contenu';
}> = [
  { key: 'reservations', label: 'Réservations', category: 'Opérationnel' },
  { key: 'clients', label: 'Comptes clients', category: 'Opérationnel' },
  { key: 'auth', label: 'Authentification', category: 'Opérationnel' },
  { key: 'rooms', label: 'Chambres', category: 'Opérationnel' },
  { key: 'files', label: 'Fichiers & médias', category: 'Opérationnel' },
  { key: 'admin', label: 'Administration & audit', category: 'Opérationnel' },
  { key: 'cms', label: 'CMS global', category: 'CMS & Contenu' },
  { key: 'pages', label: 'Pages du site', category: 'CMS & Contenu' },
  { key: 'articles', label: 'Articles de blog', category: 'CMS & Contenu' },
  { key: 'menus', label: 'Menus & restauration', category: 'CMS & Contenu' },
  { key: 'galleries', label: 'Galeries & slider', category: 'CMS & Contenu' },
  { key: 'settings', label: 'Paramètres & modèles', category: 'CMS & Contenu' },
];

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const ct = res.headers.get('content-type') || '';
  const text = await res.text();
  if (!text) return {};
  if (!ct.includes('application/json') && text.trimStart().startsWith('<')) {
    return { error: `Réponse inattendue du serveur (HTTP ${res.status}).` };
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { error: `Réponse invalide du serveur (HTTP ${res.status}).` };
  }
}

export default function BackendArchitectureManager({
  onNotify,
}: BackendArchitectureManagerProps) {
  const [status, setStatus] = useState<BackendArchitectureStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [backupLabel, setBackupLabel] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);

  const loadStatus = useCallback(
    async (forceRefresh = false) => {
      try {
        const res = await fetch(
          `/api/admin/system/${forceRefresh ? '?refresh=1' : ''}`,
          { cache: 'no-store', credentials: 'include' }
        );
        const data = await parseJsonSafe(res);
        if (!res.ok || !data?.status) {
          throw new Error(
            (typeof data?.error === 'string' && data.error) ||
              'Impossible de charger la configuration backend.'
          );
        }
        setStatus(data.status as BackendArchitectureStatus);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur de chargement.';
        onNotify('error', msg);
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    let active = true;
    fetch('/api/admin/system/', { cache: 'no-store', credentials: 'include' })
      .then(async (res) => ({ ok: res.ok, data: await parseJsonSafe(res) }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (ok && data?.status) {
          setStatus(data.status as BackendArchitectureStatus);
        } else {
          onNotify(
            'error',
            (typeof data?.error === 'string' && data.error) ||
              'Impossible de charger la configuration backend.'
          );
        }
      })
      .catch(() => {
        if (active) {
          onNotify('error', 'Erreur réseau lors du chargement système.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchMode = async (mode: BackendMode) => {
    if (!status || status.activeMode === mode) return;
    setBusyAction(`switch:${mode}`);
    try {
      const res = await fetch('/api/admin/system/', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.status) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) ||
            'Impossible de basculer le mode backend.'
        );
      }
      setStatus(data.status as BackendArchitectureStatus);
      onNotify(
        'success',
        mode === 'sqlite_pocketbase'
          ? 'Architecture SQLite + PocketBase activée par défaut.'
          : 'Architecture Firebase activée comme solution alternative.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors du changement de backend.';
      onNotify('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSystemAction = async (
    action: 'backup_sqlite' | 'snapshot_cms_to_sqlite' | 'test_pocketbase' | 'restore_sqlite',
    extra?: { label?: string; filename?: string }
  ) => {
    setBusyAction(action);
    try {
      const res = await fetch('/api/admin/system/', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.status) {
        throw new Error(
          (typeof data?.error === 'string' && data.error) ||
            'Échec de l’opération système.'
        );
      }
      setStatus(data.status as BackendArchitectureStatus);
      const backupInfo = data.backup as { filename?: string } | undefined;
      const snapshotInfo = data.snapshot as { sectionsWritten?: number } | undefined;
      const pbHealthInfo = data.pbHealth as
        | { reachable?: boolean; statusMessage?: string }
        | undefined;

      if (action === 'backup_sqlite') {
        setBackupLabel('');
        onNotify('success', `Sauvegarde SQLite créée (${backupInfo?.filename || ''}).`);
      } else if (action === 'snapshot_cms_to_sqlite') {
        onNotify(
          'success',
          `CMS enregistré manuellement dans SQLite (${snapshotInfo?.sectionsWritten || 0} sections).`
        );
      } else if (action === 'restore_sqlite') {
        setRestoreTarget(null);
        onNotify(
          'success',
          `Base SQLite restaurée (copie de sûreté créée au préalable).`
        );
      } else if (action === 'test_pocketbase') {
        onNotify(
          pbHealthInfo?.reachable ? 'success' : 'error',
          pbHealthInfo?.statusMessage || 'Vérification PocketBase terminée.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur système.';
      onNotify('error', msg);
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !status) {
    return (
      <div className="rounded-2xl bg-white border border-[#E7E1D7] p-10 flex items-center justify-center gap-2.5 text-sm text-[#6B6056]">
        <Loader2 className="w-4 h-4 animate-spin text-[#8F6516]" />
        <span>Chargement de l&apos;architecture multi-backend...</span>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="rounded-2xl bg-white border border-red-200 p-6 text-sm text-red-800">
        Impossible de charger les informations système.
      </div>
    );
  }

  const isDefaultMode = status.activeMode === 'sqlite_pocketbase';

  return (
    <div className="space-y-6">
      {/* Top Architecture Mode Selector */}
      <section className="rounded-2xl bg-white border border-[#E7E1D7] p-5 sm:p-6 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8F6516]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Architecture multi-backend centralisée</span>
            </div>
            <h2 className="font-dsb-serif text-xl sm:text-2xl font-semibold text-[#1C1714] m-0">
              Sélection &amp; répartition des moteurs de données
            </h2>
            <p className="text-xs sm:text-sm text-[#6B6056] m-0">
              Aucune migration automatique au démarrage : toutes les données existantes restent préservées en place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadStatus(true)}
              disabled={busyAction !== null}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F2EFE8] text-[#3A332C] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${busyAction === 'test_pocketbase' ? 'animate-spin' : ''}`}
              />
              <span>Actualiser l&apos;état</span>
            </button>
          </div>
        </div>

        {status.envOverride && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              La variable d&apos;environnement <code className="font-dsb-mono">ACTIVE_BACKEND={status.envOverride}</code> force actuellement ce mode au niveau du serveur.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Primary Default Mode: SQLite + PocketBase */}
          <button
            type="button"
            onClick={() => void handleSwitchMode('sqlite_pocketbase')}
            disabled={busyAction !== null}
            className={`text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
              isDefaultMode
                ? 'bg-[#FAF5EB] border-[#8F6516] ring-1 ring-[#8F6516]/30 shadow-xs'
                : 'bg-white border-[#E6E2DA] hover:border-[#CBBFA8]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-10 h-10 rounded-xl inline-flex items-center justify-center ${
                    isDefaultMode
                      ? 'bg-[#5A0A0A] text-[#FAF8F5]'
                      : 'bg-[#F4F2ED] text-[#5E544B]'
                  }`}
                >
                  <Database className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#1C1714]">
                    SQLite Indépendant + PocketBase
                  </div>
                  <div className="text-[11px] font-medium text-[#8F6516]">
                    Architecture principale par défaut
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  isDefaultMode
                    ? 'bg-[#5A0A0A] text-white'
                    : 'bg-[#F2EFE8] text-[#6B6056]'
                }`}
              >
                {busyAction === 'switch:sqlite_pocketbase'
                  ? 'Activation...'
                  : isDefaultMode
                    ? 'Actif'
                    : 'Activer'}
              </span>
            </div>
            <p className="text-xs text-[#5E544B] mt-3 mb-0 leading-relaxed">
              <strong>PocketBase</strong> gère les réservations, clients, authentification, chambres, fichiers et administration.{' '}
              <strong>SQLite indépendant</strong> gère le CMS, pages, articles, menus, galeries et paramètres.
            </p>
          </button>

          {/* Alternative Mode: Firebase */}
          <button
            type="button"
            onClick={() => void handleSwitchMode('firebase')}
            disabled={busyAction !== null}
            className={`text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
              !isDefaultMode
                ? 'bg-[#FAF5EB] border-[#8F6516] ring-1 ring-[#8F6516]/30 shadow-xs'
                : 'bg-white border-[#E6E2DA] hover:border-[#CBBFA8]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-10 h-10 rounded-xl inline-flex items-center justify-center ${
                    !isDefaultMode
                      ? 'bg-[#5A0A0A] text-[#FAF8F5]'
                      : 'bg-[#F4F2ED] text-[#5E544B]'
                  }`}
                >
                  <Flame className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#1C1714]">
                    Firebase / Firestore
                  </div>
                  <div className="text-[11px] font-medium text-[#6B6056]">
                    Solution alternative préservée
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  !isDefaultMode
                    ? 'bg-[#5A0A0A] text-white'
                    : 'bg-[#F2EFE8] text-[#6B6056]'
                }`}
              >
                {busyAction === 'switch:firebase'
                  ? 'Activation...'
                  : !isDefaultMode
                    ? 'Actif'
                    : 'Basculer'}
              </span>
            </div>
            <p className="text-xs text-[#5E544B] mt-3 mb-0 leading-relaxed">
              Conserve intégralement les connecteurs Firestore Client &amp; Admin existants sans suppression ni modification de vos flux Firebase.
            </p>
          </button>
        </div>

        {/* Live Domain Routing Table */}
        <div className="pt-2">
          <div className="text-xs font-semibold text-[#1C1714] mb-2.5">
            Routage centralisé des domaines actifs
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {DOMAIN_ROWS.map((row) => {
              const target = status.routing[row.key];
              const targetLabel =
                target === 'pocketbase'
                  ? 'PocketBase'
                  : target === 'sqlite'
                    ? 'SQLite Indépendant'
                    : 'Firebase';
              return (
                <div
                  key={row.key}
                  className="rounded-xl border border-[#ECE8E0] bg-[#FAF9F6] px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1C1714] truncate">
                      {row.label}
                    </div>
                    <div className="text-[10px] text-[#7A6F64]">{row.category}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                      target === 'pocketbase'
                        ? 'bg-[#1F1915] text-[#E5B869]'
                        : target === 'sqlite'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {targetLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Three Engine Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* PocketBase Operational Card */}
        <section className="rounded-2xl bg-white border border-[#E7E1D7] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#5A0A0A]" />
                <h3 className="font-dsb-serif text-base font-semibold text-[#1C1714] m-0">
                  PocketBase Opérationnel
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  status.pocketbase.reachable
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {status.pocketbase.reachable ? 'En ligne' : 'Secours local actif'}
              </span>
            </div>

            <div className="text-xs text-[#5E544B] space-y-1.5">
              <div>
                <span className="text-[#877B6F]">URL de l&apos;API :</span>{' '}
                <code className="font-dsb-mono text-[11px] text-[#1C1714] break-all">
                  {status.pocketbase.apiUrl}
                </code>
              </div>
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="text-[#877B6F]">Admin PocketBase :</span>
                <a
                  href={status.pocketbase.adminUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-dsb-mono text-[11px] text-[#5A0A0A] hover:underline inline-flex items-center gap-1 break-all"
                >
                  <span>{status.pocketbase.adminUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
              <div>
                <span className="text-[#877B6F]">Diagnostic :</span>{' '}
                <span>{status.pocketbase.statusMessage}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Réservations</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.pocketbase.localMirrorCounts.reservations}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Profils clients</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.pocketbase.localMirrorCounts.clientProfiles}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Comptes admin</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.pocketbase.localMirrorCounts.admins}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Journal d&apos;audit</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.pocketbase.localMirrorCounts.auditLogs}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void handleSystemAction('test_pocketbase')}
              disabled={busyAction !== null}
              className="w-full min-h-[40px] rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {busyAction === 'test_pocketbase' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#8F6516]" />
              )}
              <span>Tester PocketBase</span>
            </button>
            <a
              href={status.pocketbase.adminUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[38px] rounded-xl border border-[#DED8CE] bg-[#FAF9F6] hover:bg-[#F2EFE8] text-[#5A0A0A] text-xs font-semibold no-underline inline-flex items-center justify-center gap-2"
            >
              <span>Ouvrir l&apos;admin PocketBase</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </section>

        {/* Independent SQLite CMS Card */}
        <section className="rounded-2xl bg-white border border-[#E7E1D7] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#8F6516]" />
                <h3 className="font-dsb-serif text-base font-semibold text-[#1C1714] m-0">
                  SQLite CMS Indépendant
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                Mode {status.sqlite.journalMode}
              </span>
            </div>

            <div className="text-xs text-[#5E544B] space-y-1.5">
              <div>
                <span className="text-[#877B6F]">Fichier dédié :</span>{' '}
                <code className="font-dsb-mono text-[11px] text-[#1C1714] break-all">
                  {status.sqlite.path}
                </code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>
                  <span className="text-[#877B6F]">Taille :</span>{' '}
                  <strong className="font-dsb-mono">{formatBytes(status.sqlite.sizeBytes)}</strong>
                </span>
                <span className="text-[11px] text-emerald-800 font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Séparé de PocketBase
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Sections</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.sections}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Pages</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.pages}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Articles</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.articles}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Menus</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.menus}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Galeries</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.galleries}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE8E0] p-2">
                  <div className="text-[10px] text-[#7A6F64]">Paramètres</div>
                  <div className="font-dsb-mono text-sm font-semibold text-[#1C1714]">
                    {status.sqlite.counts.settings}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSystemAction('snapshot_cms_to_sqlite')}
            disabled={busyAction !== null}
            className="w-full min-h-[40px] rounded-xl bg-[#1F1915] hover:bg-[#342B24] text-[#E5B869] text-xs font-semibold border-0 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {busyAction === 'snapshot_cms_to_sqlite' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Database className="w-3.5 h-3.5" />
            )}
            <span>Enregistrer le CMS actuel dans SQLite</span>
          </button>
        </section>

        {/* Firebase Preserved Alternative Card */}
        <section className="rounded-2xl bg-white border border-[#E7E1D7] p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#9A6B1E]" />
                <h3 className="font-dsb-serif text-base font-semibold text-[#1C1714] m-0">
                  Firebase (Alternative)
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  status.firebase.active
                    ? 'bg-[#5A0A0A] text-white'
                    : 'bg-[#F2EFE8] text-[#5E544B]'
                }`}
              >
                {status.firebase.active ? 'Actif' : 'Conservé intact'}
              </span>
            </div>

            <div className="text-xs text-[#5E544B] space-y-2">
              <div className="flex items-center justify-between py-1 border-b border-[#F2EFE8]">
                <span className="text-[#877B6F]">Intégration SDK Client</span>
                <span className="font-medium text-[#1C1714]">
                  {status.firebase.clientConfigured ? 'Configuré' : 'En attente de clés'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#F2EFE8]">
                <span className="text-[#877B6F]">Service Admin Firestore</span>
                <span className="font-medium text-[#1C1714]">
                  {status.firebase.adminConfigured ? 'Configuré' : 'En attente de clé JSON'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-[#877B6F]">Modules Firebase existants</span>
                <span className="font-medium text-emerald-800">Intacts (100%)</span>
              </div>
              {status.firebase.projectId && (
                <div className="text-[11px] text-[#6B6056]">
                  Projet : <code className="font-dsb-mono">{status.firebase.projectId}</code>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void handleSwitchMode(
                status.firebase.active ? 'sqlite_pocketbase' : 'firebase'
              )
            }
            disabled={busyAction !== null}
            className="w-full min-h-[40px] rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {status.firebase.active
              ? 'Revenir à SQLite + PocketBase'
              : 'Basculer vers Firebase'}
          </button>
        </section>
      </div>

      {/* SQLite Backups & Safe Restore */}
      <section className="rounded-2xl bg-white border border-[#E7E1D7] p-5 sm:p-6 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8F6516]">
              <Archive className="w-3.5 h-3.5" />
              <span>Sauvegardes SQLite à chaud &amp; vérification SHA-256</span>
            </div>
            <h3 className="font-dsb-serif text-lg font-semibold text-[#1C1714] m-0">
              Points de sauvegarde &amp; restauration sécurisée
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Libellé optionnel (ex: avant-tarifs)"
              className="min-h-[40px] px-3 rounded-xl border border-[#DED8CE] bg-[#FAF9F6] text-xs text-[#1C1714] placeholder-[#8E8276] focus:outline-none focus:border-[#8F6516] w-56"
            />
            <button
              type="button"
              onClick={() =>
                void handleSystemAction('backup_sqlite', { label: backupLabel })
              }
              disabled={busyAction !== null}
              className="min-h-[40px] px-4 rounded-xl bg-[#5A0A0A] hover:bg-[#7A1C1C] disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-2"
            >
              {busyAction === 'backup_sqlite' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              <span>Créer une sauvegarde SQLite</span>
            </button>
          </div>
        </div>

        {status.backups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DED8CE] bg-[#FAF9F6] py-8 px-4 text-center text-xs text-[#6B6056]">
            Aucune sauvegarde SQLite enregistrée pour le moment. Créez un point de sauvegarde manuel ci-dessus.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECE8E0] text-[10px] font-bold uppercase tracking-[0.08em] text-[#7A6F64]">
                  <th className="py-2.5 pr-4">Fichier</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Taille</th>
                  <th className="py-2.5 pr-4">Empreinte SHA-256</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EFE8] text-xs">
                {status.backups.map((b) => (
                  <tr key={b.filename}>
                    <td className="py-3 pr-4 font-dsb-mono text-[11px] text-[#1C1714]">
                      {b.filename}
                    </td>
                    <td className="py-3 pr-4 text-[#5E544B] whitespace-nowrap">
                      {formatDateTimeFr(b.createdAt)}
                    </td>
                    <td className="py-3 pr-4 font-dsb-mono text-[#3A332C] whitespace-nowrap">
                      {formatBytes(b.sizeBytes)}
                    </td>
                    <td className="py-3 pr-4 font-dsb-mono text-[11px] text-[#6B6056]">
                      {b.sha256.slice(0, 16)}...
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={`/api/admin/system/backup/${encodeURIComponent(b.filename)}/`}
                          className="min-h-[34px] px-3 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#1C1714] text-xs font-medium no-underline inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[#8F6516]" />
                          <span>Télécharger</span>
                        </a>
                        {restoreTarget === b.filename ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleSystemAction('restore_sqlite', {
                                  filename: b.filename,
                                })
                              }
                              disabled={busyAction !== null}
                              className="min-h-[34px] px-3 rounded-lg bg-[#5A0A0A] text-white text-xs font-semibold border-0 cursor-pointer"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestoreTarget(null)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[#DED8CE] bg-white text-[#5E544B] text-xs cursor-pointer"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setRestoreTarget(b.filename)}
                            disabled={busyAction !== null}
                            className="min-h-[34px] px-3 rounded-lg border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#6B6056]" />
                            <span>Restaurer</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
