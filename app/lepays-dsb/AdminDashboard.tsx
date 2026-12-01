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

interface NavGroup {
  label: string;
  items: { key: SectionKey; title: string; icon: React.ReactNode }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Réservations & Clients',
    items: [
      { key: 'reservations', title: 'Gestion des réservations', icon: <CalendarCheck className="w-4 h-4" /> },
      { key: 'emailTemplates', title: "Modèles d'e-mails", icon: <Mail className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Identité & Accueil',
    items: [
      { key: 'header', title: 'En-tête & Logos', icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'slider', title: 'Bannière Slider', icon: <ImageIcon className="w-4 h-4" /> },
      { key: 'about', title: 'À propos', icon: <FileText className="w-4 h-4" /> },
      { key: 'features', title: 'Équipements', icon: <Sparkles className="w-4 h-4" /> },
      { key: 'services', title: 'Services', icon: <Sparkles className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Hébergement',
    items: [
      { key: 'rooms', title: 'Chambres', icon: <BedDouble className="w-4 h-4" /> },
      { key: 'suites', title: 'Suites', icon: <BedDouble className="w-4 h-4" /> },
      { key: 'presentationRooms', title: 'Chambres Confort', icon: <BedDouble className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Médias & Découverte',
    items: [
      { key: 'gallery', title: 'Galerie Photos', icon: <Camera className="w-4 h-4" /> },
      { key: 'instagram', title: 'Feed Instagram', icon: <Camera className="w-4 h-4" /> },
      { key: 'foods', title: 'Plats Traditionnels', icon: <Utensils className="w-4 h-4" /> },
      { key: 'destinations', title: 'Destinations', icon: <Compass className="w-4 h-4" /> },
    ],
  },
  {
    label: 'Contenu & Infos',
    items: [
      { key: 'testimonials', title: 'Témoignages', icon: <MessageSquareQuote className="w-4 h-4" /> },
      { key: 'posts', title: 'Articles Blog', icon: <Newspaper className="w-4 h-4" /> },
      { key: 'pricings', title: 'Grille Tarifaire', icon: <Tag className="w-4 h-4" /> },
      { key: 'faqs', title: 'Foire aux questions', icon: <HelpCircle className="w-4 h-4" /> },
      { key: 'contact', title: 'Page Contact', icon: <Phone className="w-4 h-4" /> },
      { key: 'footer', title: 'Pied de page', icon: <PanelBottom className="w-4 h-4" /> },
    ],
  },
];

export default function AdminDashboard({ initialContent, admin }: AdminDashboardProps) {
  const router = useRouter();
  const [content, setContent] = useState<SiteContent>(initialContent);
  const [activeSection, setActiveSection] = useState<SectionKey>('slider');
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
      window.location.assign('/lepays-dsb/login/');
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

  return (
    <div
      className="min-h-screen bg-[#FAF7F2] text-[#1F1A17] flex flex-col"
      style={{ fontFamily: 'var(--font-login-sans), system-ui, -apple-system, sans-serif' }}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-35 bg-white/95 backdrop-blur-md border-b border-[#E7E0D5] px-6 py-3.5 flex items-center justify-between gap-4 shadow-[0_4px_20px_-10px_rgba(42,33,24,0.05)]">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl bg-[#F2EFE9] text-[#3A332C] border-0 cursor-pointer"
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <div className="text-sm font-semibold text-[#1F1A17] tracking-tight">
              Hôtel Le Pays <span className="text-[#A67628] font-medium">/ Espace Direction</span>
            </div>
            <div className="text-xs text-[#7D7368]">
              Connecté : <span className="font-medium text-[#3A332C]">{admin.name}</span> ({admin.email})
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {dirty && (
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[#A67628]/10 text-[#A67628] text-xs font-semibold">
              Modifications non enregistrées
            </span>
          )}
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3.5 py-2 text-xs font-medium no-underline transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Voir le site</span>
          </Link>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3.5 py-2 text-xs font-medium border-0 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Réinitialiser</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#A67628] hover:bg-[#8E631E] disabled:opacity-60 text-white font-semibold px-4 py-2 text-xs border-0 cursor-pointer transition-all shadow-sm"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 px-3.5 py-2 text-xs font-medium border border-red-200 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm shadow-xl border ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Main layout */}
      <div className="flex-1 flex relative">
        {/* Sidebar */}
        <aside
          className={`${
            mobileMenuOpen ? 'block fixed inset-y-0 left-0 z-40 pt-16' : 'hidden'
          } lg:block w-64 shrink-0 bg-white border-r border-[#E7E0D5] overflow-y-auto p-5 space-y-6 shadow-[4px_0_24px_rgba(42,33,24,0.03)]`}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9A8F82] px-3 mb-1">
                {group.label}
              </div>
              <div className="space-y-1">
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
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-left border-0 cursor-pointer transition-all ${
                        active
                          ? 'bg-[#A67628]/12 text-[#9A6B1E] font-semibold shadow-xs'
                          : 'bg-transparent text-[#5C534A] hover:bg-[#FAF7F2] hover:text-[#1F1A17]'
                      }`}
                    >
                      <span className={active ? 'text-[#9A6B1E]' : 'text-[#877B6F]'}>{item.icon}</span>
                      <span>{item.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Content Editor */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto">
          {renderActiveSection()}
        </main>
      </div>

      {/* Media Library Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] bg-white border border-[#E7E0D5] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#E7E0D5] flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[#1F1A17] m-0">Médiathèque du site</h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-xl bg-[#F2EFE9] text-[#3A332C] hover:bg-[#E7E0D5] border-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-[#E7E0D5]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#877B6F] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Rechercher une image par nom ou dossier..."
                  className={`${inputClass} pl-10`}
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-[#FAF7F2]">
              {pickerLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-[#7D7368] text-sm">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Chargement des images...</span>
                </div>
              ) : filteredImages.length === 0 ? (
                <div className="py-12 text-center text-[#7D7368] text-sm">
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
                      className="group rounded-xl bg-white border border-[#DDD5C9] hover:border-[#A67628] overflow-hidden text-left p-0 cursor-pointer transition-colors shadow-xs"
                    >
                      <div className="aspect-video bg-[#FAF7F2] overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={imgUrl}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <div className="p-2 text-[11px] text-[#3A332C] truncate">{imgUrl}</div>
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
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E7E0D5] rounded-2xl p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-[#1F1A17] m-0">
              Réinitialiser le contenu du site ?
            </h3>
            <p className="text-sm text-[#6B6056] m-0">
              Cette action restaurera tous les textes et images d&apos;origine par défaut. Vos
              modifications personnalisées seront remplacées.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-4 py-2 text-xs font-medium border-0 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold border-0 cursor-pointer"
              >
                {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer la réinitialisation</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
