import { Room } from '../types/hotelData';
import {
  checkPocketBaseHealth,
  getFileUrl,
  getPb,
  isPBEnabled,
} from '../lib/pocketbase';
import { isFirebaseBackendActive } from '../lib/backendConfig.server';
import { getCmsSiteContent } from '../lib/cmsStore.server';
import { fallback } from './fallback.service';
import * as firestoreService from './firestoreService';
import { mapFirestoreRoom } from './mappers';

const COLLECTION = 'rooms';

function mapPocketBaseRoom(r: Record<string, unknown>): Room {
  const rawImages = Array.isArray(r.images) ? r.images : [];
  const images = rawImages
    .map((f) => getFileUrl(r, 'images', typeof f === 'string' ? f : undefined))
    .filter(Boolean);

  return {
    name: String(r.name || r.title || ''),
    slug: String(r.slug || ''),
    title: String(r.title || r.name || ''),
    subtitle: String(r.subtitle || ''),
    type: String(r.type || ''),
    guests: Number(r.guests) || 1,
    size: String(r.size || ''),
    price: r.price ? String(r.price) : '',
    default_curency:
      (r.default_curency as Room['default_curency']) || {
        code: 'XOF',
        name: 'CFA Franc',
        symbol: 'CFA',
        rateToEUR: 655.957,
      },
    description: String(r.description || ''),
    basicInfo: Array.isArray(r.basicInfo) ? (r.basicInfo as Room['basicInfo']) : [],
    details: Array.isArray(r.details) ? (r.details as Room['details']) : [],
    facilities: Array.isArray(r.facilities) ? (r.facilities as Room['facilities']) : [],
    images,
    image: images[0] || String(r.image || ''),
    link: String(r.link || ''),
  } as Room;
}

export const roomsService = {
  getAllRooms: async (): Promise<Room[]> => {
    // 1) Alternative Firebase mode
    if (isFirebaseBackendActive()) {
      try {
        const docs = await firestoreService.getAllRooms();
        if (docs && docs.length > 0) {
          return docs.map((d) => mapFirestoreRoom(d));
        }
      } catch (err) {
        console.warn('roomsService.getAllRooms firestore error:', err);
      }
      return fallback.getRooms();
    }

    // 2) Default PocketBase operational mode (non-blocking health check)
    if (isPBEnabled()) {
      const health = await checkPocketBaseHealth();
      if (health.reachable) {
        try {
          const pb = getPb();
          const records = await pb.collection(COLLECTION).getFullList({ sort: '-created' });
          const rooms = (records || []).map((r) =>
            mapPocketBaseRoom(r as unknown as Record<string, unknown>)
          );
          if (rooms.length > 0) {
            return rooms;
          }
        } catch (err) {
          console.warn('roomsService.getAllRooms pb error:', err);
        }
      }
    }

    // 3) SQLite CMS rooms/suites catalog + hotelData fallback (zero data loss)
    try {
      const cms = await getCmsSiteContent();
      const combined = [...(cms.rooms || []), ...(cms.suites || [])];
      if (combined.length > 0) {
        return combined;
      }
    } catch {
      // fall through
    }

    return fallback.getRooms();
  },

  getRoomBySlug: async (slug: string): Promise<Room | null> => {
    const cleanSlug = (slug || '').trim();
    if (!cleanSlug) return null;

    if (isFirebaseBackendActive()) {
      try {
        const doc = await firestoreService.getRoomBySlug(cleanSlug);
        if (doc) {
          return mapFirestoreRoom(doc) as Room;
        }
      } catch (err) {
        console.warn('roomsService.getRoomBySlug firestore error:', err);
      }
      const rooms = await fallback.getRooms();
      return (rooms || []).find((x: Room) => x.slug === cleanSlug) || null;
    }

    if (isPBEnabled()) {
      const health = await checkPocketBaseHealth();
      if (health.reachable) {
        try {
          const pb = getPb();
          const filter = pb.filter('slug = {:slug}', { slug: cleanSlug });
          const r = await pb.collection(COLLECTION).getFirstListItem(filter).catch(() => null);
          if (r) {
            return mapPocketBaseRoom(r as unknown as Record<string, unknown>);
          }
        } catch (err) {
          console.warn('roomsService.getRoomBySlug pb error:', err);
        }
      }
    }

    try {
      const cms = await getCmsSiteContent();
      const allCmsRooms = [
        ...(cms.rooms || []),
        ...(cms.suites || []),
        ...(cms.presentationRooms || []),
      ];
      const match = allCmsRooms.find((x) => x.slug === cleanSlug);
      if (match) return match;
    } catch {
      // fall through
    }

    const rooms = await fallback.getRooms();
    return (rooms || []).find((r: Room) => r.slug === cleanSlug) || null;
  },
};
