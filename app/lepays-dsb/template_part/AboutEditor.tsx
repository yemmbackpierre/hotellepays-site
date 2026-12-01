import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface AboutEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function AboutEditor({ content, updateContent, openMediaPicker, notify }: AboutEditorProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Section À propos</h2>
      <div className={cardClass}>
        <div>
          <label className={labelClass}>Titre principal</label>
          <input
            type="text"
            value={content.about.title || ''}
            onChange={(e) => updateContent('about', { ...content.about, title: e.target.value })}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Description courte (Accueil)</label>
          <textarea
            rows={4}
            value={content.about.description || ''}
            onChange={(e) =>
              updateContent('about', { ...content.about, description: e.target.value })
            }
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Contenu détaillé HTML (Page À propos)</label>
          <textarea
            rows={7}
            value={content.about.html_description || ''}
            onChange={(e) =>
              updateContent('about', { ...content.about, html_description: e.target.value })
            }
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Texte du bouton</label>
            <input
              type="text"
              value={content.about.buttonText || ''}
              onChange={(e) =>
                updateContent('about', { ...content.about, buttonText: e.target.value })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Lien du bouton</label>
            <input
              type="text"
              value={content.about.buttonLink || ''}
              onChange={(e) =>
                updateContent('about', { ...content.about, buttonLink: e.target.value })
              }
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E7E0D5]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4A4037]">Points forts (liste à puces)</span>
            <button
              type="button"
              onClick={() =>
                updateContent('about', {
                  ...content.about,
                  features: [...(content.about.features || []), 'Nouvel atout'],
                })
              }
              className="inline-flex items-center gap-1 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3 py-1.5 text-xs font-medium border-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>
          {(content.about.features || []).map((feat, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                type="text"
                value={feat}
                onChange={(e) => {
                  const feats = [...(content.about.features || [])];
                  feats[idx] = e.target.value;
                  updateContent('about', { ...content.about, features: feats });
                }}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() =>
                  updateContent('about', {
                    ...content.about,
                    features: (content.about.features || []).filter((_, i) => i !== idx),
                  })
                }
                className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-3 pt-4 border-t border-[#E7E0D5]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4A4037]">Images À propos (3 emplacements)</span>
            <button
              type="button"
              onClick={() =>
                updateContent('about', {
                  ...content.about,
                  images: [
                    ...(content.about.images || []),
                    '/assets/images/about/about-hotel.jpg',
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3 py-1.5 text-xs font-medium border-0 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>
          {(content.about.images || []).map((imgUrl, idx) => (
            <div key={idx} className="rounded-xl bg-[#FAF7F2] border border-[#DDD5C9] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B6056]">Image #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateContent('about', {
                      ...content.about,
                      images: (content.about.images || []).filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs font-medium text-red-600 hover:text-red-700 bg-transparent border-0 cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
              <ImageField
                label={`Photo #${idx + 1}`}
                value={imgUrl}
                onChange={(url) => {
                  const imgs = [...(content.about.images || [])];
                  imgs[idx] = url;
                  updateContent('about', { ...content.about, images: imgs });
                }}
                onOpenPicker={openMediaPicker}
                onNotify={notify}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
