import React, { useState } from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import {
  inputClass,
  labelClass,
  ImageField,
  moveArrayItem,
  createEmptyRoom,
} from './utils';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  BedDouble,
  Users,
  Maximize2,
  Image as ImageIcon,
} from 'lucide-react';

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
  const list = content[sectionKey] || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const handleAddRoom = () => {
    const nextList = [...list, createEmptyRoom(list.length)];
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
      {/* Barre supérieure */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#9A6B1E]/10 text-[#9A6B1E] flex items-center justify-center shrink-0">
            <BedDouble className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">{heading}</h3>
            <p className="text-xs text-gray-500 m-0">
              {list.length} {list.length > 1 ? 'hébergements configurés' : 'hébergement configuré'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddRoom}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un hébergement</span>
        </button>
      </div>

      {/* État vide */}
      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucun hébergement dans cette catégorie pour le moment.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Ajouter un hébergement » pour créer une chambre ou suite.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((room, idx) => {
            const isExpanded = expandedIndex === idx;
            const galleryImages = room.images || [];
            const displayLabel = room.title?.trim() || room.name?.trim() || 'Hébergement sans titre';

            return (
              <div
                key={`${room.slug}-${idx}`}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de la fiche */}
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
                    {room.type && (
                      <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#9A6B1E]/10 text-[#9A6B1E] text-[11px] font-medium shrink-0">
                        {room.type}
                      </span>
                    )}
                    {room.price && (
                      <span className="hidden md:inline-block text-xs font-semibold text-gray-700 truncate">
                        · {room.price}
                      </span>
                    )}
                    <span className="hidden xl:inline-flex items-center gap-1 text-xs text-gray-500 shrink-0">
                      · <Users className="w-3 h-3 text-gray-400" /> {room.guests} pers.
                    </span>
                  </button>

                  {/* Actions d'ordre et suppression */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Monter l'hébergement"
                      title="Monter"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === list.length - 1}
                      aria-label="Descendre l'hébergement"
                      title="Descendre"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-35 disabled:cursor-not-allowed text-gray-600 cursor-pointer transition-colors"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(idx)}
                      aria-label="Supprimer l'hébergement"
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
                        <label className={labelClass}>Nom interne / technique</label>
                        <input
                          type="text"
                          value={room.name}
                          onChange={(e) => {
                            const next = [...list];
                            next[idx] = { ...room, name: e.target.value };
                            updateContent(sectionKey, next);
                          }}
                          placeholder="Ex. chambre-vue-mer-1"
                          className={`${inputClass} bg-white`}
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
                          placeholder="Ex. Chambre Supérieure Vue Mer"
                          className={`${inputClass} bg-white`}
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
                          placeholder="Ex. Balcon privé & climatisation"
                          className={`${inputClass} bg-white`}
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
                          placeholder="chambre-superieure"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Catégorie / Type</label>
                        <input
                          type="text"
                          value={room.type}
                          onChange={(e) => {
                            const next = [...list];
                            next[idx] = { ...room, type: e.target.value };
                            updateContent(sectionKey, next);
                          }}
                          placeholder="Ex. Chambre Standard, Suite..."
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                            placeholder="Ex. 45 000 FCFA"
                            className={`${inputClass} bg-white`}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>
                            <span className="inline-flex items-center gap-1">
                              <Maximize2 className="w-3 h-3 text-gray-400" />
                              <span>Surface</span>
                            </span>
                          </label>
                          <input
                            type="text"
                            value={room.size}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...room, size: e.target.value };
                              updateContent(sectionKey, next);
                            }}
                            placeholder="Ex. 32 m²"
                            className={`${inputClass} bg-white`}
                          />
                        </div>

                        <div>
                          <label className={labelClass}>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3 text-gray-400" />
                              <span>Capacité</span>
                            </span>
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={room.guests}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...room, guests: Number(e.target.value) || 1 };
                              updateContent(sectionKey, next);
                            }}
                            className={`${inputClass} bg-white`}
                          />
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <label className={labelClass}>Lien CTA / Réservation</label>
                        <input
                          type="text"
                          value={room.link}
                          onChange={(e) => {
                            const next = [...list];
                            next[idx] = { ...room, link: e.target.value };
                            updateContent(sectionKey, next);
                          }}
                          placeholder="/rooms/..."
                          className={`${inputClass} bg-white font-mono text-xs`}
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
                        placeholder="Décrivez les équipements, la vue et le confort de l'hébergement..."
                        className={`${inputClass} bg-white`}
                      />
                    </div>

                    {/* Image principale */}
                    <div className="pt-4 border-t border-gray-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <ImageIcon className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Image principale</span>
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
                    </div>

                    {/* Galerie d'images */}
                    <div className="space-y-3 pt-4 border-t border-gray-200/80">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-xs font-semibold text-gray-800">
                            Galerie d&apos;images ({galleryImages.length})
                          </span>
                          <span className="block text-[11px] text-gray-500">
                            Photos supplémentaires affichées sur la fiche détaillée.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...list];
                            next[idx] = {
                              ...room,
                              images: [
                                ...galleryImages,
                                room.image || '/assets/images/rooms/room-1.jpg',
                              ],
                            };
                            updateContent(sectionKey, next);
                          }}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer transition-colors shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#9A6B1E]" />
                          <span>Ajouter une photo</span>
                        </button>
                      </div>

                      {galleryImages.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-gray-200 bg-white py-5 text-center text-xs text-gray-400">
                          Aucune photo secondaire dans la galerie.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {galleryImages.map((imgUrl, imgIdx) => (
                            <div
                              key={imgIdx}
                              className="rounded-xl bg-white border border-gray-200 p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                                <span className="text-xs font-semibold text-gray-700">
                                  Photo #{imgIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...list];
                                    next[idx] = {
                                      ...room,
                                      images: galleryImages.filter((_, j) => j !== imgIdx),
                                    };
                                    updateContent(sectionKey, next);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-red-600 bg-transparent border-0 cursor-pointer p-0 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Retirer</span>
                                </button>
                              </div>
                              <ImageField
                                label="URL photo"
                                value={imgUrl}
                                onChange={(url) => {
                                  const next = [...list];
                                  const imgs = [...galleryImages];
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