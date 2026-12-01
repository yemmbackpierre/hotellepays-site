import React, { useState } from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import {
  inputClass,
  labelClass,
  ImageField,
  moveArrayItem,
  createEmptyExploreItem,
} from './utils';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Utensils,
  Compass,
  Image as ImageIcon,
} from 'lucide-react';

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
  const list = content[sectionKey] || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const isFoods = sectionKey === 'foods';
  const SectionIcon = isFoods ? Utensils : Compass;

  const handleAddItem = () => {
    const nextList = [...list, createEmptyExploreItem(defaultType, list.length)];
    updateContent(sectionKey, nextList);
    setExpandedIndex(nextList.length - 1);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    updateContent(sectionKey, moveArrayItem(list, idx, delta));
    setExpandedIndex(targetIdx);
  };

  const handleRemove = (idx: number) => {
    const nextList = list.filter((_, i) => i !== idx);
    updateContent(sectionKey, nextList);
    if (expandedIndex === idx) {
      setExpandedIndex(nextList.length > 0 ? Math.max(0, idx - 1) : null);
    } else if (expandedIndex !== null && expandedIndex > idx) {
      setExpandedIndex(expandedIndex - 1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barre supérieure de la section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#9A6B1E]/10 text-[#9A6B1E] flex items-center justify-center shrink-0">
            <SectionIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">{heading}</h3>
            <p className="text-xs text-gray-500 m-0">
              {list.length} {list.length > 1 ? 'éléments configurés' : 'élément configuré'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddItem}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un élément</span>
        </button>
      </div>

      {/* État vide */}
      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucun élément dans cette catégorie pour le moment.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Ajouter un élément » pour créer une nouvelle fiche.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((item, idx) => {
            const isExpanded = expandedIndex === idx;
            const displayLabel = item.name?.trim() || item.title?.trim() || 'Sans titre';

            return (
              <div
                key={`${item.slug}-${idx}`}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de carte */}
                <div className="px-4 py-3 bg-white border-b border-gray-200/80 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer"
                  >
                    <ChevronRight
                      className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                        isExpanded ? 'rotate-90 text-[#9A6B1E]' : ''
                      }`}
                    />
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-semibold shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-gray-900 truncate">
                      {displayLabel}
                    </span>
                    {item.tag && (
                      <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#9A6B1E]/10 text-[#9A6B1E] text-[11px] font-medium shrink-0">
                        {item.tag}
                      </span>
                    )}
                    {item.price && (
                      <span className="hidden md:inline-block text-xs font-medium text-gray-500 truncate">
                        · {item.price}
                      </span>
                    )}
                  </button>

                  {/* Actions d'ordre et suppression */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Monter l'élément"
                      title="Monter"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === list.length - 1}
                      aria-label="Descendre l'élément"
                      title="Descendre"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label="Supprimer l'élément"
                      title="Supprimer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Corps de la fiche */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5 bg-gray-50/50">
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
                          placeholder={isFoods ? 'Ex. Thiéboudienne royal' : 'Ex. Lac Rose'}
                          className={`${inputClass} bg-white`}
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
                          placeholder="Titre affiché sur la fiche"
                          className={`${inputClass} bg-white`}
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
                          placeholder="Courte accroche descriptive"
                          className={`${inputClass} bg-white`}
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
                          placeholder={isFoods ? 'Ex. Spécialité maison' : 'Ex. Demi-journée'}
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>
                          {isFoods ? 'Origine / Provenance' : 'Localisation'}
                        </label>
                        <input
                          type="text"
                          value={item.location}
                          onChange={(e) => {
                            const next = [...list];
                            next[idx] = { ...item, location: e.target.value };
                            updateContent(sectionKey, next);
                          }}
                          placeholder={isFoods ? 'Ex. Cuisine locale' : 'Ex. À 35 min de Sendou'}
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            placeholder="Ex. 8 500 FCFA"
                            className={`${inputClass} bg-white`}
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
                            placeholder="/contact ou URL"
                            className={`${inputClass} bg-white`}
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
                        placeholder="Décrivez l'expérience, les ingrédients ou les points forts..."
                        className={`${inputClass} bg-white`}
                      />
                    </div>

                    <div className="pt-4 border-t border-gray-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                        <ImageIcon className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Visuel</span>
                      </div>
                      <ImageField
                        label="Image principale"
                        value={item.image}
                        onChange={(url) => {
                          const next = [...list];
                          next[idx] = {
                            ...item,
                            image: url,
                            images: item.images?.length ? item.images : [url],
                          };
                          updateContent(sectionKey, next);
                        }}
                        onOpenPicker={openMediaPicker}
                        onNotify={notify}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}