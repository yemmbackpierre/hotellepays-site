import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface GalleryEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function GalleryEditor({ content, updateContent, openMediaPicker, notify }: GalleryEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Galerie Photos</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('gallery', [
              ...content.gallery,
              '/assets/images/gallery/gallery1.jpg',
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une photo</span>
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {content.gallery.map((imgUrl, idx) => (
          <div key={idx} className={cardClass}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A67628]">
                {idx === content.gallery.length - 1
                  ? `Photo #${idx + 1} (Principale centrale)`
                  : `Photo #${idx + 1}`}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateContent(
                    'gallery',
                    content.gallery.filter((_, i) => i !== idx)
                  )
                }
                className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <ImageField
              label="Image"
              value={imgUrl}
              onChange={(url) => {
                const next = [...content.gallery];
                next[idx] = url;
                updateContent('gallery', next);
              }}
              onOpenPicker={openMediaPicker}
              onNotify={notify}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
