import React from 'react';
import type { SiteContent, Pricing } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface PricingsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
}

export default function PricingsEditor({ content, updateContent }: PricingsEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Grille Tarifaire</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('pricings', [
              ...content.pricings,
              {
                title: 'Nouvelle formule',
                name: 'Nouvelle formule',
                price: 35000,
                currency: 'FCFA',
                per: '/ Nuit',
                features: ['Petit-déjeuner inclus', 'Wi-Fi haut débit'],
                link: '/booking',
              },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un tarif</span>
        </button>
      </div>
      {content.pricings.map((p: Pricing, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">{p.title}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'pricings',
                  content.pricings.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className={labelClass}>Titre</label>
              <input
                type="text"
                value={p.title}
                onChange={(e) => {
                  const next = [...content.pricings];
                  next[idx] = { ...p, title: e.target.value, name: e.target.value };
                  updateContent('pricings', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Prix</label>
              <input
                type="number"
                value={p.price}
                onChange={(e) => {
                  const next = [...content.pricings];
                  next[idx] = { ...p, price: Number(e.target.value) || 0 };
                  updateContent('pricings', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Devise</label>
              <input
                type="text"
                value={p.currency || ''}
                onChange={(e) => {
                  const next = [...content.pricings];
                  next[idx] = { ...p, currency: e.target.value };
                  updateContent('pricings', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Unité (ex: / Nuit)</label>
              <input
                type="text"
                value={p.per || ''}
                onChange={(e) => {
                  const next = [...content.pricings];
                  next[idx] = { ...p, per: e.target.value };
                  updateContent('pricings', next);
                }}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-3">
              <label className={labelClass}>Lien de réservation</label>
              <input
                type="text"
                value={p.link}
                onChange={(e) => {
                  const next = [...content.pricings];
                  next[idx] = { ...p, link: e.target.value };
                  updateContent('pricings', next);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Avantages inclus (un par ligne)</label>
            <textarea
              rows={4}
              value={p.features.join('\n')}
              onChange={(e) => {
                const next = [...content.pricings];
                next[idx] = {
                  ...p,
                  features: e.target.value.split('\n').filter((line) => line.trim() !== ''),
                };
                updateContent('pricings', next);
              }}
              className={inputClass}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
