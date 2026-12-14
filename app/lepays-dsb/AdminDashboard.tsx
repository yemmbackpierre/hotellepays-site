'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BedDouble,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ChevronRight,
  Compass,
  Database,
  ExternalLink,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquareQuote,
  Newspaper,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import type { AdminSession } from '@/app/lib/adminAuth';
import type { SiteContent } from '@/app/lib/siteContent';
import EmailTemplatesEditor from './EmailTemplatesEditor';
import ReservationsManager from './ReservationsManager';
import BackendArchitectureManager from './BackendArchitectureManager';
import FestiveEventsManager from './FestiveEventsManager';

import HeaderEditor from './template_part/HeaderEditor';
import SliderEditor from './template_part/SliderEditor';
import AboutEditor from './template_part/AboutEditor';
import FeaturesEditor from './template_part/FeaturesEditor';
import ServicesEditor from './template_part/ServicesEditor';
import RoomsEditor from './template_part/RoomsEditor';
import GalleryEditor from './template_part/GalleryEditor';
import InstagramEditor from './template_part/InstagramEditor';
import ExploreEditor from './template_part/ExploreEditor';
import TestimonialsEditor from './template_part/TestimonialsEditor';
import PostsEditor from './template_part/PostsEditor';
import PricingsEditor from './template_part/PricingsEditor';
import FaqsEditor from './template_part/FaqsEditor';
import ContactEditor from './template_part/ContactEditor';
import FooterEditor from './template_part/FooterEditor';
import { inputClass } from './template_part/utils';

interface AdminDashboardProps {
  initialContent: SiteContent;
  admin: AdminSession;
  onInMemoryLogout?: () => void;
}

type SectionKey =
  | 'header'
  | 'slider'
  | 'about'
  | 'features'
  | 'services'
  | 'rooms'
  | 'suites'
  | 'presentationRooms'
  | 'gallery'
  | 'instagram'
  | 'foods'
  | 'destinations'
  | 'testimonials'
  | 'posts'
  | 'pricings'
  | 'faqs'
  | 'contact'
  | 'footer'
  | 'emailTemplates'
  | 'reservations'
  | 'festiveEvents'
  | 'system';

