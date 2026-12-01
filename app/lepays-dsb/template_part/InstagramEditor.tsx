import React from 'react';
import type { SiteContent, InstagramItem } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface InstagramEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function InstagramEditor({ content, updateContent, openMediaPicker, notify }: InstagramEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Feed Instagram</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('instagram', [
              ...content.instagram,
              { image: '/assets/images/instagram/insta1.jpg', link: 'https://instagram.com' },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {content.instagram.map((item: InstagramItem, idx: number) => (
          <div key={idx} className={cardClass}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A67628]">Post #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  updateContent(
                    'instagram',
                    content.instagram.filter((_, i) => i !== idx)
                  )
                }
                className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <ImageField
              label="Image Instagram"
              value={item.image}
              onChange={(url) => {
                const next = [...content.instagram];
                next[idx] = { ...item, image: url };
                updateContent('instagram', next);
              }}
              onOpenPicker={openMediaPicker}
              onNotify={notify}
            />
            <div>
              <label className={labelClass}>Lien du post</label>
              <input
                type="text"
                value={item.link || ''}
                onChange={(e) => {
                  const next = [...content.instagram];
                  next[idx] = { ...item, link: e.target.value };
                  updateContent('instagram', next);
                }}
                className={inputClass}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
