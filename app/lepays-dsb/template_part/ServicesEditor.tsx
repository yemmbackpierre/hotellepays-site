import React, { useState } from 'react';
import type { SiteContent, Service } from '@/app/lib/siteContent';
import { inputClass, labelClass, ImageField, moveArrayItem } from './utils';
import {
  Plus,
  Trash2,
  Sparkles,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Image as ImageIcon,
} from 'lucide-react';

interface ServicesEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function ServicesEditor({
  content,
  updateContent,
  openMediaPicker,
  notify,
}: ServicesEditorProps) {
  const services = content.services || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const handleAddService = () => {
    const nextList: Service[] = [
      ...services,
      {
        title: 'Nouveau service',
        description: 'Description du service.',
        iconClass: 'flaticon-hotel',
        image: '/assets/images/resource/service-island1-1.jpg',
        link: '/services',
      },
    ];
    updateContent('services', nextList);
    setExpandedIndex(nextList.length - 1);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= services.length) return;
    updateContent('services', moveArrayItem(services, idx, delta));
    setExpandedIndex(targetIdx);
  };

  const handleRemove = (idx: number) => {
    const nextList = services.filter((_, i) => i !== idx);
    updateContent('services', nextList);
    if (expandedIndex === idx) {
      setExpandedIndex(nextList.length > 0 ? Math.max(0, idx - 1) : null);
    } else if (expandedIndex !== null && expandedIndex > idx) {
      setExpandedIndex(expandedIndex - 1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barre supérieure */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#9A6B1E]/10 text-[#9A6B1E] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">Services de l&apos;Hôtel</h3>
            <p className="text-xs text-gray-500 m-0">
              {services.length} {services.length > 1 ? 'services configurés' : 'service configuré'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddService}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un service</span>
        </button>
      </div>

      {/* État vide */}
      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucun service enregistré pour l&apos;instant.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Ajouter un service » pour présenter vos prestations.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {services.map((srv: Service, idx: number) => {
            const isExpanded = expandedIndex === idx;

            return (
              <div
                key={idx}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de la carte */}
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
                      {srv.title?.trim() || 'Service sans titre'}
                    </span>
                    {srv.iconClass && (
                      <span className="hidden sm:inline-block text-[11px] font-mono text-gray-400 truncate">
                        {srv.iconClass}
                      </span>
                    )}
                    {srv.link && (
                      <span className="hidden md:inline-block text-xs text-gray-500 truncate">
                        · {srv.link}
                      </span>
                    )}
                  </button>

                  {/* Actions d'ordre et suppression */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Monter le service"
                      title="Monter"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === services.length - 1}
                      aria-label="Descendre le service"
                      title="Descendre"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label="Supprimer le service"
                      title="Supprimer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Corps de la carte */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5 bg-gray-50/50">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className={labelClass}>Titre du service</label>
                        <input
                          type="text"
                          value={srv.title}
                          onChange={(e) => {
                            const next = [...services];
                            next[idx] = { ...srv, title: e.target.value };
                            updateContent('services', next);
                          }}
                          placeholder="Ex. Navette aéroport"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Classe d&apos;icône</label>
                        <input
                          type="text"
                          value={srv.iconClass || ''}
                          onChange={(e) => {
                            const next = [...services];
                            next[idx] = { ...srv, iconClass: e.target.value };
                            updateContent('services', next);
                          }}
                          placeholder="Ex. flaticon-hotel"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Lien de destination</label>
                        <input
                          type="text"
                          value={srv.link || ''}
                          onChange={(e) => {
                            const next = [...services];
                            next[idx] = { ...srv, link: e.target.value };
                            updateContent('services', next);
                          }}
                          placeholder="/services"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Description</label>
                      <textarea
                        rows={3}
                        value={srv.description || ''}
                        onChange={(e) => {
                          const next = [...services];
                          next[idx] = { ...srv, description: e.target.value };
                          updateContent('services', next);
                        }}
                        placeholder="Décrivez brièvement ce service et ses modalités..."
                        className={`${inputClass} bg-white`}
                      />
                    </div>

                    <div className="pt-4 border-t border-gray-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <ImageIcon className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Illustration</span>
                      </div>
                      <ImageField
                        label="Image de fond"
                        value={srv.image || ''}
                        onChange={(url) => {
                          const next = [...services];
                          next[idx] = { ...srv, image: url };
                          updateContent('services', next);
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