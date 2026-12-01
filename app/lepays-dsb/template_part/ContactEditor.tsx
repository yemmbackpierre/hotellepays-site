import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import type { ContactInfoItem } from '@/app/types/hotelData';
import { cardClass, inputClass, labelClass } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface ContactEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
}

export default function ContactEditor({ content, updateContent }: ContactEditorProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Informations de Contact</h2>
      <div className={cardClass}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Titre de section</label>
            <input
              type="text"
              value={content.contact.sectionTitle}
              onChange={(e) =>
                updateContent('contact', { ...content.contact, sectionTitle: e.target.value })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Sous-titre</label>
            <input
              type="text"
              value={content.contact.sectionSubtitle}
              onChange={(e) =>
                updateContent('contact', {
                  ...content.contact,
                  sectionSubtitle: e.target.value,
                })
              }
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            rows={3}
            value={content.contact.description}
            onChange={(e) =>
              updateContent('contact', { ...content.contact, description: e.target.value })
            }
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>URL Google Maps (iframe)</label>
          <input
            type="text"
            value={content.contact.mapSrc}
            onChange={(e) =>
              updateContent('contact', { ...content.contact, mapSrc: e.target.value })
            }
            className={inputClass}
          />
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E7E0D5]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4A4037]">Coordonnées affichées</span>
            <button
              type="button"
              onClick={() =>
                updateContent('contact', {
                  ...content.contact,
                  contactItems: [
                    ...content.contact.contactItems,
                    { type: 'phone', title: 'Téléphone', value: '+221 ', icon: 'fa fa-phone' },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3 py-1.5 text-xs font-medium border-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>
          {content.contact.contactItems.map((item: ContactInfoItem, idx: number) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-[#FAF7F2] p-3.5 rounded-xl border border-[#DDD5C9]"
            >
              <div className="md:col-span-2">
                <select
                  value={item.type}
                  onChange={(e) => {
                    const items = [...content.contact.contactItems];
                    items[idx] = {
                      ...item,
                      type: e.target.value as ContactInfoItem['type'],
                    };
                    updateContent('contact', { ...content.contact, contactItems: items });
                  }}
                  className={inputClass}
                >
                  <option value="phone">phone</option>
                  <option value="whatsapp">whatsapp</option>
                  <option value="email">email</option>
                  <option value="location">location</option>
                  <option value="hours">hours</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => {
                    const items = [...content.contact.contactItems];
                    items[idx] = { ...item, title: e.target.value };
                    updateContent('contact', { ...content.contact, contactItems: items });
                  }}
                  placeholder="Titre"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={item.value}
                  onChange={(e) => {
                    const items = [...content.contact.contactItems];
                    items[idx] = { ...item, value: e.target.value };
                    updateContent('contact', { ...content.contact, contactItems: items });
                  }}
                  placeholder="Valeur"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={item.link || ''}
                  onChange={(e) => {
                    const items = [...content.contact.contactItems];
                    items[idx] = { ...item, link: e.target.value };
                    updateContent('contact', { ...content.contact, contactItems: items });
                  }}
                  placeholder="Lien (optionnel)"
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateContent('contact', {
                      ...content.contact,
                      contactItems: content.contact.contactItems.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
