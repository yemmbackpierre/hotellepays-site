'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BotMessageSquare,
  CalendarCheck,
  ChevronRight,
  Home,
  Menu,
  Phone,
  X,
} from 'lucide-react';
import { defaultheaderData } from '@/app/types/hotelData';
import { useFestiveExperience } from '@/app/components/festive/FestiveExperienceProvider';
import {
  getDefaultHeaderEmoji,
  getFestiveContrastText,
  hexToRgba,
} from '@/app/lib/festiveThemeUtils';

const JOTFORM_EMBED_SRC =
  'https://cdn.jotfor.ms/agent/embedjs/019ba0e88d9a75818a9eb585e5e34a649697/embed.js';

const WHATSAPP_MESSAGE =
  'Bonjour, je souhaite avoir des informations sur votre hôtel.';

interface TrackingWindow extends Window {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
}

function OfficialWhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375a9.923 9.923 0 0 0 4.75 1.219h.004c5.512 0 9.965-4.453 9.965-9.969S17.547 2 12.031 2Zm5.801 14.129c-.242.688-1.414 1.316-1.961 1.398-.504.074-1.141.106-1.84-.117-.426-.137-.973-.316-1.672-.621-2.941-1.266-4.863-4.234-5.012-4.43-.148-.195-1.195-1.594-1.195-3.039s.754-2.156 1.023-2.453c.27-.297.586-.371.781-.371s.391.004.562.012c.18.008.422-.07.66.504.242.59.828 2.023.902 2.172.074.148.121.32.023.516-.098.195-.148.32-.297.492-.148.172-.312.383-.445.516-.148.148-.305.309-.133.605.172.297.766 1.266 1.645 2.047 1.129 1.008 2.082 1.32 2.379 1.469.297.148.469.125.645-.074.172-.199.738-.863.938-1.16.195-.297.391-.246.66-.148.27.098 1.711.809 2.004.957.297.148.492.223.566.348.074.125.074.719-.168 1.406Z" />
    </svg>
  );
}

