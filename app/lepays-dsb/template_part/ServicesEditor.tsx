import React from 'react';
import type { SiteContent, Service } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface ServicesEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function ServicesEditor({ content, updateContent, openMediaPicker, notify }: ServicesEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Services de l&apos;Hôtel</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('services', [
              ...content.services,
              {
                title: 'Nouveau service',
                description: 'Description du service.',
                iconClass: 'flaticon-hotel',
                image: '/assets/images/resource/service-island1-1.jpg',
                link: '/services',
              },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>
      {content.services.map((srv: Service, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">{srv.title}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'services',
                  content.services.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Titre</label>
              <input
                type="text"
                value={srv.title}
                onChange={(e) => {
                  const next = [...content.services];
                  next[idx] = { ...srv, title: e.target.value };
                  updateContent('services', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Classe icône</label>
              <input
                type="text"
                value={srv.iconClass || ''}
                onChange={(e) => {
                  const next = [...content.services];
                  next[idx] = { ...srv, iconClass: e.target.value };
                  updateContent('services', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Lien</label>
              <input
                type="text"
                value={srv.link || ''}
                onChange={(e) => {
                  const next = [...content.services];
                  next[idx] = { ...srv, link: e.target.value };
                  updateContent('services', next);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Description</label>
            <textarea
              rows={2}
              value={srv.description || ''}
              onChange={(e) => {
                const next = [...content.services];
                next[idx] = { ...srv, description: e.target.value };
                updateContent('services', next);
              }}
              className={inputClass}
            />
          </div>
          <ImageField
            label="Image de fond"
            value={srv.image || ''}
            onChange={(url) => {
              const next = [...content.services];
              next[idx] = { ...srv, image: url };
              updateContent('services', next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>
      ))}
    </div>
  );
}
