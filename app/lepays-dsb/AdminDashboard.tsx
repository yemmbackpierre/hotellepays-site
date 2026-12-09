'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Image as ImageIcon,
  FileText,
  BedDouble,
  Utensils,
  Compass,
  MessageSquareQuote,
  Newspaper,
  Tag,
  HelpCircle,
  Phone,
  PanelBottom,
  Sparkles,
  Camera,
  Save,
  RotateCcw,
  LogOut,
  ExternalLink,
  Search,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Menu,
  Mail,
  CalendarCheck,
  ChevronRight,
} from 'lucide-react';
import type { AdminSession } from '@/app/lib/adminAuth';
import type { SiteContent } from '@/app/lib/siteContent';
import EmailTemplatesEditor from './EmailTemplatesEditor';
import ReservationsManager from './ReservationsManager';

// Modular template parts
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
  | 'reservations';

interface NavItem {
  key: SectionKey;
  title: string;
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
        description: 'Suivi des demandes, statuts et séjours clients',
        icon: <CalendarCheck className="w-4 h-4" />,
      },
      {
        key: 'emailTemplates',
        title: "Modèles d'e-mails",
        description: 'Messages automatiques de confirmation et contact',
        icon: <Mail className="w-4 h-4" />,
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
    ],
  },
  {
    label: 'Hébergement',
    items: [
      {
        key: 'rooms',
        title: 'Chambres',
        description: 'Chambres standard et classiques',
        icon: <BedDouble className="w-4 h-4" />,
      },
      {
        key: 'suites',
        title: 'Suites',
        description: 'Suites et chambres premium',
        icon: <BedDouble className="w-4 h-4" />,
      },
      {
        key: 'presentationRooms',
        title: 'Chambres Confort',
        description: 'Sélection affichée sur le carrousel d’accueil',
        icon: <BedDouble className="w-4 h-4" />,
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
        key: 'pricings',
        title: 'Grille Tarifaire',
        description: 'Tarifs indicatifs et formules d’hébergement',
        icon: <Tag className="w-4 h-4" />,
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
];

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

  const activeMeta = useMemo(() => {
    for (const group of NAV_GROUPS) {
      const found = group.items.find((item) => item.key === activeSection);
      if (found) {
        return { groupLabel: group.label, ...found };
      }
    }
    return {
      groupLabel: 'Administration',
      key: activeSection,
      title: 'Gestion du site',
      description: '',
      icon: <LayoutDashboard className="w-4 h-4" />,
    };
  }, [activeSection]);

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
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-gray-200 bg-white">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Filtrer une rubrique..."
            className="w-full h-9 pl-8 pr-7 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:bg-white focus:border-[#9A6B1E]"
          />
          {navSearch && (
            <button
              type="button"
              onClick={() => setNavSearch('')}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 bg-transparent border-0 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <nav aria-label="Sections d'administration" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {filteredGroups.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-500">
            Aucune rubrique pour « {navSearch} ».
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = activeSection === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setActiveSection(item.key);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left border-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#9A6B1E]/10 text-[#855B16] font-semibold'
                          : 'bg-transparent text-gray-700 hover:bg-gray-100 hover:text-gray-950 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className={active ? 'text-[#9A6B1E] shrink-0' : 'text-gray-400 shrink-0'}>
                          {item.icon}
                        </span>
                        <span className="truncate">{item.title}</span>
                      </span>
                      {active && <ChevronRight className="w-3.5 h-3.5 text-[#9A6B1E] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </nav>

      <div className="p-3 border-t border-gray-200 bg-gray-50/80 text-[11px] text-gray-500">
        <div className="font-medium text-gray-700 truncate">{admin.name}</div>
        <div className="truncate">{admin.email}</div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen bg-[#F7F8FA] text-gray-900 flex flex-col"
      style={{ fontFamily: 'var(--font-login-sans), system-ui, -apple-system, sans-serif' }}
    >
      {/* Top Bar claire et fonctionnelle */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-gray-200 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer shrink-0"
            aria-label="Ouvrir le menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-900 truncate">
                Hôtel Le Pays
              </span>
              <span className="text-gray-300">/</span>
              <span className="text-xs font-medium text-[#9A6B1E] truncate">
                Administration
              </span>
            </div>
            <p className="text-xs text-gray-500 truncate m-0 hidden sm:block">
              {admin.name} · {admin.email}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {dirty && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Non enregistré
            </span>
          )}

          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium no-underline transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
            <span className="hidden sm:inline">Voir le site</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-gray-500" />
            <span className="hidden md:inline">Réinitialiser</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !dirty}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold border-0 cursor-pointer transition-colors"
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
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-gray-600 text-xs font-medium cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div role="status" className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`flex items-start gap-2.5 rounded-xl px-4 py-3 text-xs font-medium shadow-lg border bg-white ${
              toast.type === 'success'
                ? 'border-emerald-200 text-emerald-900'
                : 'border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            )}
            <span className="leading-relaxed">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Corps principal */}
      <div className="flex-1 flex min-h-0">
        {/* Sidebar Desktop */}
        <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-gray-200">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{renderSidebarContent()}</div>
        </aside>

        {/* Drawer Mobile */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-gray-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-gray-200 h-full">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Zone d'édition */}
        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* En-tête de section clair */}
            <div className="bg-white border border-gray-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500 mb-0.5">
                  <span>{activeMeta.groupLabel}</span>
                  <ChevronRight className="w-3 h-3 text-gray-400" />
                  <span className="text-[#9A6B1E] font-semibold">{activeMeta.title}</span>
                </div>
                <h1 className="text-lg font-semibold text-gray-900 m-0">{activeMeta.title}</h1>
                {activeMeta.description && (
                  <p className="text-xs text-gray-500 mt-0.5 m-0">{activeMeta.description}</p>
                )}
              </div>
            </div>

            {/* Composant de la section active */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6">
              {renderActiveSection()}
            </div>
          </div>
        </main>
      </div>

      {/* Media Library Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] bg-white border border-gray-200 rounded-xl flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900 m-0">Médiathèque</h2>
                <p className="text-xs text-gray-500 m-0">
                  Sélectionnez une image existante dans le dossier des médias.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Fermer la médiathèque"
                className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 border-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-gray-200 bg-gray-50/60">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Rechercher une image par nom ou chemin..."
                  className={`${inputClass} pl-10 bg-white`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              {pickerLoading ? (
                <div className="py-14 flex items-center justify-center gap-2 text-gray-500 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Chargement des images...</span>
                </div>
              ) : filteredImages.length === 0 ? (
                <div className="py-14 text-center text-gray-500 text-xs">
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
                      className="group rounded-lg bg-white border border-gray-200 hover:border-[#9A6B1E] overflow-hidden text-left p-0 cursor-pointer transition-colors"
                    >
                      <div className="aspect-video bg-gray-100 overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={imgUrl}
                          className="w-full h-full object-cover group-hover:scale-103 transition-transform"
                        />
                      </div>
                      <div className="px-2.5 py-2 text-[11px] text-gray-700 truncate border-t border-gray-100">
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

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-gray-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-xl">
            <div>
              <h2 className="text-base font-semibold text-gray-900 m-0">
                Réinitialiser le contenu du site ?
              </h2>
              <p className="text-xs text-gray-600 mt-1.5 leading-relaxed m-0">
                Tous les textes et images personnalisés seront remplacés par les valeurs par
                défaut d&apos;origine. Cette action est irréversible.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="h-9 px-4 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold border-0 cursor-pointer"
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