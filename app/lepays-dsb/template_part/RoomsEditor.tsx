import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField, moveArrayItem, createEmptyRoom } from './utils';
import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';

interface RoomsEditorProps {
  sectionKey: 'rooms' | 'suites' | 'presentationRooms';
  heading: string;
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function RoomsEditor({
  sectionKey,
  heading,
  content,
  updateContent,
  openMediaPicker,
  notify,
}: RoomsEditorProps) {
  const list = content[sectionKey];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1F1A17] m-0">{heading}</h2>
          <p className="text-xs text-[#6B6056] m-0">
            Modifiez les titres, prix, descriptions et photos ({list.length} éléments).
          </p>
        </div>
        <button
          type="button"
          onClick={() => updateContent(sectionKey, [...list, createEmptyRoom(list.length)])}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>

      {list.map((room, idx) => (
        <div key={`${room.slug}-${idx}`} className={cardClass}>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">
              #{idx + 1} — {room.title || room.name}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateContent(sectionKey, moveArrayItem(list, idx, -1))}
                disabled={idx === 0}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
                aria-label="Monter"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => updateContent(sectionKey, moveArrayItem(list, idx, 1))}
                disabled={idx === list.length - 1}
                className="p-1.5 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] disabled:opacity-40 text-[#3A332C] border-0 cursor-pointer transition-colors"
                aria-label="Descendre"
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
                aria-label="Supprimer"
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
                value={room.name}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, name: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Titre affiché</label>
              <input
                type="text"
                value={room.title}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, title: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Sous-titre</label>
              <input
                type="text"
                value={room.subtitle}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, subtitle: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Slug (URL)</label>
              <input
                type="text"
                value={room.slug}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, slug: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Type</label>
              <input
                type="text"
                value={room.type}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, type: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className={labelClass}>Prix</label>
                <input
                  type="text"
                  value={room.price}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = { ...room, price: e.target.value };
                    updateContent(sectionKey, next);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Surface</label>
                <input
                  type="text"
                  value={room.size}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = { ...room, size: e.target.value };
                    updateContent(sectionKey, next);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Pers.</label>
                <input
                  type="number"
                  min={1}
                  value={room.guests}
                  onChange={(e) => {
                    const next = [...list];
                    next[idx] = { ...room, guests: Number(e.target.value) || 1 };
                    updateContent(sectionKey, next);
                  }}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Lien CTA</label>
              <input
                type="text"
                value={room.link}
                onChange={(e) => {
                  const next = [...list];
                  next[idx] = { ...room, link: e.target.value };
                  updateContent(sectionKey, next);
                }}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description</label>
            <textarea
              rows={3}
              value={room.description}
              onChange={(e) => {
                const next = [...list];
                next[idx] = { ...room, description: e.target.value };
                updateContent(sectionKey, next);
              }}
              className={inputClass}
            />
          </div>

          <ImageField
            label="Image principale"
            value={room.image}
            onChange={(url) => {
              const next = [...list];
              next[idx] = { ...room, image: url };
              updateContent(sectionKey, next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />

          <div className="space-y-2 pt-3 border-t border-[#E7E0D5]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#4A4037]">
                Galerie d&apos;images ({room.images.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = [...list];
                  next[idx] = {
                    ...room,
                    images: [...room.images, room.image || '/assets/images/rooms/room-1.jpg'],
                  };
                  updateContent(sectionKey, next);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#F2EFE9] hover:bg-[#E7E0D5] text-[#3A332C] px-3 py-1.5 text-xs font-medium border-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter une photo</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {room.images.map((imgUrl, imgIdx) => (
                <div key={imgIdx} className="rounded-xl bg-[#FAF7F2] border border-[#DDD5C9] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6B6056]">Photo #{imgIdx + 1}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...list];
                        next[idx] = {
                          ...room,
                          images: room.images.filter((_, j) => j !== imgIdx),
                        };
                        updateContent(sectionKey, next);
                      }}
                      className="text-xs font-medium text-red-600 hover:text-red-700 bg-transparent border-0 cursor-pointer"
                    >
                      Retirer
                    </button>
                  </div>
                  <ImageField
                    label="URL photo"
                    value={imgUrl}
                    onChange={(url) => {
                      const next = [...list];
                      const imgs = [...room.images];
                      imgs[imgIdx] = url;
                      next[idx] = { ...room, images: imgs };
                      updateContent(sectionKey, next);
                    }}
                    onOpenPicker={openMediaPicker}
                    onNotify={notify}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