interface NavItem {
  key: SectionKey;
  title: string;
  shortTitle?: string;
  description: string;
  icon: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Réservations & Clients',
    items: [
      {
        key: 'reservations',
        title: 'Réservations',
        shortTitle: 'Réservations',
        description: 'Confirmations, modifications, annulations et suivi client',
        icon: <CalendarCheck className="w-4 h-4" />,
      },
      {
        key: 'emailTemplates',
        title: "Modèles d'e-mails",
        shortTitle: 'E-mails',
        description: 'Messages automatiques de confirmation et notifications',
        icon: <Mail className="w-4 h-4" />,
      },
    ],
  },
  {
    label: 'Hébergement & Tarifs',
    items: [
      {
        key: 'rooms',
        title: 'Chambres',
        shortTitle: 'Chambres',
        description: 'Chambres standard et classiques',
        icon: <BedDouble className="w-4 h-4" />,
      },
      {
        key: 'suites',
        title: 'Suites',
        shortTitle: 'Suites',
        description: 'Suites et chambres premium',
        icon: <BedDouble className="w-4 h-4" />,
      },
      {
        key: 'presentationRooms',
        title: 'Chambres Confort',
        shortTitle: 'Carrousel',
        description: 'Sélection affichée sur le carrousel d’accueil',
        icon: <BedDouble className="w-4 h-4" />,
      },
      {
        key: 'pricings',
        title: 'Grille Tarifaire',
        shortTitle: 'Tarifs',
        description: 'Tarifs indicatifs et formules d’hébergement',
        icon: <Tag className="w-4 h-4" />,
      },
    ],
  },
  {
    label: 'Identité & Accueil',
    items: [
      {
        key: 'header',
        title: 'En-tête & Logos',
        description: 'Logos principaux, navigation et coordonnées rapides',
        icon: <LayoutDashboard className="w-4 h-4" />,
      },
      {
        key: 'slider',
        title: 'Bannière Slider',
        description: 'Diapositives, accroches et boutons d’accueil',
        icon: <ImageIcon className="w-4 h-4" />,
      },
      {
        key: 'about',
        title: 'À propos',
        description: 'Présentation de l’établissement et points forts',
        icon: <FileText className="w-4 h-4" />,
      },
      {
        key: 'features',
        title: 'Équipements',
        description: 'Atouts et installations mis en avant',
        icon: <Sparkles className="w-4 h-4" />,
      },
      {
        key: 'services',
        title: 'Services',
        description: 'Prestations proposées aux voyageurs',
        icon: <Sparkles className="w-4 h-4" />,
      },
      {
        key: 'festiveEvents',
        title: 'Apparence & Événements festifs',
        shortTitle: 'Événements',
        description:
          'Célébrations saisonnières, Studio de prévisualisation, bannières et promotions programmées',
        icon: <Sparkles className="w-4 h-4" />,
      },
    ],
  },
  {
    label: 'Médias & Découverte',
    items: [
      {
        key: 'gallery',
        title: 'Galerie Photos',
        description: 'Visuels de l’hôtel et des espaces extérieurs',
        icon: <Camera className="w-4 h-4" />,
      },
      {
        key: 'instagram',
        title: 'Feed Instagram',
        description: 'Publications et aperçus sociaux',
        icon: <Camera className="w-4 h-4" />,
      },
      {
        key: 'foods',
        title: 'Plats Traditionnels',
        description: 'Spécialités culinaires et restauration',
        icon: <Utensils className="w-4 h-4" />,
      },
      {
        key: 'destinations',
        title: 'Destinations',
        description: 'Excursions et lieux à découvrir à proximité',
        icon: <Compass className="w-4 h-4" />,
      },
    ],
  },
  {
    label: 'Contenu & Infos',
    items: [
      {
        key: 'testimonials',
        title: 'Témoignages',
        description: 'Avis et retours d’expérience des clients',
        icon: <MessageSquareQuote className="w-4 h-4" />,
      },
      {
        key: 'posts',
        title: 'Articles Blog',
        description: 'Actualités, guides et nouveautés de l’hôtel',
        icon: <Newspaper className="w-4 h-4" />,
      },
      {
        key: 'faqs',
        title: 'Foire aux questions',
        description: 'Réponses aux questions fréquentes',
        icon: <HelpCircle className="w-4 h-4" />,
      },
      {
        key: 'contact',
        title: 'Page Contact',
        description: 'Adresse, téléphone, e-mail et accès',
        icon: <Phone className="w-4 h-4" />,
      },
      {
        key: 'footer',
        title: 'Pied de page',
        description: 'Mentions, liens utiles et informations légales',
        icon: <PanelBottom className="w-4 h-4" />,
      },
    ],
  },
  {
    label: 'Système & Données',
    items: [
      {
        key: 'system',
        title: 'Architecture & Sauvegardes',
        shortTitle: 'Backends',
        description: 'SQLite CMS indépendant, PocketBase opérationnel, Firebase et sauvegardes',
        icon: <Database className="w-4 h-4" />,
      },
    ],
  },
];

const LODGING_SUBTABS: Array<{ key: SectionKey; label: string }> = [
  { key: 'rooms', label: 'Chambres' },
  { key: 'suites', label: 'Suites' },
  { key: 'presentationRooms', label: 'Carrousel' },
  { key: 'pricings', label: 'Tarifs' },
];

