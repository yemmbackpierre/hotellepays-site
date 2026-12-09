'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { AdminSession } from '@/app/lib/adminAuth';
import type { SiteContent } from '@/app/lib/siteContent';
import AdminDashboard from '../AdminDashboard';

export default function LoginForm() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cookieBlocked, setCookieBlocked] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [lightLogoFailed, setLightLogoFailed] = useState(false);
  const [darkLogoFailed, setDarkLogoFailed] = useState(false);
  const [inMemoryDashboard, setInMemoryDashboard] = useState<{
    admin: AdminSession;
    initialContent: SiteContent;
  } | null>(null);
  const originalFetchRef = useRef<typeof window.fetch | null>(null);

  const restoreFetch = () => {
    if (originalFetchRef.current && typeof window !== 'undefined') {
      window.fetch = originalFetchRef.current;
      originalFetchRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      restoreFetch();
    };
  }, []);

  const installInMemoryFetch = (bearerToken: string) => {
    if (typeof window === 'undefined') return;
    if (!originalFetchRef.current) {
      originalFetchRef.current = window.fetch.bind(window);
    }
    const baseFetch = originalFetchRef.current;
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.pathname + input.search
          : input.url;

      const isAdminApi =
        rawUrl.startsWith('/api/admin/') ||
        rawUrl.startsWith(`${window.location.origin}/api/admin/`);

      if (!isAdminApi) {
        return baseFetch(input, init);
      }

      const headers = new Headers(
        init?.headers || (input instanceof Request ? input.headers : undefined)
      );
      if (!headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${bearerToken}`);
      }
      return baseFetch(input, { ...init, headers });
    };
  };

  const trimmedIdentifier = identifier
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .trim();
  const isPhoneInput =
    trimmedIdentifier.length > 0 &&
    !trimmedIdentifier.includes('@') &&
    /^[+\d\s\u00A0().-]+$/.test(trimmedIdentifier);
  const normalizedIdentifier = isPhoneInput
    ? trimmedIdentifier.replace(/[\s\u00A0]+/g, '')
    : trimmedIdentifier;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCookieBlocked(false);
    setLoading(true);

    try {
      const res = await fetch('/api/admin/login/', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: normalizedIdentifier, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Identifiant ou mot de passe incorrect.');
        setLoading(false);
        return;
      }

      const meRes = await fetch('/api/admin/me/', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      if (meRes.ok) {
        window.location.assign('/lepays-dsb/');
        return;
      }

      // Fallback iframe sans cookies tiers : session en mémoire via Authorization: Bearer
      const sessionToken = typeof data?.sessionToken === 'string' ? data.sessionToken : '';
      if (sessionToken && data?.admin) {
        installInMemoryFetch(sessionToken);
        const contentRes = await fetch('/api/admin/content/', {
          method: 'GET',
          cache: 'no-store',
        });
        if (contentRes.ok) {
          const contentData = await contentRes.json();
          if (contentData?.content) {
            setInMemoryDashboard({
              admin: {
                email: data.admin.email,
                name: data.admin.name,
                role: data.admin.role,
                ...(data.admin.phone ? { phone: data.admin.phone } : {}),
                exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
              },
              initialContent: contentData.content as SiteContent,
            });
            setLoading(false);
            return;
          }
        }
        restoreFetch();
      }

      setCookieBlocked(true);
      setError(
        'Connexion validée, mais votre navigateur bloque les cookies dans cet aperçu intégré. Ouvrez la page dans un nouvel onglet.'
      );
      setLoading(false);
    } catch {
      setError('Erreur réseau lors de la connexion.');
      setLoading(false);
    }
  };

  if (inMemoryDashboard) {
    return (
      <AdminDashboard
        initialContent={inMemoryDashboard.initialContent}
        admin={inMemoryDashboard.admin}
        onInMemoryLogout={() => {
          restoreFetch();
          setInMemoryDashboard(null);
          setPassword('');
        }}
      />
    );
  }

  return (
    <div
      className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAF7F2] text-[#1C1714] selection:bg-[#A67628]/20 selection:text-[#1C1714]"
      style={{ fontFamily: 'var(--font-login-sans), system-ui, -apple-system, sans-serif' }}
    >
      {/* PANNEAU GAUCHE : Immersion éditoriale */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-[#1D1611] flex-col justify-between p-12 xl:p-16">
        {!heroImgFailed && (
          <img
            src="/assets/images/banner/banner-bg1.jpg"
            alt="Hôtel Le Pays à Sendou"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover scale-[1.03] transition-transform duration-1000 ease-out"
          />
        )}

        {/* Dégradé cinématographique multicouche */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#140F0B]/95 via-[#140F0B]/40 to-[#140F0B]/50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(166,118,40,0.18),transparent_55%)]"
        />

        {/* En-tête : Logo + Badge localisation en verre dépoli */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-3 no-underline group">
            {!lightLogoFailed ? (
              <img
                src="/assets/images/logo.png"
                alt="Hôtel Le Pays"
                referrerPolicy="no-referrer"
                onError={() => setLightLogoFailed(true)}
                className="h-12 w-auto object-contain transition-opacity group-hover:opacity-90"
              />
            ) : (
              <span
                className="text-2xl font-semibold text-white tracking-tight"
                style={{ fontFamily: 'var(--font-login-serif), Georgia, serif' }}
              >
                Hôtel Le Pays
              </span>
            )}
          </Link>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-medium text-white/90 tracking-wide">
            <MapPin className="w-3.5 h-3.5 text-[#E5B869]" />
            <span>Sendou · Côte Petite-Côte</span>
          </div>
        </div>

        {/* Bas de panneau : Typographie éditoriale + Pilier des fonctionnalités */}
        <div className="relative z-10 max-w-xl space-y-6">
          <div className="inline-flex items-center gap-3">
            <span className="h-[1px] w-8 bg-[#D4A24C]" />
            <span className="text-xs uppercase tracking-[0.2em] text-[#E5B869] font-semibold">
              Espace Direction &amp; Réception
            </span>
          </div>

          <h2
            className="text-white font-medium m-0 tracking-tight"
            style={{
              fontFamily: 'var(--font-login-serif), Georgia, serif',
              fontSize: 'clamp(2.25rem, 3.4vw, 3.1rem)',
              lineHeight: 1.12,
              textWrap: 'balance',
            }}
          >
            L’hospitalité sénégalaise, pilotée avec sérénité.
          </h2>

          <p className="text-[15px] text-white/80 leading-relaxed m-0 max-w-md font-light">
            Supervisez les arrivées, l’occupation des suites et les confirmations clients depuis
            votre console privée.
          </p>

          {/* Barre de réassurance discrète */}
          <div className="pt-4 border-t border-white/15 grid grid-cols-3 gap-4 text-xs">
            <div>
              <span className="block text-white font-medium">Réservations</span>
              <span className="text-white/60">Suivi en temps réel</span>
            </div>
            <div>
              <span className="block text-white font-medium">Chambres &amp; Suites</span>
              <span className="text-white/60">Disponibilités &amp; tarifs</span>
            </div>
            <div>
              <span className="block text-white font-medium">Conciergerie</span>
              <span className="text-white/60">Notifications clients</span>
            </div>
          </div>
        </div>
      </aside>

      {/* PANNEAU DROIT : Formulaire épuré & aérien */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between bg-[#FAF7F2] px-6 py-7 sm:px-12 lg:px-14 relative">
        {/* Top bar */}
        <div className="w-full max-w-[400px] mx-auto flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center no-underline lg:invisible">
            {!darkLogoFailed ? (
              <img
                src="/assets/images/logo-2.png"
                alt="Hôtel Le Pays"
                referrerPolicy="no-referrer"
                onError={() => setDarkLogoFailed(true)}
                className="h-9 w-auto object-contain"
              />
            ) : (
              <span
                className="text-xl font-semibold text-[#1C1714]"
                style={{ fontFamily: 'var(--font-login-serif), Georgia, serif' }}
              >
                Hôtel Le Pays
              </span>
            )}
          </Link>

          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[#6E6359] hover:text-[#9A6B1E] transition-colors no-underline py-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-x-1" />
            <span>Retour au site</span>
          </Link>
        </div>

        {/* Zone centrale du formulaire (sans boîte lourde, avec respirations) */}
        <section className="w-full max-w-[400px] mx-auto my-10">
          <div className="mb-8 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#9A6B1E]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Portail Administrateur</span>
            </div>

            <h1
              className="font-semibold text-[#1C1714] m-0 tracking-tight"
              style={{
                fontFamily: 'var(--font-login-serif), Georgia, serif',
                fontSize: '2.4rem',
                lineHeight: 1.1,
              }}
            >
              Bienvenue
            </h1>

            <p className="text-sm text-[#6B6056] leading-relaxed m-0">
              Connectez-vous avec votre adresse e-mail professionnelle ou votre numéro de mobile.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-6 space-y-3 rounded-xl bg-[#FDF2F2] border border-[#F5C6C6] p-4 text-sm text-[#8F2424] shadow-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#C53030]" />
                <span className="leading-snug">{error}</span>
              </div>
              {cookieBlocked && (
                <a
                  href="/lepays-dsb/login/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#A67628] hover:bg-[#8E631E] text-white font-medium px-3.5 py-2 text-xs no-underline transition-colors"
                >
                  <span>Ouvrir dans un nouvel onglet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Champ Identifiant */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="admin-identifier"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#4A4037]"
                >
                  Identifiant
                </label>
                {trimmedIdentifier.length > 0 && (
                  <span className="text-[11px] font-medium text-[#9A6B1E] bg-[#A67628]/10 px-2 py-0.5 rounded-full">
                    {isPhoneInput ? 'Mode téléphone' : 'Mode e-mail'}
                  </span>
                )}
              </div>

              <div className="relative group">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors">
                  {isPhoneInput ? (
                    <Phone className="w-4 h-4 text-[#9A6B1E]" />
                  ) : (
                    <Mail className="w-4 h-4 text-[#94887C] group-focus-within:text-[#9A6B1E]" />
                  )}
                </div>

                <input
                  id="admin-identifier"
                  type="text"
                  inputMode={isPhoneInput ? 'tel' : 'email'}
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@hotellepays.com ou +221 77..."
                  className="w-full rounded-xl bg-white border border-[#E2D9CC] text-[#1C1714] placeholder-[#A89E93] pl-10 pr-4 py-3 text-sm min-h-[48px] shadow-[0_2px_10px_-4px_rgba(28,23,20,0.05)] transition-all duration-200 focus:outline-none focus:border-[#A67628] focus:ring-4 focus:ring-[#A67628]/10"
                />
              </div>
            </div>

            {/* Champ Mot de passe */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold uppercase tracking-wider text-[#4A4037]"
              >
                Mot de passe
              </label>

              <div className="relative group">
                <Lock className="w-4 h-4 text-[#94887C] group-focus-within:text-[#9A6B1E] transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />

                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl bg-white border border-[#E2D9CC] text-[#1C1714] placeholder-[#A89E93] pl-10 pr-12 py-3 text-sm min-h-[48px] shadow-[0_2px_10px_-4px_rgba(28,23,20,0.05)] transition-all duration-200 focus:outline-none focus:border-[#A67628] focus:ring-4 focus:ring-[#A67628]/10"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#877B6F] hover:text-[#1C1714] hover:bg-[#FAF7F2] bg-transparent border-0 p-2 rounded-lg cursor-pointer inline-flex items-center justify-center min-w-[38px] min-h-[38px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A67628]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Bouton principal */}
            <button
              type="submit"
              disabled={loading}
              className="group w-full mt-3 flex items-center justify-center gap-2.5 rounded-xl bg-[#1F1915] hover:bg-[#A67628] disabled:opacity-60 text-white font-medium py-3.5 px-5 text-sm min-h-[50px] transition-all duration-300 border-0 cursor-pointer shadow-[0_10px_25px_-10px_rgba(31,25,21,0.5)] hover:shadow-[0_12px_28px_-8px_rgba(166,118,40,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A67628] focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Vérification en cours...</span>
                </>
              ) : (
                <>
                  <span>Accéder au tableau de bord</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>
        </section>

        {/* Pied de page discret */}
        <footer className="w-full max-w-[400px] mx-auto pt-4 border-t border-[#EAE2D6] flex items-center justify-between text-[11px] text-[#877B6F]">
          <span>© {new Date().getUTCFullYear()} Hôtel Le Pays</span>
          <span>Sendou · Dakar, Sénégal</span>
        </footer>
      </main>
    </div>
  );
}