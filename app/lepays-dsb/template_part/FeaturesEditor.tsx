import React from 'react';
import type { SiteContent, Feature } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface FeaturesEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function FeaturesEditor({ content, updateContent, openMediaPicker, notify }: FeaturesEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Équipements & Atouts</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('features', [
              ...content.features,
              {
                title: 'Nouvel équipement',
                description: 'Description courte.',
                image: '/assets/images/feature/feature-thumb1.jpg',
                img_bg: '/assets/images/feature/feature-thumb1.jpg',
              },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>
      {content.features.map((feat: Feature, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">{feat.title}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'features',
                  content.features.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div>
            <label className={labelClass}>Titre</label>
            <input
              type="text"
              value={feat.title}
              onChange={(e) => {
                const next = [...content.features];
                next[idx] = { ...feat, title: e.target.value };
                updateContent('features', next);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Description</label>
            <textarea
              rows={2}
              value={feat.description}
              onChange={(e) => {
                const next = [...content.features];
                next[idx] = { ...feat, description: e.target.value };
                updateContent('features', next);
              }}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ImageField
              label="Image carte"
              value={feat.image}
              onChange={(url) => {
                const next = [...content.features];
                next[idx] = { ...feat, image: url };
                updateContent('features', next);
              }}
              onOpenPicker={openMediaPicker}
              onNotify={notify}
            />
            <ImageField
              label="Image page Services"
              value={feat.img_bg}
              onChange={(url) => {
                const next = [...content.features];
                next[idx] = { ...feat, img_bg: url };
                updateContent('features', next);
              }}
              onOpenPicker={openMediaPicker}
              onNotify={notify}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
