import React, { useState } from 'react';
import type { SiteContent, SliderItem } from '@/app/lib/siteContent';
import { inputClass, labelClass, ImageField, moveArrayItem } from './utils';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Image as ImageIcon,
  Film,
} from 'lucide-react';

interface SliderEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function SliderEditor({
  content,
  updateContent,
  openMediaPicker,
  notify,
}: SliderEditorProps) {
  const slides = content.slider || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const handleAddSlide = () => {
    const nextSlides: SliderItem[] = [
      ...slides,
      {
        title: 'Nouvelle diapositive',
        description: 'Votre texte de présentation.',
        image: '/assets/images/banner/banner-bg1.webp',
        buttonText: 'Découvrir',
        buttonLink: '/booking',
      },
    ];
    updateContent('slider', nextSlides);
    setExpandedIndex(nextSlides.length - 1);
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    updateContent('slider', moveArrayItem(slides, idx, delta));
    setExpandedIndex(targetIdx);
  };

  const handleRemove = (idx: number) => {
    const nextSlides = slides.filter((_, i) => i !== idx);
    updateContent('slider', nextSlides);
    if (expandedIndex === idx) {
      setExpandedIndex(nextSlides.length > 0 ? Math.max(0, idx - 1) : null);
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
            <ImageIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">
              Bannière Slider ({slides.length})
            </h3>
            <p className="text-xs text-gray-500 m-0">
              Diapositives principales affichées en haut de la page d&apos;accueil.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddSlide}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une slide</span>
        </button>
      </div>

      {/* État vide */}
      {slides.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucune diapositive configurée pour la bannière d&apos;accueil.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Ajouter une slide » pour créer votre première diapositive.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {slides.map((slide: SliderItem, idx: number) => {
            const isExpanded = expandedIndex === idx;

            return (
              <div
                key={idx}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de la slide */}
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
                      Slide #{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-gray-900 truncate">
                      {slide.title?.trim() || 'Diapositive sans titre'}
                    </span>
                    {slide.buttonText && (
                      <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#9A6B1E]/10 text-[#9A6B1E] text-[11px] font-medium shrink-0">
                        {slide.buttonText}
                      </span>
                    )}
                    {slide.videoLink && (
                      <span className="hidden md:inline-flex items-center gap-1 text-xs text-gray-500 shrink-0">
                        · <Film className="w-3 h-3 text-gray-400" /> Vidéo
                      </span>
                    )}
                  </button>

                  {/* Actions d'ordre et suppression */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Monter la slide"
                      title="Monter"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === slides.length - 1}
                      aria-label="Descendre la slide"
                      title="Descendre"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label="Supprimer la slide"
                      title="Supprimer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Corps de la slide */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5 bg-gray-50/50">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className={labelClass}>Titre de la diapositive</label>
                        <input
                          type="text"
                          value={slide.title}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, title: e.target.value };
                            updateContent('slider', next);
                          }}
                          placeholder="Ex. Bienvenue à l'Hôtel Le Pays"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className={labelClass}>Description</label>
                        <textarea
                          rows={2}
                          value={slide.description}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, description: e.target.value };
                            updateContent('slider', next);
                          }}
                          placeholder="Texte d'accroche affiché sous le titre..."
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Texte du bouton</label>
                        <input
                          type="text"
                          value={slide.buttonText}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, buttonText: e.target.value };
                            updateContent('slider', next);
                          }}
                          placeholder="Ex. Découvrir"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Lien du bouton</label>
                        <input
                          type="text"
                          value={slide.buttonLink}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, buttonLink: e.target.value };
                            updateContent('slider', next);
                          }}
                          placeholder="/booking"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className={labelClass}>Lien vidéo (optionnel)</label>
                        <input
                          type="url"
                          value={slide.videoLink || ''}
                          onChange={(e) => {
                            const next = [...slides];
                            next[idx] = { ...slide, videoLink: e.target.value };
                            updateContent('slider', next);
                          }}
                          placeholder="https://www.youtube.com/watch?v=..."
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>
                    </div>

                    {/* Image d'arrière-plan */}
                    <div className="pt-4 border-t border-gray-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <ImageIcon className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Visuel d&apos;arrière-plan</span>
                      </div>
                      <ImageField
                        label="Image d'arrière-plan"
                        value={slide.image}
                        onChange={(url) => {
                          const next = [...slides];
                          next[idx] = { ...slide, image: url };
                          updateContent('slider', next);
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