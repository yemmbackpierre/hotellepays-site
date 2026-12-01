import React from 'react';
import type { SiteContent, Testimonial } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface TestimonialsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function TestimonialsEditor({ content, updateContent, openMediaPicker, notify }: TestimonialsEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Avis & Témoignages Clients</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('testimonials', [
              ...content.testimonials,
              {
                name: 'Nouveau client',
                role: 'Voyageur',
                image: '/assets/images/testimonial/testi1.jpg',
                thumb: '/assets/images/testimonial/testi1.jpg',
                text: 'Séjour inoubliable à Sendou.',
                rating: 5,
              },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>
      {content.testimonials.map((t: Testimonial, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">{t.name}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'testimonials',
                  content.testimonials.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Nom</label>
              <input
                type="text"
                value={t.name}
                onChange={(e) => {
                  const next = [...content.testimonials];
                  next[idx] = { ...t, name: e.target.value };
                  updateContent('testimonials', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Rôle / Ville</label>
              <input
                type="text"
                value={t.role}
                onChange={(e) => {
                  const next = [...content.testimonials];
                  next[idx] = { ...t, role: e.target.value };
                  updateContent('testimonials', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Note (1-5)</label>
              <input
                type="number"
                min={1}
                max={5}
                value={t.rating}
                onChange={(e) => {
                  const next = [...content.testimonials];
                  next[idx] = { ...t, rating: Number(e.target.value) || 5 };
                  updateContent('testimonials', next);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Témoignage</label>
            <textarea
              rows={3}
              value={t.text}
              onChange={(e) => {
                const next = [...content.testimonials];
                next[idx] = { ...t, text: e.target.value };
                updateContent('testimonials', next);
              }}
              className={inputClass}
            />
          </div>
          <ImageField
            label="Photo du client"
            value={t.image || t.thumb}
            onChange={(url) => {
              const next = [...content.testimonials];
              next[idx] = { ...t, image: url, thumb: url };
              updateContent('testimonials', next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>
      ))}
    </div>
  );
}
