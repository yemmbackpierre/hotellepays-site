import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField, moveArrayItem, createEmptyExploreItem } from './utils';
import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';

interface ExploreEditorProps {
  sectionKey: 'foods' | 'destinations';
  heading: string;
  defaultType: string;
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function ExploreEditor({
  sectionKey,
  heading,
  defaultType,
  content,
  updateContent,
  openMediaPicker,
  notify,
}: ExploreEditorProps) {
  const list = content[sectionKey];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1F1A17] m-0">{heading}</h2>
          <p className="text-xs text-[#6B6056] m-0">{list.length} éléments configurés.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            updateContent(sectionKey, [...list, createEmptyExploreItem(defaultType, list.length)])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>

      {list.map((item, idx) => (
        <div key={`${item.slug}-${idx}`} className={cardClass}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">
              #{idx + 1} — {item.name || item.title}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateContent(sectionKey, moveArrayItem(list, idx, -1))}
                disabled={idx === 0}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => updateContent(sectionKey, moveArrayItem(list, idx, 1))}
                disabled={idx === list.length - 1}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateContent(
                    sectionKey,
                    list.filter((_, i) => i !== idx)
                  )
                }
                className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Nom</label>
              <input
                type="text"
                value={item.name}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, name: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Titre</label>
              <input
                type="text"
                value={item.title}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, title: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Sous-titre</label>
              <input
                type="text"
                value={item.subtitle}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, subtitle: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Badge / Tag</label>
              <input
                type="text"
                value={item.tag || ''}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, tag: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Localisation / Origine</label>
              <input
                type="text"
                value={item.location}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...item, location: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={labelClass}>Prix</label>
                <input
                  type="text"
                  value={item.price}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = { ...item, price: e.target.value };
                    updateContent(sectionKey, next);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Lien</label>
                <input
                  type="text"
                  value={item.link}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = { ...item, link: e.target.value };
                    updateContent(sectionKey, next);
                  }}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass}>Description</label>
            <textarea
              rows={3}
              value={item.description}
              onChange={(e) => {
                const next = [...list];
                next[idx] = { ...item, description: e.target.value };
                updateContent(sectionKey, next);
              }}
              className={inputClass}
            />
          </div>

          <ImageField
            label="Image principale"
            value={item.image}
            onChange={(url) => {
              const next = [...list];
              next[idx] = { ...item, image: url, images: item.images?.length ? item.images : [url] };
              updateContent(sectionKey, next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>
      ))}
    </div>
  );
}