const SIDEBAR_STORAGE_KEY = 'lepays_dsb_sidebar_collapsed';

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'LP').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function AdminDashboard({
  initialContent,
  admin,
  onInMemoryLogout,
}: AdminDashboardProps) {
  const router = useRouter();
  const [content, setContent] = useState<SiteContent>(initialContent);
  const [activeSection, setActiveSection] = useState<SectionKey>('reservations');
  const [navSearch, setNavSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarTooltip, setSidebarTooltip] = useState<{
    title: string;
    group: string;
    top: number;
    left: number;
  } | null>(null);
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Media picker modal state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerImages, setPickerImages] = useState<string[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCallback, setPickerCallback] = useState<((url: string) => void) | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === '1') {
        Promise.resolve().then(() => setSidebarCollapsed(true));
      }
    } catch {
      // ignore localStorage read errors
    }
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.has('r_sso_s') || sp.has('user_key')) {
      sp.delete('r_sso_s');
      sp.delete('user_key');
      const remaining = sp.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarTooltip(null);
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore localStorage write errors
      }
      return next;
    });
  };

  const notify = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 4500);
  };

  const updateContent = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => {
    setContent((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const getActiveMeta = (section: SectionKey) => {
    for (const group of NAV_GROUPS) {
      const found = group.items.find((item) => item.key === section);
      if (found) {
        return { groupLabel: group.label, ...found };
      }
    }
    return {
      groupLabel: 'Administration',
      key: section,
      title: 'Gestion du site',
      description: '',
      icon: <LayoutDashboard className="w-4 h-4" />,
    };
  };

  const activeMeta = getActiveMeta(activeSection);

  const filteredGroups = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return NAV_GROUPS;
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          group.label.toLowerCase().includes(q)
      ),
    })).filter((group) => group.items.length > 0);
  }, [navSearch]);

  const isLodgingSection =
    activeSection === 'rooms' ||
    activeSection === 'suites' ||
    activeSection === 'presentationRooms' ||
    activeSection === 'pricings';

  const isMobileMoreActive =
    activeSection !== 'reservations' &&
    activeSection !== 'emailTemplates' &&
    !isLodgingSection;

  const isFlatSection =
    activeSection === 'reservations' ||
    activeSection === 'emailTemplates' ||
    activeSection === 'festiveEvents' ||
    activeSection === 'system';

  const openMediaPicker = async (cb: (url: string) => void) => {
    setPickerCallback(() => cb);
    setPickerOpen(true);
    setPickerSearch('');
    setPickerLoading(true);
    try {
      const res = await fetch('/api/admin/assets/', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.images)) {
        setPickerImages(data.images);
      } else {
        notify('error', data?.error || 'Impossible de charger la médiathèque.');
      }
    } catch {
      notify('error', 'Erreur réseau lors du chargement des images.');
    } finally {
      setPickerLoading(false);
    }
  };

  const filteredImages = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return pickerImages;
    return pickerImages.filter((img) => img.toLowerCase().includes(q));
  }, [pickerImages, pickerSearch]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/content/', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(content),
      });
      const data = await res.json();
      if (!res.ok) {
        notify('error', data?.error || 'Échec de la sauvegarde.');
      } else {
        if (data?.content) {
          setContent(data.content);
        }
        setDirty(false);
        notify('success', 'Modifications enregistrées et publiées sur le site.');
        router.refresh();
      }
    } catch {
      notify('error', 'Erreur réseau lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/admin/content/', {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        notify('error', data?.error || 'Impossible de réinitialiser.');
      } else {
        if (data?.content) setContent(data.content);
        setDirty(false);
        setShowResetConfirm(false);
        notify('success', 'Contenu restauré aux valeurs par défaut.');
        router.refresh();
      }
    } catch {
      notify('error', 'Erreur réseau lors de la réinitialisation.');
    } finally {
      setResetting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout/', { method: 'POST', credentials: 'include' });
    } finally {
      if (onInMemoryLogout) {
        onInMemoryLogout();
      } else {
        window.location.assign('/lepays-dsb/login/');
      }
    }
  };

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'header':
        return (
          <HeaderEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'slider':
        return (
          <SliderEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'about':
        return (
          <AboutEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'features':
        return (
          <FeaturesEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'services':
        return (
          <ServicesEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'rooms':
        return (
          <RoomsEditor
            sectionKey="rooms"
            heading="Chambres Standard & Classiques"
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'suites':
        return (
          <RoomsEditor
            sectionKey="suites"
            heading="Suites & Chambres Premium"
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'presentationRooms':
        return (
          <RoomsEditor
            sectionKey="presentationRooms"
            heading="Chambres Confort (Carrousel Accueil)"
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'gallery':
        return (
          <GalleryEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'instagram':
        return (
          <InstagramEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'foods':
        return (
          <ExploreEditor
            sectionKey="foods"
            heading="Plats Traditionnels à Découvrir"
            defaultType="Plat"
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'destinations':
        return (
          <ExploreEditor
            sectionKey="destinations"
            heading="Destinations & Excursions"
            defaultType="Excursion"
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'testimonials':
        return (
          <TestimonialsEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'posts':
        return (
          <PostsEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'pricings':
        return <PricingsEditor content={content} updateContent={updateContent} />;
      case 'faqs':
        return <FaqsEditor content={content} updateContent={updateContent} />;
      case 'contact':
        return <ContactEditor content={content} updateContent={updateContent} />;
      case 'footer':
        return (
          <FooterEditor
            content={content}
            updateContent={updateContent}
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'emailTemplates':
        return (
          <EmailTemplatesEditor
            value={content.emailTemplates}
            footerContact={content.footer.contact}
            adminEmail={admin.email}
            onChange={(next) => updateContent('emailTemplates', next)}
            onNotify={notify}
          />
        );
      case 'reservations':
        return <ReservationsManager onNotify={notify} />;
      case 'festiveEvents':
        return (
          <FestiveEventsManager
            initialConfig={content.festiveConfig}
            onConfigSaved={(nextConfig) =>
              setContent((prev) => ({ ...prev, festiveConfig: nextConfig }))
            }
            openMediaPicker={openMediaPicker}
            notify={notify}
          />
        );
      case 'system':
        return <BackendArchitectureManager onNotify={notify} />;
    }
  };

  const selectSection = (key: SectionKey) => {
    setActiveSection(key);
    setMobileMenuOpen(false);
    setSidebarTooltip(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const showCollapsedTooltip = (
    el: HTMLElement,
    title: string,
    group: string
  ) => {
    const rect = el.getBoundingClientRect();
    setSidebarTooltip({
      title,
      group,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  };

  const renderSidebarNavigation = (collapsed: boolean, isDrawer = false) => {
    const groupsToRender = collapsed ? NAV_GROUPS : filteredGroups;
    const initials = getInitials(admin.name, admin.email);

    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Search bar (Expanded) or Quick Expand Search Button (Collapsed) */}
        <div
          className={`border-b border-[#ECE8E0] bg-white shrink-0 ${
            collapsed ? 'p-3 flex justify-center' : 'p-3.5'
          }`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => {
                setSidebarTooltip(null);
                setSidebarCollapsed(false);
                try {
                  window.localStorage.setItem(SIDEBAR_STORAGE_KEY, '0');
                } catch {
                  // ignore
                }
                setTimeout(() => navSearchInputRef.current?.focus(), 220);
              }}
              onMouseEnter={(e) =>
                showCollapsedTooltip(
                  e.currentTarget,
                  'Rechercher une rubrique',
                  'Déployer le menu'
                )
              }
              onMouseLeave={() => setSidebarTooltip(null)}
              onFocus={(e) =>
                showCollapsedTooltip(
                  e.currentTarget,
                  'Rechercher une rubrique',
                  'Déployer le menu'
                )
              }
              onBlur={() => setSidebarTooltip(null)}
              aria-label="Déployer et rechercher une rubrique"
              className="w-11 h-10 rounded-xl bg-[#FAF9F6] hover:bg-[#F1EFEA] border border-[#E6E2DA] text-[#6B6056] hover:text-[#1C1714] inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          ) : (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#877B6F] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={isDrawer ? undefined : navSearchInputRef}
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Filtrer une rubrique..."
                className="w-full min-h-[40px] pl-9 pr-8 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs text-[#1C1714] placeholder-[#9B9186] focus:outline-none focus:bg-white focus:border-[#9A6B1E] transition-colors"
              />
              {navSearch && (
                <button
                  type="button"
                  onClick={() => setNavSearch('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] inline-flex items-center justify-center text-[#877B6F] hover:text-[#1C1714] bg-transparent border-0 p-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Sections d'administration"
          className={`flex-1 overflow-y-auto ${
            collapsed ? 'px-2.5 py-3 space-y-2' : 'px-3 py-4 space-y-5'
          }`}
        >
          {groupsToRender.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B6056]">
              Aucune rubrique pour « {navSearch} ».
            </div>
          ) : (
            groupsToRender.map((group, groupIdx) => (
              <div key={group.label}>
                {collapsed ? (
                  groupIdx > 0 && <div className="w-7 h-px bg-[#ECE8E0] mx-auto my-2" />
                ) : (
                  <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8A7F73]">
                    {group.label}
                  </div>
                )}

                <div className={collapsed ? 'space-y-1.5' : 'space-y-0.5'}>
                  {group.items.map((item) => {
                    const active = activeSection === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => selectSection(item.key)}
                        aria-label={item.title}
                        aria-current={active ? 'page' : undefined}
                        onMouseEnter={(e) => {
                          if (collapsed) {
                            showCollapsedTooltip(e.currentTarget, item.title, group.label);
                          }
                        }}
                        onMouseLeave={() => {
                          if (collapsed) setSidebarTooltip(null);
                        }}
                        onFocus={(e) => {
                          if (collapsed) {
                            showCollapsedTooltip(e.currentTarget, item.title, group.label);
                          }
                        }}
                        onBlur={() => {
                          if (collapsed) setSidebarTooltip(null);
                        }}
                        className={`transition-all duration-150 cursor-pointer border ${
                          collapsed
                            ? `w-11 h-11 mx-auto rounded-xl flex items-center justify-center ${
                                active
                                  ? 'bg-[#1F1915] text-[#E5B869] border-[#1F1915] shadow-xs'
                                  : 'bg-transparent border-transparent text-[#5E544B] hover:bg-[#F4F2ED] hover:text-[#1C1714]'
                              }`
                            : `w-full min-h-[40px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs text-left ${
                                active
                                  ? 'bg-[#FAF3E6] text-[#855B16] border-[#E7D5B3] font-semibold shadow-2xs'
                                  : 'bg-transparent border-transparent text-[#3A332C] hover:bg-[#F4F2ED] hover:text-[#1C1714] font-medium'
                              }`
                        }`}
                      >
                        {collapsed ? (
                          <span className="shrink-0">{item.icon}</span>
                        ) : (
                          <>
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={
                                  active ? 'text-[#9A6B1E] shrink-0' : 'text-[#877B6F] shrink-0'
                                }
                              >
                                {item.icon}
                              </span>
                              <span className="truncate">{item.title}</span>
                            </span>
                            {active && (
                              <ChevronRight className="w-3.5 h-3.5 text-[#9A6B1E] shrink-0" />
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </nav>

        {/* Admin Profile Footer */}
        <div
          className={`border-t border-[#ECE8E0] bg-[#FAF9F6] shrink-0 ${
            collapsed ? 'p-2.5 flex justify-center' : 'p-3.5 space-y-2.5'
          }`}
        >
          {collapsed ? (
            <div
              tabIndex={0}
              onMouseEnter={(e) =>
                showCollapsedTooltip(
                  e.currentTarget,
                  admin.name,
                  `${admin.email} · ${admin.role || 'Admin'}`
                )
              }
              onMouseLeave={() => setSidebarTooltip(null)}
              onFocus={(e) =>
                showCollapsedTooltip(
                  e.currentTarget,
                  admin.name,
                  `${admin.email} · ${admin.role || 'Admin'}`
                )
              }
              onBlur={() => setSidebarTooltip(null)}
              className="w-10 h-10 rounded-xl bg-[#1F1915] text-[#E5B869] font-dsb-mono text-xs font-bold inline-flex items-center justify-center cursor-default"
            >
              {initials}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#1F1915] text-[#E5B869] font-dsb-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#1C1714] truncate">{admin.name}</div>
                  <div className="text-[11px] text-[#6B6056] truncate">{admin.email}</div>
                </div>
              </div>
              {isDrawer && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    href="/"
                    target="_blank"
                    className="min-h-[40px] px-3 rounded-xl border border-[#DED8CE] bg-white text-[#1C1714] text-xs font-medium no-underline inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#6B6056]" />
                    <span>Voir le site</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="min-h-[40px] px-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Quitter</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1714] flex flex-col lg:flex-row box-border">
      {/* DESKTOP COLLAPSIBLE SIDEBAR (>= lg) */}
      <aside
        aria-label="Menu latéral d'administration"
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-[#E7E1D7] transition-[width] duration-200 ease-out ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[256px]'
        }`}
      >
        <div className="sticky top-0 h-screen flex flex-col">
          {/* Sidebar Brand & Collapse Toggle */}
          <div
            className={`h-16 border-b border-[#ECE8E0] flex items-center shrink-0 ${
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4 gap-2'
            }`}
          >
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#1F1915] text-[#E5B869] font-dsb-serif font-semibold text-sm inline-flex items-center justify-center shrink-0 shadow-2xs">
                  LP
                </span>
                <div className="min-w-0">
                  <div className="font-dsb-serif text-sm font-semibold text-[#1C1714] truncate leading-tight">
                    Hôtel Le Pays
                  </div>
                  <div className="text-[11px] text-[#7A6F64] truncate">
                    Gestion PMS &amp; CMS
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={
                sidebarCollapsed
                  ? 'Déployer le menu latéral'
                  : 'Réduire le menu latéral'
              }
              aria-label={
                sidebarCollapsed
                  ? 'Déployer le menu latéral'
                  : 'Réduire le menu latéral'
              }
              aria-expanded={!sidebarCollapsed}
              className="w-9 h-9 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-[#4A4037] hover:text-[#1C1714] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#9A6B1E]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {renderSidebarNavigation(sidebarCollapsed, false)}
          </div>
        </div>
      </aside>

      {/* DESKTOP PORTAL TOOLTIP FOR COLLAPSED SIDEBAR */}
      {sidebarCollapsed &&
        sidebarTooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: `${sidebarTooltip.top}px`,
              left: `${sidebarTooltip.left}px`,
            }}
            className="hidden lg:block -translate-y-1/2 z-[80] pointer-events-none px-3 py-2 rounded-xl bg-[#1F1915] text-white border border-[#3A3029] shadow-[0_12px_30px_-8px_rgba(28,23,20,0.45)] whitespace-nowrap"
          >
            <div className="text-xs font-semibold leading-tight">{sidebarTooltip.title}</div>
            <div className="text-[10px] text-[#E5B869] mt-0.5 leading-tight">
              {sidebarTooltip.group}
            </div>
          </div>,
          document.body
        )}

      {/* RIGHT WORKSPACE COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* MOBILE APP BAR (< lg): Hamburger + Brand/Title + Quick Save/Site */}
        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-white/95 backdrop-blur-md border-b border-[#E6E2DA]">
          <div className="h-12 px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Ouvrir le menu latéral"
                className="min-w-[38px] min-h-[38px] rounded-xl bg-[#F4F2ED] hover:bg-[#EAE5DC] text-[#1C1714] border border-[#E6E2DA] inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className="w-7 h-7 rounded-lg bg-[#1F1915] text-[#E5B869] font-dsb-serif font-semibold text-xs inline-flex items-center justify-center shrink-0">
                LP
              </span>
              <span className="text-sm font-semibold text-[#1C1714] truncate">
                {activeMeta.title}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {dirty ? (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="min-h-[36px] px-3 rounded-xl bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-50 text-white text-xs font-semibold border-0 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Envoi...' : 'Enregistrer'}</span>
                </button>
              ) : (
                <Link
                  href="/"
                  target="_blank"
                  className="min-h-[36px] px-2.5 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] text-[#3A332C] text-xs font-medium no-underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#9A6B1E]" />
                  <span>Site</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* DESKTOP TOP BAR (>= lg): Clean PMS Breadcrumb + Global Controls */}
        <header className="hidden lg:flex sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#E6E2DA] px-6 xl:px-8 items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={
                sidebarCollapsed
                  ? 'Déployer le menu latéral'
                  : 'Réduire le menu latéral'
              }
              aria-label={
                sidebarCollapsed
                  ? 'Déployer le menu latéral'
                  : 'Réduire le menu latéral'
              }
              className="w-9 h-9 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] hover:bg-[#F1EFEA] text-[#5E544B] hover:text-[#1C1714] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#9A6B1E]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span className="font-medium text-[#7A6F64] whitespace-nowrap shrink-0">
                {activeMeta.groupLabel}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#CFC7B9] shrink-0" />
              <span className="font-semibold text-[#1C1714] truncate text-sm">
                {activeMeta.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {dirty && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 whitespace-nowrap mr-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                <span>Modifications non publiées</span>
              </span>
            )}

            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-medium no-underline whitespace-nowrap shrink-0 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#6B6056]" />
              <span>Voir le site</span>
            </Link>

            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#6B6056]" />
              <span>Réinitialiser</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !dirty}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold border-0 cursor-pointer whitespace-nowrap shrink-0 transition-colors shadow-2xs"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Déconnexion"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-[#DED8CE] bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-[#6B6056] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Quitter</span>
            </button>
          </div>
        </header>

        {/* Toast Notification (positioned cleanly above mobile bottom bar) */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-16 lg:bottom-5 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-md pointer-events-none"
          >
            <div
              className={`pointer-events-auto flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs font-medium shadow-lg border bg-white ${
                toast.type === 'success'
                  ? 'border-emerald-200 text-emerald-950'
                  : 'border-red-200 text-red-950'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-700 mt-0.5" />
              )}
              <span className="leading-relaxed">{toast.message}</span>
            </div>
          </div>
        )}

        {/* MOBILE LEFT-SLIDING DRAWER (< lg) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              aria-label="Menu latéral mobile"
              className="relative z-10 w-[84vw] max-w-[320px] h-full bg-white border-r border-[#E6E2DA] flex flex-col overflow-hidden shadow-2xl dsb-drawer-enter"
            >
              <div className="px-4 py-3.5 pt-safe border-b border-[#ECE8E0] flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#1F1915] text-[#E5B869] font-dsb-serif font-semibold text-sm inline-flex items-center justify-center shrink-0">
                    LP
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[#1C1714] m-0 truncate font-dsb-serif">
                      Hôtel Le Pays
                    </h2>
                    <p className="text-[11px] text-[#6B6056] m-0 truncate">
                      Administration &amp; Réservations
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu latéral"
                  className="min-w-[38px] min-h-[38px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 flex flex-col">
                {renderSidebarNavigation(false, true)}
              </div>

              <div className="px-4 py-2.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowResetConfirm(true);
                  }}
                  className="min-h-[38px] px-3 rounded-xl border border-[#DED8CE] bg-white text-[#3A332C] text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#6B6056]" />
                  <span>Réinitialiser le site</span>
                </button>
                <span className="text-[11px] text-[#877B6F]">Sendou · Sénégal</span>
              </div>
            </aside>
          </div>
        )}

        {/* Active Viewport Content */}
        <main className="flex-1 min-w-0 px-4 pt-4 pb-20 sm:px-6 sm:pt-5 lg:px-8 lg:py-7 box-border">
          <div className="w-full max-w-[1440px] mx-auto space-y-5 lg:space-y-6 box-border">
            {/* Quick Lodging Sub-Tabs on Mobile when inside Hébergement */}
            {isLodgingSection && (
              <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto scrollbar-none p-1 rounded-xl bg-[#ECE8DF]">
                {LODGING_SUBTABS.map((tab) => {
                  const active = activeSection === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => selectSection(tab.key)}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-[#1C1714] shadow-xs'
                          : 'bg-transparent text-[#6B6056]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Section Title Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-1">
              <div className="space-y-1.5">
                <div className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-[#8F6516]">
                  <span>{activeMeta.groupLabel}</span>
                </div>
                <h1 className="font-dsb-serif text-2xl sm:text-[28px] lg:text-[32px] leading-[1.15] font-semibold text-[#1C1714] tracking-tight m-0">
                  {activeMeta.title}
                </h1>
                {activeMeta.description && (
                  <p className="text-xs sm:text-sm text-[#6B6056] m-0">
                    {activeMeta.description}
                  </p>
                )}
              </div>
            </div>

            {/* Section Body */}
            {isFlatSection ? (
              renderActiveSection()
            ) : (
              <div className="rounded-2xl bg-white border border-[#E7E1D7] p-4 sm:p-6 shadow-[0_2px_10px_-6px_rgba(28,23,20,0.06)]">
                {renderActiveSection()}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* MOBILE BOTTOM TAB BAR (< lg): 52px + safe-area in natural thumb zone */}
      <nav
        aria-label="Navigation rapide mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E6E2DA] pb-safe"
      >
        <div className="grid grid-cols-4 h-[52px] items-center">
          <button
            type="button"
            onClick={() => selectSection('reservations')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 bg-transparent border-0 cursor-pointer transition-colors ${
              activeSection === 'reservations' ? 'text-[#9A6B1E]' : 'text-[#6B6056]'
            }`}
          >
            <CalendarCheck className="w-5 h-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Réservations
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectSection('rooms')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 bg-transparent border-0 cursor-pointer transition-colors ${
              isLodgingSection ? 'text-[#9A6B1E]' : 'text-[#6B6056]'
            }`}
          >
            <BedDouble className="w-5 h-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Chambres
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectSection('emailTemplates')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 bg-transparent border-0 cursor-pointer transition-colors ${
              activeSection === 'emailTemplates' ? 'text-[#9A6B1E]' : 'text-[#6B6056]'
            }`}
          >
            <Mail className="w-5 h-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              E-mails
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 bg-transparent border-0 cursor-pointer transition-colors ${
              mobileMenuOpen || isMobileMoreActive ? 'text-[#9A6B1E]' : 'text-[#6B6056]'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Menu
            </span>
          </button>
        </div>
      </nav>

      {/* Media Library Modal / Mobile Bottom Sheet */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setPickerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-4xl h-[88dvh] md:h-auto md:max-h-[85vh] bg-white border border-[#E6E2DA] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="px-5 py-3.5 border-b border-[#ECE8E0] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-[#1C1714] m-0">
                  Médiathèque
                </h2>
                <p className="text-xs text-[#6B6056] m-0">
                  Sélectionnez une image existante dans le dossier des médias.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Fermer la médiathèque"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F4F2ED] hover:bg-[#E7E3DA] text-[#1C1714] border-0 cursor-pointer inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-[#ECE8E0] bg-[#FAF9F6]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#877B6F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Rechercher une image par nom ou chemin..."
                  className={`${inputClass} pl-10 bg-white min-h-[44px]`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-safe bg-[#F7F6F3]">
              {pickerLoading ? (
                <div className="py-14 flex items-center justify-center gap-2 text-[#6B6056] text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Chargement des images...</span>
                </div>
              ) : filteredImages.length === 0 ? (
                <div className="py-14 text-center text-[#6B6056] text-xs">
                  Aucune image trouvée.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredImages.map((imgUrl) => (
                    <button
                      key={imgUrl}
                      type="button"
                      onClick={() => {
                        if (pickerCallback) {
                          pickerCallback(imgUrl);
                        }
                        setPickerOpen(false);
                      }}
                      className="group rounded-xl bg-white border border-[#E6E2DA] hover:border-[#9A6B1E] overflow-hidden text-left p-0 cursor-pointer transition-colors"
                    >
                      <div className="aspect-video bg-[#F4F2ED] overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={imgUrl}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-103 transition-transform"
                        />
                      </div>
                      <div className="px-2.5 py-2 text-[11px] text-[#3A332C] truncate border-t border-[#F0ECE4]">
                        {imgUrl}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal / Bottom Sheet */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4">
          <div
            className="fixed inset-0"
            onClick={() => setShowResetConfirm(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full md:max-w-md bg-white border border-[#E6E2DA] rounded-t-3xl md:rounded-2xl overflow-hidden shadow-2xl dsb-sheet-enter">
            <div className="w-10 h-1.5 bg-[#D8D2C7] rounded-full mx-auto mt-3 mb-1 md:hidden" />
            <div className="p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#1C1714] m-0">
                Réinitialiser le contenu du site ?
              </h2>
              <p className="text-xs text-[#5E544B] leading-relaxed m-0">
                Tous les textes et images personnalisés seront remplacés par les valeurs par
                défaut d&apos;origine. Cette action est irréversible.
              </p>
            </div>
            <div className="px-5 py-3.5 pb-safe border-t border-[#ECE8E0] bg-white flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[#DED8CE] bg-white hover:bg-[#FAF9F6] text-[#3A332C] text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold border-0 cursor-pointer"
              >
                {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Réinitialiser</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}