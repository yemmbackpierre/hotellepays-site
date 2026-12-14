import fs from 'fs/promises';
import path from 'path';
import type { SiteContent } from '@/app/lib/siteContent';
import {
  defaultAboutData,
  defaultContactData,
  defaultDestinations,
  defaultFeatures,
  defaultImages,
  defaultPosts,
  defaultPresentationRoms,
  defaultRooms,
  defaultSuites,
  defaultTraditionalFoods,
  defaultheaderData,
  footerData as defaultFooterData,
  instagramFeed as defaultInstagramFeed,
  Pricings as defaultPricings,
  FAQData as defaultFAQData,
  serviceData as defaultServiceData,
  sliderData as defaultSliderData,
  testimonials as defaultTestimonials,
} from '@/app/types/hotelData';
import type { BlogPost, Room } from '@/app/types/hotelData';
import {
  getDefaultEmailTemplatesConfig,
  mergeEmailTemplatesConfig,
} from '@/app/lib/emailTemplates';
import {
  buildDefaultSchedulingBundle,
  mergeSchedulingConfigBundle,
} from '@/app/lib/festivePresets';
import { getSqliteDb, runInSqliteTransaction } from '@/app/lib/sqlite.server';

const LEGACY_CONTENT_FILE_PATH = path.join(process.cwd(), 'app', 'data', 'site-content.json');
const CACHE_TTL_MS = 30_000;

interface CmsCacheState {
  content: SiteContent | null;
  expiresAt: number;
}

const g = globalThis as unknown as { __lepaysCmsCache?: CmsCacheState };
if (!g.__lepaysCmsCache) {
  g.__lepaysCmsCache = { content: null, expiresAt: 0 };
}

export function invalidateCmsCache(): void {
  if (g.__lepaysCmsCache) {
    g.__lepaysCmsCache.content = null;
    g.__lepaysCmsCache.expiresAt = 0;
  }
}

export function buildDefaultSiteContent(): SiteContent {
  return structuredClone({
    header: defaultheaderData,
    slider: defaultSliderData,
    about: defaultAboutData,
    features: defaultFeatures,
    gallery: defaultImages,
    presentationRooms: defaultPresentationRoms,
    rooms: defaultRooms,
    suites: defaultSuites,
    foods: defaultTraditionalFoods,
    destinations: defaultDestinations,
    testimonials: defaultTestimonials,
    posts: defaultPosts,
    instagram: defaultInstagramFeed,
    services: defaultServiceData,
    pricings: defaultPricings,
    faqs: defaultFAQData,
    contact: defaultContactData,
    footer: defaultFooterData,
    emailTemplates: getDefaultEmailTemplatesConfig(),
    festiveConfig: buildDefaultSchedulingBundle(),
  });
}

