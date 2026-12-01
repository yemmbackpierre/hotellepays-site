import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface HeaderEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function HeaderEditor({ content, updateContent, openMediaPicker, notify }: HeaderEditorProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-[#1F1A17] m-0">En-tête, Logos & Navigation</h2>
      <div className={cardClass}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ImageField
            label="Logo principal"
            value={content.header.logo}
            onChange={(url) => updateContent('header', { ...content.header, logo: url })}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
          <ImageField
            label="Logo sticky (défilement)"
            value={content.header.logoSticky}
            onChange={(url) => updateContent('header', { ...content.header, logoSticky: url })}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
          <ImageField
            label="Logo mobile"
            value={content.header.logoMobile}
            onChange={(url) => updateContent('header', { ...content.header, logoMobile: url })}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#E7E0D5]">
          <div>
            <label className={labelClass}>Texte du bouton CTA</label>
            <input
              type="text"
              value={content.header.button.text}
              onChange={(e) =>
                updateContent('header', {
                  ...content.header,
                  button: { ...content.header.button, text: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Lien du bouton CTA</label>
            <input
              type="text"
              value={content.header.button.link}
              onChange={(e) =>
                updateContent('header', {
                  ...content.header,
                  button: { ...content.header.button, link: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>

      <div className={cardClass}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1F1A17] m-0">Liens du menu principal</h3>
          <button
            type="button"
            onClick={() =>
              updateContent('header', {
                ...content.header,
                menu: [...content.header.menu, { title: 'Nouveau lien', link: '/' }],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3 py-1.5 text-xs border-0 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>
        <div className="space-y-3">
          {content.header.menu.map((item, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => {
                    const menu = [...content.header.menu];
                    menu[idx] = { ...item, title: e.target.value };
                    updateContent('header', { ...content.header, menu });
                  }}
                  placeholder="Libellé"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={item.link}
                  onChange={(e) => {
                    const menu = [...content.header.menu];
                    menu[idx] = { ...item, link: e.target.value };
                    updateContent('header', { ...content.header, menu });
                  }}
                  placeholder="/lien"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateContent('header', {
                      ...content.header,
                      menu: content.header.menu.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
                  aria-label="Supprimer"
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
