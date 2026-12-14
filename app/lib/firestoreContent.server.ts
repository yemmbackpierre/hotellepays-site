import fs from 'fs/promises';
import path from 'path';
import { adminDb } from '@/app/lib/firestore.server';
import type { SiteContent } from '@/app/lib/siteContent';
import {
  buildDefaultSiteContent,
} from '@/app/lib/cmsStore.server';
import { mergeEmailTemplatesConfig } from '@/app/lib/emailTemplates';
import { mergeSchedulingConfigBundle } from '@/app/lib/festivePresets';

const CONTENT_FILE_PATH = path.join(process.cwd(), 'app', 'data', 'site-content.json');
const FIRESTORE_CMS_COLLECTION = 'site_content';
const FIRESTORE_CMS_DOC = 'current';

async function readFallbackSiteContent(): Promise<SiteContent> {
  const defaults = buildDefaultSiteContent();
  try {
    const raw = await fs.readFile(CONTENT_FILE_PATH, 'utf-8');
    const saved = JSON.parse(raw) as Partial<SiteContent>;
    return {
      header: saved.header ? { ...defaults.header, ...saved.header } : defaults.header,
      slider: Array.isArray(saved.slider) ? saved.slider : defaults.slider,
      about: saved.about ? { ...defaults.about, ...saved.about } : defaults.about,
      features: Array.isArray(saved.features) ? saved.features : defaults.features,
      gallery: Array.isArray(saved.gallery) ? saved.gallery : defaults.gallery,
      presentationRooms: Array.isArray(saved.presentationRooms)
        ? saved.presentationRooms
        : defaults.presentationRooms,
      rooms: Array.isArray(saved.rooms) ? saved.rooms : defaults.rooms,
      suites: Array.isArray(saved.suites) ? saved.suites : defaults.suites,
      foods: Array.isArray(saved.foods) ? saved.foods : defaults.foods,
      destinations: Array.isArray(saved.destinations) ? saved.destinations : defaults.destinations,
      testimonials: Array.isArray(saved.testimonials) ? saved.testimonials : defaults.testimonials,
      posts: Array.isArray(saved.posts) ? saved.posts : defaults.posts,
      instagram: Array.isArray(saved.instagram) ? saved.instagram : defaults.instagram,
      services: Array.isArray(saved.services) ? saved.services : defaults.services,
      pricings: Array.isArray(saved.pricings) ? saved.pricings : defaults.pricings,
      faqs: Array.isArray(saved.faqs) ? saved.faqs : defaults.faqs,
      contact: saved.contact ? { ...defaults.contact, ...saved.contact } : defaults.contact,
      footer: saved.footer
        ? {
            ...defaults.footer,
            ...saved.footer,
            contact: { ...defaults.footer.contact, ...(saved.footer.contact || {}) },
          }
        : defaults.footer,
      emailTemplates: mergeEmailTemplatesConfig(defaults.emailTemplates, saved.emailTemplates),
      festiveConfig: mergeSchedulingConfigBundle(defaults.festiveConfig, saved.festiveConfig),
    };
  } catch {
    return defaults;
  }
}

export async function getFirestoreSiteContent(): Promise<SiteContent> {
  const base = await readFallbackSiteContent();
  if (!adminDb) return base;

  try {
    const snap = await adminDb
      .collection(FIRESTORE_CMS_COLLECTION)
      .doc(FIRESTORE_CMS_DOC)
      .get();
    if (!snap.exists) return base;
    const saved = (snap.data() || {}) as Partial<SiteContent>;
    return {
      header: saved.header ? { ...base.header, ...saved.header } : base.header,
      slider: Array.isArray(saved.slider) ? saved.slider : base.slider,
      about: saved.about ? { ...base.about, ...saved.about } : base.about,
      features: Array.isArray(saved.features) ? saved.features : base.features,
      gallery: Array.isArray(saved.gallery) ? saved.gallery : base.gallery,
      presentationRooms: Array.isArray(saved.presentationRooms)
        ? saved.presentationRooms
        : base.presentationRooms,
      rooms: Array.isArray(saved.rooms) ? saved.rooms : base.rooms,
      suites: Array.isArray(saved.suites) ? saved.suites : base.suites,
      foods: Array.isArray(saved.foods) ? saved.foods : base.foods,
      destinations: Array.isArray(saved.destinations) ? saved.destinations : base.destinations,
      testimonials: Array.isArray(saved.testimonials) ? saved.testimonials : base.testimonials,
      posts: Array.isArray(saved.posts) ? saved.posts : base.posts,
      instagram: Array.isArray(saved.instagram) ? saved.instagram : base.instagram,
      services: Array.isArray(saved.services) ? saved.services : base.services,
      pricings: Array.isArray(saved.pricings) ? saved.pricings : base.pricings,
      faqs: Array.isArray(saved.faqs) ? saved.faqs : base.faqs,
      contact: saved.contact ? { ...base.contact, ...saved.contact } : base.contact,
      footer: saved.footer
        ? {
            ...base.footer,
            ...saved.footer,
            contact: { ...base.footer.contact, ...(saved.footer.contact || {}) },
          }
        : base.footer,
      emailTemplates: mergeEmailTemplatesConfig(base.emailTemplates, saved.emailTemplates),
      festiveConfig: mergeSchedulingConfigBundle(base.festiveConfig, saved.festiveConfig),
    };
  } catch (err) {
    console.warn('[FirestoreContent] Read fallback:', err);
    return base;
  }
}

export async function saveFirestoreSiteContent(
  nextContent: Partial<SiteContent>
): Promise<SiteContent> {
  const current = await getFirestoreSiteContent();
  const merged: SiteContent = {
    ...current,
    ...nextContent,
    header: nextContent.header ? { ...current.header, ...nextContent.header } : current.header,
    about: nextContent.about ? { ...current.about, ...nextContent.about } : current.about,
    contact: nextContent.contact ? { ...current.contact, ...nextContent.contact } : current.contact,
    footer: nextContent.footer
      ? {
          ...current.footer,
          ...nextContent.footer,
          contact: { ...current.footer.contact, ...(nextContent.footer.contact || {}) },
        }
      : current.footer,
    emailTemplates: nextContent.emailTemplates
      ? mergeEmailTemplatesConfig(current.emailTemplates, nextContent.emailTemplates)
      : current.emailTemplates,
    festiveConfig: nextContent.festiveConfig
      ? mergeSchedulingConfigBundle(current.festiveConfig, nextContent.festiveConfig)
      : current.festiveConfig,
  };

  if (adminDb) {
    await adminDb
      .collection(FIRESTORE_CMS_COLLECTION)
      .doc(FIRESTORE_CMS_DOC)
      .set(merged as unknown as Record<string, unknown>, { merge: true });
  } else {
    await fs.mkdir(path.dirname(CONTENT_FILE_PATH), { recursive: true });
    await fs.writeFile(CONTENT_FILE_PATH, JSON.stringify(merged, null, 2), 'utf-8');
  }
  return merged;
}

export async function resetFirestoreSiteContent(): Promise<SiteContent> {
  const defaults = buildDefaultSiteContent();
  if (adminDb) {
    await adminDb
      .collection(FIRESTORE_CMS_COLLECTION)
      .doc(FIRESTORE_CMS_DOC)
      .set(defaults as unknown as Record<string, unknown>);
  } else {
    await fs.mkdir(path.dirname(CONTENT_FILE_PATH), { recursive: true });
    await fs.writeFile(CONTENT_FILE_PATH, JSON.stringify(defaults, null, 2), 'utf-8');
  }
  return defaults;
}
