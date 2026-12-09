import React, { useState } from 'react';
import { Image as ImageIcon, Upload, FolderOpen, Loader2 } from 'lucide-react';

export const inputClass =
  'w-full min-h-[44px] rounded-xl bg-white border border-[#DED8CE] text-[#1C1714] placeholder-[#9B9186] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#9A6B1E] focus:ring-2 focus:ring-[#9A6B1E]/15 transition-colors';
export const labelClass = 'block text-xs font-semibold text-[#4A4037] mb-1.5';
export const cardClass = 'rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 sm:p-5 space-y-4';

export function moveArrayItem<T>(arr: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, item);
  return copy;
}

export function createEmptyRoom(index: number) {
  return {
    name: `Nouvelle chambre ${index + 1}`,
    slug: `nouvelle-chambre-${Date.now()}`,
    title: `Nouvelle chambre ${index + 1}`,
    subtitle: 'Confort & Sérénité à Sendou',
    type: 'Standard',
    guests: 2,
    size: '28 m²',
    price: '35000',
    default_curency: { code: 'XOF', name: 'Franc CFA', symbol: 'FCFA', rateToEUR: 655.957 },
    description: 'Description détaillée de la chambre.',
    basicInfo: [],
    details: [],
    facilities: [],
    images: ['/assets/images/rooms/room-1.jpg'],
    image: '/assets/images/rooms/room-1.jpg',
    link: '/booking',
  };
}

export function createEmptyExploreItem(type: string, index: number) {
  return {
    name: `${type} ${index + 1}`,
    slug: `${type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    title: `${type} ${index + 1}`,
    subtitle: 'Découverte locale',
    type,
    location: 'Sendou, Dakar',
    size: '1 jour',
    description: 'Description détaillée.',
    rating: 4.8,
    reviews: 12,
    tag: 'Populaire',
    price: '15000',
    default_curency: { code: 'XOF', name: 'Franc CFA', symbol: 'FCFA', rateToEUR: 655.957 },
    features: [],
    basicInfo: [],
    details: [],
    facilities: [],
    images: ['/assets/images/blog/lac-rose.jpg'],
    image: '/assets/images/blog/lac-rose.jpg',
    link: '/contact',
  };
}

interface ImageFieldProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  onOpenPicker: (cb: (url: string) => void) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export function ImageField({ label, value, onChange, onOpenPicker, onNotify }: ImageFieldProps) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/upload/', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) {
        onNotify('error', data?.error || "Échec de l'envoi de l'image.");
      } else {
        onChange(data.url);
        onNotify('success', 'Image téléversée avec succès.');
      }
    } catch {
      onNotify('error', "Erreur réseau pendant l'envoi de l'image.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <label className={labelClass}>{label}</label>
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="w-20 h-14 rounded-xl bg-[#FAF7F2] border border-[#DED8CE] overflow-hidden shrink-0 flex items-center justify-center">
          {value ? (
            <img src={value} alt={label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-[#9C9286]" />
          )}
        </div>
        <div className="flex-1 w-full space-y-2">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="/assets/images/..."
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#ECE8DF] hover:bg-[#DFD9CC] text-[#1C1714] text-xs font-semibold cursor-pointer transition-colors">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Envoi...' : 'Importer'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => onOpenPicker(onChange)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#ECE8DF] hover:bg-[#DFD9CC] text-[#1C1714] text-xs font-semibold border-0 cursor-pointer transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Médiathèque</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
