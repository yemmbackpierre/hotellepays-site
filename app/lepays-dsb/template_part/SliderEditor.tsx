import React from 'react';
import type { SiteContent, SliderItem } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField, moveArrayItem } from './utils';
import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';

interface SliderEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function SliderEditor({ content, updateContent, openMediaPicker, notify }: SliderEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Bannière Slider (Accueil)</h2>
          <p className="text-xs text-[#6B6056] m-0">
            Diapositives principales affichées en haut de la page d&apos;accueil.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            updateContent('slider', [
              ...content.slider,
              {
                title: 'Nouvelle diapositive',
                description: 'Votre texte de présentation.',
                image: '/assets/images/banner/banner-bg1.webp',
                buttonText: 'Découvrir',
                buttonLink: '/booking',
              },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une slide</span>
        </button>
      </div>

      {content.slider.map((slide: SliderItem, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-3 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">Slide #{idx + 1}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateContent('slider', moveArrayItem(content.slider, idx, -1))}
                disabled={idx === 0}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => updateContent('slider', moveArrayItem(content.slider, idx, 1))}
                disabled={idx === content.slider.length - 1}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateContent(
                    'slider',
                    content.slider.filter((_, i) => i !== idx)
                  )
                }
                className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelClass}>Titre</label>
              <input
                type="text"
                value={slide.title}
                onChange={(e) => {
                  const next = [...content.slider];
                  next[idx] = { ...slide, title: e.target.value };
                  updateContent('slider', next);
                }}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Description</label>
              <textarea
                rows={2}
                value={slide.description}
                onChange={(e) => {
                  const next = [...content.slider];
                  next[idx] = { ...slide, description: e.target.value };
                  updateContent('slider', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Texte du bouton</label>
              <input
                type="text"
                value={slide.buttonText}
                onChange={(e) => {
                  const next = [...content.slider];
                  next[idx] = { ...slide, buttonText: e.target.value };
                  updateContent('slider', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Lien du bouton</label>
              <input
                type="text"
                value={slide.buttonLink}
                onChange={(e) => {
                  const next = [...content.slider];
                  next[idx] = { ...slide, buttonLink: e.target.value };
                  updateContent('slider', next);
                }}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Lien vidéo (optionnel)</label>
              <input
                type="text"
                value={slide.videoLink || ''}
                onChange={(e) => {
                  const next = [...content.slider];
                  next[idx] = { ...slide, videoLink: e.target.value };
                  updateContent('slider', next);
                }}
                placeholder="https://youtube.com/..."
                className={inputClass}
              />
            </div>
          </div>

          <ImageField
            label="Image d'arrière-plan"
            value={slide.image}
            onChange={(url) => {
              const next = [...content.slider];
              next[idx] = { ...slide, image: url };
              updateContent('slider', next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>
      ))}
    </div>
  );
}