export default function MobileBottomNav() {
  const pathname = usePathname();
  const festiveCtx = useFestiveExperience();
  const activeEvent = festiveCtx?.activeEvent ?? null;
  const isThemed = Boolean(activeEvent && activeEvent.theme.headerThemed !== false);
  const primaryColor = isThemed ? activeEvent!.theme.primaryColor : '#5A0A0A';
  const accentColor = isThemed ? activeEvent!.theme.accentColor : '#E5B869';
  const bannerBg = isThemed ? activeEvent!.theme.bannerBgColor : '#1C1714';
  const festiveEmoji = isThemed
    ? activeEvent!.theme.headerEmoji?.trim() ||
      getDefaultHeaderEmoji(activeEvent!.theme.decorationPreset)
    : '';

  const [menuOpen, setMenuOpen] = useState(false);
  const [fallbackDrawerOpen, setFallbackDrawerOpen] = useState(false);
  const [aiBubbleVisible, setAiBubbleVisible] = useState(false);

  const whatsappContact = defaultheaderData.contactInfo.find(
    (item) => item.type === 'whatsapp'
  );
  const whatsappNumber = whatsappContact?.number || '221775464283';
  const phoneContact = defaultheaderData.contactInfo.find(
    (item) => item.type === 'phone'
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;

    document.body.classList.remove('mobile-menu-visible');
    const rafId = window.requestAnimationFrame(() => {
      setMenuOpen(false);
      setFallbackDrawerOpen(false);
    });

    const syncFromDom = () => {
      setMenuOpen(document.body.classList.contains('mobile-menu-visible'));
      setAiBubbleVisible(
        document.body.classList.contains('mobile-ai-bubble-visible')
      );
    };

    const observer = new MutationObserver(syncFromDom);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const handleDelegatedClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      if (target.closest('.mobile-nav-toggler')) {
        e.preventDefault();
        document.body.classList.add('mobile-menu-visible');
        return;
      }

      if (
        target.closest('.mobile-menu .close-btn') ||
        target.closest('.mobile-menu .menu-backdrop') ||
        target.closest('.mobile-menu a[href]:not([href="#"])')
      ) {
        document.body.classList.remove('mobile-menu-visible');
      }
    };

    document.addEventListener('click', handleDelegatedClick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener('click', handleDelegatedClick);
    };
  }, [pathname]);

  const handleToggleMenu = useCallback(() => {
    if (typeof document === 'undefined') return;

    const legacyDrawer = document.querySelector('.mobile-menu');
    if (legacyDrawer) {
      const isVisible = document.body.classList.contains('mobile-menu-visible');
      if (isVisible) {
        document.body.classList.remove('mobile-menu-visible');
      } else {
        document.body.classList.add('mobile-menu-visible');
      }
      return;
    }

    setFallbackDrawerOpen((prev) => !prev);
  }, []);

  const handleOpenWhatsApp = useCallback(() => {
    const win = window as TrackingWindow;
    if (win.gtag) {
      win.gtag('event', 'whatsapp_click', {
        event_category: 'engagement',
        event_label: 'Mobile Bottom Navigation WhatsApp',
      });
    }
    if (win.fbq) {
      win.fbq('track', 'Contact');
    }
    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
      WHATSAPP_MESSAGE
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, [whatsappNumber]);

  const handleToggleAiBubble = useCallback(() => {
    if (typeof document === 'undefined') return;

    const willShow = !document.body.classList.contains(
      'mobile-ai-bubble-visible'
    );
    document.body.classList.toggle('mobile-ai-bubble-visible', willShow);
    setAiBubbleVisible(willShow);

    if (
      willShow &&
      !document.querySelector(`script[src="${JOTFORM_EMBED_SRC}"]`) &&
      !document.querySelector('.chatbot-float-root')
    ) {
      const script = document.createElement('script');
      script.src = JOTFORM_EMBED_SRC;
      script.async = true;
      script.setAttribute('data-legacy-src', JOTFORM_EMBED_SRC);
      document.body.appendChild(script);
    }
  }, []);

  const isHomeActive =
    pathname === '/' || pathname === '/home' || pathname === '/home/';
  const isMenuActive = menuOpen || fallbackDrawerOpen;

  return (
    <>
      {/* Tiroir de navigation fallback pour les routes isolées sans Header legacy (ex: /booking) */}
      {fallbackDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[999999] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Menu principal"
        >
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setFallbackDrawerOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs border-0"
          />
          <nav
            className="relative z-10 w-[290px] max-w-[85vw] h-full text-white flex flex-col shadow-2xl overflow-y-auto"
            style={{ backgroundColor: bannerBg }}
          >
            <div
              className="flex items-center justify-between px-5 py-4 border-b"
              style={{ borderColor: hexToRgba(accentColor, 0.25) }}
            >
              <span className="font-semibold text-base tracking-tight text-white flex items-center gap-1.5">
                {festiveEmoji && <span aria-hidden="true">{festiveEmoji}</span>}
                <span>Hôtel Le Pays · Sendou</span>
              </span>
              <button
                type="button"
                aria-label="Fermer le menu"
                onClick={() => setFallbackDrawerOpen(false)}
                className="w-10 h-10 rounded-xl bg-white/10 text-white flex items-center justify-center border-0 active:scale-95 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-3 pt-3 pb-1">
              <Link
                href="/booking/"
                onClick={() => setFallbackDrawerOpen(false)}
                className="flex items-center justify-center gap-2.5 w-full min-h-[52px] px-4 py-3 rounded-xl text-base font-bold border border-white/15 no-underline active:scale-[0.98] transition"
                style={{
                  backgroundColor: isThemed ? accentColor : '#5A0A0A',
                  color: isThemed ? getFestiveContrastText(accentColor) : '#FFFFFF',
                  boxShadow: `0 6px 18px ${hexToRgba(primaryColor, 0.45)}`,
                }}
              >
                <CalendarCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>Réserver maintenant</span>
              </Link>
            </div>

            <ul className="list-none m-0 p-3 space-y-1 flex-1">
              {defaultheaderData.menu.map((item) => (
                <li key={item.title} className="m-0">
                  {item.subMenu && item.subMenu.length > 0 ? (
                    <div className="space-y-1 pt-1">
                      <div
                        className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: accentColor }}
                      >
                        {item.title}
                      </div>
                      {item.subMenu.map((sub) => (
                        <Link
                          key={sub.link}
                          href={sub.link}
                          onClick={() => setFallbackDrawerOpen(false)}
                          className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-white/90 hover:bg-white/10 no-underline"
                        >
                          <span>{sub.title}</span>
                          <ChevronRight className="w-4 h-4 text-white/50" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <Link
                      href={item.link}
                      onClick={() => setFallbackDrawerOpen(false)}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-white/95 hover:bg-white/10 no-underline"
                    >
                      <span>{item.title}</span>
                      <ChevronRight className="w-4 h-4 text-white/50" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>

            <div className="p-4 border-t border-white/10 space-y-2.5">
              <Link
                href="/profile/"
                onClick={() => setFallbackDrawerOpen(false)}
                className="flex items-center justify-center w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold no-underline active:scale-[0.98] transition"
              >
                Vérifier ma réservation
              </Link>
              {phoneContact && (
                <a
                  href={phoneContact.link}
                  className="flex items-center justify-center gap-2 w-full min-h-[42px] rounded-xl bg-white/10 text-white/90 text-xs font-medium no-underline"
                >
                  <Phone className="w-3.5 h-3.5" style={{ color: accentColor }} />
                  <span>{phoneContact.value}</span>
                </a>
              )}
            </div>
          </nav>
        </div>
      )}

      {/* Barre de navigation mobile fixe en bas (Mobile & Tablette uniquement) */}
      <nav
        aria-label="Navigation rapide mobile"
        className="mobile-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-[9990] bg-white/95 backdrop-blur-md border-t shadow-[0_-6px_22px_rgba(28,23,20,0.09)] pb-[max(0.375rem,env(safe-area-inset-bottom))]"
        style={{
          borderTopColor: isThemed ? hexToRgba(accentColor, 0.45) : '#E6E2DC',
        }}
      >
        <div className="grid grid-cols-4 items-stretch max-w-xl mx-auto px-1 pt-1">
          {/* 1. Accueil */}
          <Link
            href="/"
            aria-current={isHomeActive ? 'page' : undefined}
            className="relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-xl no-underline select-none active:scale-[0.94] transition-all duration-150"
            style={
              isHomeActive
                ? { color: primaryColor, backgroundColor: hexToRgba(primaryColor, 0.08) }
                : { color: '#6B6056' }
            }
          >
            {isHomeActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: primaryColor }}
              />
            )}
            <Home
              className="w-5 h-5 shrink-0"
              strokeWidth={isHomeActive ? 2.25 : 1.9}
            />
            <span
              className={`mt-1 text-[11px] leading-none tracking-tight ${
                isHomeActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Accueil
            </span>
          </Link>

          {/* 2. Menu */}
          <button
            type="button"
            onClick={handleToggleMenu}
            aria-expanded={isMenuActive}
            aria-label={isMenuActive ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-xl border-0 bg-transparent cursor-pointer select-none active:scale-[0.94] transition-all duration-150"
            style={
              isMenuActive
                ? { color: primaryColor, backgroundColor: hexToRgba(primaryColor, 0.08) }
                : { color: '#6B6056' }
            }
          >
            {isMenuActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: primaryColor }}
              />
            )}
            {isMenuActive ? (
              <X className="w-5 h-5 shrink-0" strokeWidth={2.25} />
            ) : (
              <Menu className="w-5 h-5 shrink-0" strokeWidth={1.9} />
            )}
            <span
              className={`mt-1 text-[11px] leading-none tracking-tight ${
                isMenuActive ? 'font-bold' : 'font-medium'
              }`}
            >
              Menu
            </span>
          </button>

          {/* 3. WhatsApp */}
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            aria-label="Contacter l'hôtel sur WhatsApp"
            className="relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-xl border-0 bg-transparent text-[#6B6056] hover:text-[#15803D] cursor-pointer select-none active:scale-[0.94] transition-all duration-150"
          >
            <OfficialWhatsAppIcon className="w-5 h-5 shrink-0 text-[#1EA853]" />
            <span className="mt-1 text-[11px] leading-none tracking-tight font-medium">
              WhatsApp
            </span>
          </button>

          {/* 4. Chat IA */}
          <button
            type="button"
            onClick={handleToggleAiBubble}
            aria-pressed={aiBubbleVisible}
            aria-label={
              aiBubbleVisible
                ? 'Masquer la bulle Chat IA'
                : 'Afficher la bulle Chat IA'
            }
            className="relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-xl border-0 bg-transparent cursor-pointer select-none active:scale-[0.94] transition-all duration-150"
            style={
              aiBubbleVisible
                ? { color: primaryColor, backgroundColor: hexToRgba(primaryColor, 0.08) }
                : { color: '#6B6056' }
            }
          >
            {aiBubbleVisible && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-4 h-[2.5px] rounded-b-full"
                style={{ backgroundColor: primaryColor }}
              />
            )}
            <BotMessageSquare
              className="w-5 h-5 shrink-0"
              style={{ color: primaryColor }}
              strokeWidth={aiBubbleVisible ? 2.25 : 1.9}
            />
            <span
              className={`mt-1 text-[11px] leading-none tracking-tight ${
                aiBubbleVisible ? 'font-bold' : 'font-medium'
              }`}
            >
              Chat IA
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
