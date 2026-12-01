import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import type { ContactInfoItem } from '@/app/types/hotelData';
import { inputClass, labelClass } from './utils';
import { Plus, Trash2, MapPin, PhoneCall, FileText } from 'lucide-react';

interface ContactEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
}

const CONTACT_TYPE_LABELS: Record<ContactInfoItem['type'], string> = {
  phone: 'Téléphone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  location: 'Adresse',
  hours: 'Horaires',
};

export default function ContactEditor({ content, updateContent }: ContactEditorProps) {
  const contactItems = content.contact.contactItems || [];
  const hasMapUrl = Boolean(content.contact.mapSrc?.trim());

  const handleAddContactItem = () => {
    const newItem: ContactInfoItem = {
      type: 'phone',
      title: 'Téléphone',
      value: '+221 ',
      icon: 'fa fa-phone',
    };
    updateContent('contact', {
      ...content.contact,
      contactItems: [...contactItems, newItem],
    });
  };

  return (
    <div className="space-y-8">
      {/* 1. Présentation de la page Contact */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
          <FileText className="w-4 h-4 text-[#9A6B1E]" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">
              Présentation de la section
            </h3>
            <p className="text-xs text-gray-500 m-0">
              Titres et texte d&apos;introduction affichés sur la page contact.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="contact-section-title" className={labelClass}>
              Titre de section
            </label>
            <input
              id="contact-section-title"
              type="text"
              value={content.contact.sectionTitle}
              onChange={(e) =>
                updateContent('contact', { ...content.contact, sectionTitle: e.target.value })
              }
              placeholder="Ex. Contactez-nous"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="contact-section-subtitle" className={labelClass}>
              Sous-titre
            </label>
            <input
              id="contact-section-subtitle"
              type="text"
              value={content.contact.sectionSubtitle}
              onChange={(e) =>
                updateContent('contact', {
                  ...content.contact,
                  sectionSubtitle: e.target.value,
                })
              }
              placeholder="Ex. À votre écoute à Sendou"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="contact-description" className={labelClass}>
            Description
          </label>
          <textarea
            id="contact-description"
            rows={3}
            value={content.contact.description}
            onChange={(e) =>
              updateContent('contact', { ...content.contact, description: e.target.value })
            }
            placeholder="Message d'accueil ou indications pour joindre l'établissement..."
            className={inputClass}
          />
        </div>
      </section>

      {/* 2. Carte & localisation */}
      <section className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#9A6B1E]" />
            <div>
              <h3 className="text-sm font-semibold text-gray-900 m-0">
                Carte interactive (Google Maps)
              </h3>
              <p className="text-xs text-gray-500 m-0">
                Collez uniquement l&apos;URL <code className="text-gray-700">src</code> issue du
                code d&apos;intégration (iframe) Google Maps.
              </p>
            </div>
          </div>

          {hasMapUrl && (
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              URL configurée
            </span>
          )}
        </div>

        <div className="bg-gray-50/70 border border-gray-200 rounded-xl p-4">
          <label htmlFor="contact-map-src" className={labelClass}>
            URL Google Maps (attribut src)
          </label>
          <input
            id="contact-map-src"
            type="url"
            value={content.contact.mapSrc}
            onChange={(e) =>
              updateContent('contact', { ...content.contact, mapSrc: e.target.value })
            }
            placeholder="https://www.google.com/maps/embed?pb=..."
            className={`${inputClass} bg-white font-mono text-xs`}
          />
        </div>
      </section>

      {/* 3. Coordonnées affichées */}
      <section className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-[#9A6B1E]" />
            <div>
              <h3 className="text-sm font-semibold text-gray-900 m-0">
                Coordonnées affichées ({contactItems.length})
              </h3>
              <p className="text-xs text-gray-500 m-0">
                Blocs d&apos;informations visibles par les visiteurs (téléphone, e-mail, adresse,
                horaires).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAddContactItem}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#9A6B1E]" />
            <span>Ajouter une coordonnée</span>
          </button>
        </div>

        {contactItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/50 py-8 text-center text-xs text-gray-500">
            Aucune coordonnée configurée. Cliquez sur « Ajouter une coordonnée » pour en créer une.
          </div>
        ) : (
          <div className="space-y-3">
            {contactItems.map((item: ContactInfoItem, idx: number) => (
              <div
                key={idx}
                className="rounded-xl bg-gray-50/70 border border-gray-200 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-700">
                    Coordonnée #{idx + 1} · {CONTACT_TYPE_LABELS[item.type] || item.type}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateContent('contact', {
                        ...content.contact,
                        contactItems: contactItems.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label={`Supprimer la coordonnée ${idx + 1}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-red-600 bg-transparent border-0 cursor-pointer p-0 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-medium text-gray-500 mb-1">
                      Type
                    </label>
                    <select
                      value={item.type}
                      onChange={(e) => {
                        const items = [...contactItems];
                        items[idx] = {
                          ...item,
                          type: e.target.value as ContactInfoItem['type'],
                        };
                        updateContent('contact', { ...content.contact, contactItems: items });
                      }}
                      className={`${inputClass} bg-white`}
                    >
                      <option value="phone">Téléphone</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">E-mail</option>
                      <option value="location">Adresse</option>
                      <option value="hours">Horaires</option>
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-medium text-gray-500 mb-1">
                      Libellé
                    </label>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const items = [...contactItems];
                        items[idx] = { ...item, title: e.target.value };
                        updateContent('contact', { ...content.contact, contactItems: items });
                      }}
                      placeholder="Ex. Réception"
                      className={`${inputClass} bg-white`}
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-medium text-gray-500 mb-1">
                      Valeur affichée
                    </label>
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) => {
                        const items = [...contactItems];
                        items[idx] = { ...item, value: e.target.value };
                        updateContent('contact', { ...content.contact, contactItems: items });
                      }}
                      placeholder="Ex. +221 77 698 63 82"
                      className={`${inputClass} bg-white`}
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-[11px] font-medium text-gray-500 mb-1">
                      Lien (optionnel)
                    </label>
                    <input
                      type="text"
                      value={item.link || ''}
                      onChange={(e) => {
                        const items = [...contactItems];
                        items[idx] = { ...item, link: e.target.value };
                        updateContent('contact', { ...content.contact, contactItems: items });
                      }}
                      placeholder="tel:+221... ou mailto:..."
                      className={`${inputClass} bg-white`}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}