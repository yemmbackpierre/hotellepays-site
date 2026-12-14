import { BlogPost } from '../types/hotelData';
import { fallback } from './fallback.service';
import * as firestoreService from './firestoreService';
import { mapFirestorePost } from './mappers';
import { isFirebaseBackendActive } from '../lib/backendConfig.server';
import {
  getCmsArticleBySlugFromSqlite,
  getCmsArticlesFromSqlite,
} from '../lib/cmsStore.server';

export const postsService = {
  getAllPosts: async (): Promise<BlogPost[]> => {
    // 1) Alternative Firebase mode
    if (isFirebaseBackendActive()) {
      try {
        const docs = await firestoreService.getAllPosts();
        if (docs && docs.length > 0) {
          return docs.map((d) => mapFirestorePost(d));
        }
      } catch (err) {
        console.warn('postsService.getAllPosts firestore error:', err);
      }
      return fallback.getPosts();
    }

    // 2) Default mode: independent SQLite CMS articles (with safe legacy/default fallback)
    try {
      const posts = await getCmsArticlesFromSqlite();
      if (posts && posts.length > 0) {
        return posts;
      }
    } catch (err) {
      console.warn('postsService.getAllPosts sqlite error:', err);
    }

    return fallback.getPosts();
  },

  getPostBySlug: async (slug: string): Promise<BlogPost | null> => {
    const cleanSlug = (slug || '').trim();
    if (!cleanSlug) return null;

    if (isFirebaseBackendActive()) {
      try {
        const doc = await firestoreService.getPostBySlug(cleanSlug);
        if (doc) {
          return mapFirestorePost(doc) as BlogPost;
        }
      } catch (err) {
        console.warn('postsService.getPostBySlug firestore error:', err);
      }
      const posts = await fallback.getPosts();
      return posts.find((p) => p.slug === cleanSlug) || null;
    }

    try {
      const post = await getCmsArticleBySlugFromSqlite(cleanSlug);
      if (post) return post;
    } catch (err) {
      console.warn('postsService.getPostBySlug sqlite error:', err);
    }

    const posts = await fallback.getPosts();
    return posts.find((p) => p.slug === cleanSlug) || null;
  },
};
