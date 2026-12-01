import React, { useState } from 'react';
import type { SiteContent, Pricing } from '@/app/lib/siteContent';
import { inputClass, labelClass, moveArrayItem } from './utils';
import {
  Plus,
  Trash2,
  Tag,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Check,
} from 'lucide-react';

interface PricingsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
}

export default function PricingsEditor({ content, updateContent }: PricingsEditorProps) {
  const pricings = content.pricings || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const handleAddPricing = () => {
    const nextList: Pricing[] = [
      ...pricings,
      {
        title: 'Nouvelle formule',
        name: 'Nouvelle formule',
        price: 35000,
        currency: 'FCFA',
        per: '/ Nuit',
        features: ['Petit-déjeuner inclus', 'Wi-Fi haut débit'],
        link: '/booking',
      },
    ];
    updateContent('pricings', nextList);
    setExpandedIndex(nextList.length - 1);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= pricings.length) return;
    updateContent('pricings', moveArrayItem(pricings, idx, delta));
    setExpandedIndex(targetIdx);
  };

  const handleRemove = (idx: number) => {
    const nextList = pricings.filter((_, i) => i !== idx);
    updateContent('pricings', nextList);
    if (expandedIndex === idx) {
      setExpandedIndex(nextList.length > 0 ? Math.max(0, idx - 1) : null);
    } else if (expandedIndex !== null && expandedIndex > idx) {
      setExpandedIndex(expandedIndex - 1);
    }
  };

  const formatPricePreview = (p: Pricing) => {
    const amount = Number.isFinite(p.price) ? p.price.toLocaleString('fr-FR') : '0';
    return [amount, p.currency, p.per].filter(Boolean).join(' ');
  };

  return (
    <div className="space-y-6">
      {/* Barre supérieure de la section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#9A6B1E]/10 text-[#9A6B1E] flex items-center justify-center shrink-0">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">Formules & Tarifs</h3>
            <p className="text-xs text-gray-500 m-0">
              {pricings.length}{' '}
              {pricings.length > 1 ? 'formules tarifaires configurées' : 'formule tarifaire configurée'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddPricing}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un tarif</span>
        </button>
      </div>

      {/* État vide */}
      {pricings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucune formule tarifaire enregistrée.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Ajouter un tarif » pour créer votre première offre.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {pricings.map((p: Pricing, idx: number) => {
            const isExpanded = expandedIndex === idx;
            const features = p.features || [];

            return (
              <div
                key={idx}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de la formule */}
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
                      {p.title?.trim() || 'Formule sans titre'}
                    </span>
                    <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#9A6B1E]/10 text-[#9A6B1E] text-xs font-semibold shrink-0">
                      {formatPricePreview(p)}
                    </span>
                    <span className="hidden md:inline-block text-xs text-gray-500 truncate">
                      · {features.length} {features.length > 1 ? 'avantages' : 'avantage'}
                    </span>
                  </button>

                  {/* Actions d'ordre et suppression */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Monter la formule"
                      title="Monter"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === pricings.length - 1}
                      aria-label="Descendre la formule"
                      title="Descendre"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label="Supprimer la formule"
                      title="Supprimer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Corps de la formule */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5 bg-gray-50/50">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-5">
                        <label className={labelClass}>Titre de la formule</label>
                        <input
                          type="text"
                          value={p.title}
                          onChange={(e) => {
                            const next = [...pricings];
                            next[idx] = { ...p, title: e.target.value, name: e.target.value };
                            updateContent('pricings', next);
                          }}
                          placeholder="Ex. Chambre Standard"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="lg:col-span-3">
                        <label className={labelClass}>Montant</label>
                        <input
                          type="number"
                          min={0}
                          value={p.price}
                          onChange={(e) => {
                            const next = [...pricings];
                            next[idx] = { ...p, price: Number(e.target.value) || 0 };
                            updateContent('pricings', next);
                          }}
                          placeholder="35000"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className={labelClass}>Devise</label>
                        <input
                          type="text"
                          value={p.currency || ''}
                          onChange={(e) => {
                            const next = [...pricings];
                            next[idx] = { ...p, currency: e.target.value };
                            updateContent('pricings', next);
                          }}
                          placeholder="FCFA"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className={labelClass}>Période</label>
                        <input
                          type="text"
                          value={p.per || ''}
                          onChange={(e) => {
                            const next = [...pricings];
                            next[idx] = { ...p, per: e.target.value };
                            updateContent('pricings', next);
                          }}
                          placeholder="/ Nuit"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="sm:col-span-2 lg:col-span-12">
                        <label className={labelClass}>Lien du bouton de réservation</label>
                        <input
                          type="text"
                          value={p.link}
                          onChange={(e) => {
                            const next = [...pricings];
                            next[idx] = { ...p, link: e.target.value };
                            updateContent('pricings', next);
                          }}
                          placeholder="/booking"
                          className={`${inputClass} bg-white`}
                        />
                      </div>
                    </div>

                    {/* Liste dynamique des avantages */}
                    <div className="pt-4 border-t border-gray-200/80 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-xs font-semibold text-gray-800">
                            Avantages inclus ({features.length})
                          </span>
                          <span className="block text-[11px] text-gray-500">
                            Services et prestations compris dans cette offre.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...pricings];
                            next[idx] = {
                              ...p,
                              features: [...features, ''],
                            };
                            updateContent('pricings', next);
                          }}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#9A6B1E]" />
                          <span>Ajouter un avantage</span>
                        </button>
                      </div>

                      {features.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
                          Aucun avantage listé pour cette formule.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {features.map((feat, featIdx) => (
                            <div key={featIdx} className="flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 shrink-0">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                              <input
                                type="text"
                                value={feat}
                                placeholder="Ex. Petit-déjeuner continental inclus"
                                onChange={(e) => {
                                  const nextFeatures = [...features];
                                  nextFeatures[featIdx] = e.target.value;
                                  const next = [...pricings];
                                  next[idx] = { ...p, features: nextFeatures };
                                  updateContent('pricings', next);
                                }}
                                className={`${inputClass} bg-white`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const nextFeatures = features.filter((_, i) => i !== featIdx);
                                  const next = [...pricings];
                                  next[idx] = { ...p, features: nextFeatures };
                                  updateContent('pricings', next);
                                }}
                                aria-label={`Supprimer l'avantage ${featIdx + 1}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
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