async function readLegacyJsonSiteContent(): Promise<Partial<SiteContent> | null> {
  try {
    const raw = await fs.readFile(LEGACY_CONTENT_FILE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SiteContent>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function mergeSiteContentLayers(
  defaults: SiteContent,
  legacy: Partial<SiteContent> | null,
  sqliteSections: Partial<SiteContent>
): SiteContent {
  const pickObject = <T extends Record<string, unknown>>(
    key: keyof SiteContent,
    def: T
  ): T => {
    const legVal = legacy?.[key] as Partial<T> | undefined;
    const sqlVal = sqliteSections[key] as Partial<T> | undefined;
    return {
      ...def,
      ...(legVal && typeof legVal === 'object' ? legVal : {}),
      ...(sqlVal && typeof sqlVal === 'object' ? sqlVal : {}),
    };
  };

  const pickArray = <T>(key: keyof SiteContent, def: T[]): T[] => {
    const sqlVal = sqliteSections[key];
    if (Array.isArray(sqlVal)) return sqlVal as T[];
    const legVal = legacy?.[key];
    if (Array.isArray(legVal)) return legVal as T[];
    return def;
  };

  const legacyFooter = legacy?.footer;
  const sqliteFooter = sqliteSections.footer;
  const mergedFooter = {
    ...defaults.footer,
    ...(legacyFooter || {}),
    ...(sqliteFooter || {}),
    contact: {
      ...defaults.footer.contact,
      ...(legacyFooter?.contact || {}),
      ...(sqliteFooter?.contact || {}),
    },
  };

  const legacyTemplates = mergeEmailTemplatesConfig(
    defaults.emailTemplates,
    legacy?.emailTemplates
  );
  const mergedTemplates = mergeEmailTemplatesConfig(
    legacyTemplates,
    sqliteSections.emailTemplates
  );

  const legacyFestive = mergeSchedulingConfigBundle(
    defaults.festiveConfig,
    legacy?.festiveConfig
  );
  const mergedFestive = mergeSchedulingConfigBundle(
    legacyFestive,
    sqliteSections.festiveConfig
  );

  return {
    header: pickObject('header', defaults.header as unknown as Record<string, unknown>) as SiteContent['header'],
    slider: pickArray('slider', defaults.slider),
    about: pickObject('about', defaults.about as unknown as Record<string, unknown>) as SiteContent['about'],
    features: pickArray('features', defaults.features),
    gallery: pickArray('gallery', defaults.gallery),
    presentationRooms: pickArray('presentationRooms', defaults.presentationRooms),
    rooms: pickArray('rooms', defaults.rooms),
    suites: pickArray('suites', defaults.suites),
    foods: pickArray('foods', defaults.foods),
    destinations: pickArray('destinations', defaults.destinations),
    testimonials: pickArray('testimonials', defaults.testimonials),
    posts: pickArray('posts', defaults.posts),
    instagram: pickArray('instagram', defaults.instagram),
    services: pickArray('services', defaults.services),
    pricings: pickArray('pricings', defaults.pricings),
    faqs: pickArray('faqs', defaults.faqs),
    contact: pickObject('contact', defaults.contact as unknown as Record<string, unknown>) as SiteContent['contact'],
    footer: mergedFooter,
    emailTemplates: mergedTemplates,
    festiveConfig: mergedFestive,
  };
}

function readSqliteSectionsSync(): Partial<SiteContent> {
  const db = getSqliteDb();
  const rows = db
    .prepare('SELECT section_key, payload_json FROM cms_sections')
    .all() as Array<{ section_key?: string; payload_json?: string }>;

  const result: Record<string, unknown> = {};
  for (const row of rows) {
    if (!row.section_key || typeof row.payload_json !== 'string') continue;
    try {
      result[row.section_key] = JSON.parse(row.payload_json);
    } catch {
      // ignore corrupted row JSON gracefully
    }
  }
  return result as Partial<SiteContent>;
}

/**
 * Reads SiteContent cleanly from independent SQLite first, seamlessly falling back
 * to legacy site-content.json and hotelData.ts defaults without auto-migrating anything.
 */
export async function getCmsSiteContent(): Promise<SiteContent> {
  const now = Date.now();
  const cache = g.__lepaysCmsCache!;
  if (cache.content && cache.expiresAt > now) {
    return structuredClone(cache.content);
  }

  const defaults = buildDefaultSiteContent();
  const [legacy, sqliteSections] = await Promise.all([
    readLegacyJsonSiteContent(),
    Promise.resolve().then(() => readSqliteSectionsSync()),
  ]);

  const merged = mergeSiteContentLayers(defaults, legacy, sqliteSections);
  cache.content = merged;
  cache.expiresAt = now + CACHE_TTL_MS;
  return structuredClone(merged);
}

function writeFullSiteContentToSqliteSync(
  merged: SiteContent,
  actorEmail?: string
): void {
  const nowIso = new Date().toISOString();
  const actor = actorEmail || 'admin';

  runInSqliteTransaction((db) => {
    const upsertSection = db.prepare(`
      INSERT INTO cms_sections (section_key, payload_json, updated_at, updated_by)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(section_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by
    `);

    const sectionEntries = Object.entries(merged) as Array<[keyof SiteContent, unknown]>;
    for (const [key, value] of sectionEntries) {
      upsertSection.run(String(key), JSON.stringify(value), nowIso, actor);
    }

    // Normalized CMS pages table
    const upsertPage = db.prepare(`
      INSERT INTO cms_pages (slug, title, subtitle, meta_json, body_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        title = excluded.title,
        subtitle = excluded.subtitle,
        meta_json = excluded.meta_json,
        body_json = excluded.body_json,
        updated_at = excluded.updated_at
    `);
    upsertPage.run(
      'home',
      merged.slider?.[0]?.title || 'Hôtel Le Pays · Sendou',
      merged.slider?.[0]?.description || '',
      JSON.stringify({ header: merged.header }),
      JSON.stringify({ slider: merged.slider, features: merged.features, services: merged.services }),
      nowIso
    );
    upsertPage.run(
      'about',
      merged.about?.title || 'À propos',
      merged.about?.description || '',
      JSON.stringify({ image: merged.about?.images?.[0] || '' }),
      JSON.stringify(merged.about || {}),
      nowIso
    );
    upsertPage.run(
      'contact',
      merged.contact?.sectionTitle || 'Contact',
      merged.contact?.sectionSubtitle || '',
      JSON.stringify({ contactItems: merged.contact?.contactItems || [] }),
      JSON.stringify(merged.contact || {}),
      nowIso
    );
    upsertPage.run(
      'pricing',
      'Grille tarifaire',
      'Tarifs et formules d’hébergement',
      '{}',
      JSON.stringify(merged.pricings || []),
      nowIso
    );
    upsertPage.run(
      'faq',
      'Foire aux questions',
      'Questions fréquentes',
      '{}',
      JSON.stringify(merged.faqs || []),
      nowIso
    );

    // Normalized CMS articles table (sync full snapshot cleanly)
    db.prepare('DELETE FROM cms_articles').run();
    const insertArticle = db.prepare(`
      INSERT INTO cms_articles (
        slug, title, published_date, thumb, excerpt, html_content,
        images_json, tags_json, comments_json, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    (merged.posts || []).forEach((post, index) => {
      const slug = post.slug || `article-${index + 1}`;
      insertArticle.run(
        slug,
        post.title || '',
        post.date || '',
        post.thumb || '',
        post.excerpt || '',
        post.html_content || '',
        JSON.stringify(Array.isArray(post.images) ? post.images : []),
        JSON.stringify(Array.isArray(post.tags) ? post.tags : []),
        JSON.stringify(Array.isArray(post.comments) ? post.comments : []),
        index,
        nowIso
      );
    });

    // Normalized CMS menus table (header navigation, footer links, restaurant foods)
    const upsertMenu = db.prepare(`
      INSERT INTO cms_menus (menu_key, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(menu_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `);
    upsertMenu.run('header', JSON.stringify(merged.header || {}), nowIso);
    upsertMenu.run('footer', JSON.stringify(merged.footer || {}), nowIso);
    upsertMenu.run('foods', JSON.stringify(merged.foods || []), nowIso);

    // Normalized CMS galleries table (photos, instagram, slider, destinations)
    const upsertGallery = db.prepare(`
      INSERT INTO cms_galleries (gallery_key, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(gallery_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `);
    upsertGallery.run('gallery', JSON.stringify(merged.gallery || []), nowIso);
    upsertGallery.run('instagram', JSON.stringify(merged.instagram || []), nowIso);
    upsertGallery.run('slider', JSON.stringify(merged.slider || []), nowIso);
    upsertGallery.run('destinations', JSON.stringify(merged.destinations || []), nowIso);

    // Normalized CMS settings table
    const upsertSetting = db.prepare(`
      INSERT INTO cms_settings (setting_key, payload_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(setting_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `);
    upsertSetting.run('emailTemplates', JSON.stringify(merged.emailTemplates || {}), nowIso);
    upsertSetting.run('festiveConfig', JSON.stringify(merged.festiveConfig || {}), nowIso);
    upsertSetting.run('contact', JSON.stringify(merged.contact || {}), nowIso);
    upsertSetting.run('pricings', JSON.stringify(merged.pricings || []), nowIso);
    upsertSetting.run('faqs', JSON.stringify(merged.faqs || []), nowIso);
    upsertSetting.run('features', JSON.stringify(merged.features || []), nowIso);
    upsertSetting.run('services', JSON.stringify(merged.services || []), nowIso);
    upsertSetting.run('testimonials', JSON.stringify(merged.testimonials || []), nowIso);
    upsertSetting.run('about', JSON.stringify(merged.about || {}), nowIso);

    // Normalized CMS rooms catalog table
    db.prepare('DELETE FROM cms_rooms_catalog').run();
    const insertCatalogRoom = db.prepare(`
      INSERT INTO cms_rooms_catalog (slug, category, sort_order, payload_json, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        category = excluded.category,
        sort_order = excluded.sort_order,
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at
    `);
    const writeCatalogGroup = (category: string, items: Room[]) => {
      items.forEach((room, idx) => {
        const slug = room.slug || `${category}-${idx + 1}`;
        insertCatalogRoom.run(slug, category, idx, JSON.stringify(room), nowIso);
      });
    };
    writeCatalogGroup('rooms', merged.rooms || []);
    writeCatalogGroup('suites', merged.suites || []);
    writeCatalogGroup('presentationRooms', merged.presentationRooms || []);

    // Normalized scheduled festive events & universal promotions table
    db.prepare('DELETE FROM cms_scheduled_experiences').run();
    const insertSched = db.prepare(`
      INSERT INTO cms_scheduled_experiences (
        item_id, item_kind, payload_json, manual_state, priority, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const ev of merged.festiveConfig?.events || []) {
      insertSched.run(
        ev.id,
        'event',
        JSON.stringify(ev),
        ev.manualState || 'draft',
        Number(ev.priority) || 0,
        ev.updatedAt || nowIso
      );
    }
    for (const promo of merged.festiveConfig?.promotions || []) {
      insertSched.run(
        promo.id,
        'promotion',
        JSON.stringify(promo),
        promo.manualState || 'draft',
        Number(promo.priority) || 0,
        promo.updatedAt || nowIso
      );
    }
  });
}

export async function saveCmsSiteContent(
  nextContent: Partial<SiteContent>,
  actorEmail?: string
): Promise<SiteContent> {
  const current = await getCmsSiteContent();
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

  writeFullSiteContentToSqliteSync(merged, actorEmail);
  invalidateCmsCache();
  return structuredClone(merged);
}

export async function resetCmsSiteContent(actorEmail?: string): Promise<SiteContent> {
  const defaults = buildDefaultSiteContent();
  writeFullSiteContentToSqliteSync(defaults, actorEmail);
  invalidateCmsCache();
  return defaults;
}

/**
 * Explicit admin-only action to snapshot current effective CMS content into SQLite.
 * NEVER invoked automatically during startup.
 */
export async function manualSnapshotCmsToSqlite(
  actorEmail?: string
): Promise<{ sectionsWritten: number; articlesCount: number }> {
  const current = await getCmsSiteContent();
  writeFullSiteContentToSqliteSync(current, actorEmail);
  invalidateCmsCache();
  return {
    sectionsWritten: Object.keys(current).length,
    articlesCount: current.posts?.length || 0,
  };
}

export async function getCmsArticlesFromSqlite(): Promise<BlogPost[]> {
  const db = getSqliteDb();
  const rows = db
    .prepare(
      'SELECT slug, title, published_date, thumb, excerpt, html_content, images_json, tags_json, comments_json FROM cms_articles ORDER BY sort_order ASC'
    )
    .all() as Array<{
      slug?: string;
      title?: string;
      published_date?: string;
      thumb?: string;
      excerpt?: string;
      html_content?: string;
      images_json?: string;
      tags_json?: string;
      comments_json?: string;
    }>;

  if (rows.length === 0) {
    const full = await getCmsSiteContent();
    return full.posts || [];
  }

  return rows.map((row) => {
    const images = (() => {
      try {
        return JSON.parse(row.images_json || '[]');
      } catch {
        return [];
      }
    })();
    const tags = (() => {
      try {
        return JSON.parse(row.tags_json || '[]');
      } catch {
        return [];
      }
    })();
    const comments = (() => {
      try {
        return JSON.parse(row.comments_json || '[]');
      } catch {
        return [];
      }
    })();

    return {
      slug: row.slug || '',
      title: row.title || '',
      date: row.published_date || '',
      thumb: row.thumb || '',
      link: `/blog-details/${row.slug || ''}`,
      excerpt: row.excerpt || '',
      html_content: row.html_content || '',
      images: Array.isArray(images) ? images : [],
      comments_number: Array.isArray(comments) ? comments.length : 0,
      comments: Array.isArray(comments) ? comments : [],
      tags: Array.isArray(tags) ? tags : [],
    } as BlogPost;
  });
}

export async function getCmsArticleBySlugFromSqlite(
  slug: string
): Promise<BlogPost | null> {
  const db = getSqliteDb();
  const row = db
    .prepare(
      'SELECT slug, title, published_date, thumb, excerpt, html_content, images_json, tags_json, comments_json FROM cms_articles WHERE slug = ? LIMIT 1'
    )
    .get(slug) as
    | {
        slug?: string;
        title?: string;
        published_date?: string;
        thumb?: string;
        excerpt?: string;
        html_content?: string;
        images_json?: string;
        tags_json?: string;
        comments_json?: string;
      }
    | undefined;

  if (!row) {
    const all = await getCmsArticlesFromSqlite();
    return all.find((p) => p.slug === slug) || null;
  }

  const images = (() => {
    try {
      return JSON.parse(row.images_json || '[]');
    } catch {
      return [];
    }
  })();
  const tags = (() => {
    try {
      return JSON.parse(row.tags_json || '[]');
    } catch {
      return [];
    }
  })();
  const comments = (() => {
    try {
      return JSON.parse(row.comments_json || '[]');
    } catch {
      return [];
    }
  })();

  return {
    slug: row.slug || '',
    title: row.title || '',
    date: row.published_date || '',
    thumb: row.thumb || '',
    link: `/blog-details/${row.slug || ''}`,
    excerpt: row.excerpt || '',
    html_content: row.html_content || '',
    images: Array.isArray(images) ? images : [],
    comments_number: Array.isArray(comments) ? comments.length : 0,
    comments: Array.isArray(comments) ? comments : [],
    tags: Array.isArray(tags) ? tags : [],
  } as BlogPost;
}
