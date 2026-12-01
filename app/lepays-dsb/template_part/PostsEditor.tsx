import React, { useState } from 'react';
import type { SiteContent, BlogPost } from '@/app/lib/siteContent';
import { inputClass, labelClass, ImageField } from './utils';
import {
  Plus,
  Trash2,
  Newspaper,
  ChevronRight,
  Calendar,
  Link2,
  Tag,
  Image as ImageIcon,
} from 'lucide-react';

interface PostsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function PostsEditor({
  content,
  updateContent,
  openMediaPicker,
  notify,
}: PostsEditorProps) {
  const posts = content.posts || [];
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [tagDrafts, setTagDrafts] = useState<Record<number, string>>({});

  const handleCreatePost = () => {
    const slug = `article-${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);
    const nextPosts: BlogPost[] = [
      ...posts,
      {
        title: 'Nouvel article',
        slug,
        date: today,
        thumb: '/assets/images/blog/blog-thumb1.jpg',
        link: `/blog-details/${slug}`,
        excerpt: "Résumé de l'article.",
        html_content: '<article><p>Contenu de votre article.</p></article>',
        images: ['/assets/images/blog/blog-thumb1.jpg'],
        comments: [],
        tags: [],
        comments_number: 0,
      },
    ];
    updateContent('posts', nextPosts);
    setExpandedIndex(nextPosts.length - 1);
  };

  const handleRemovePost = (idx: number) => {
    const nextPosts = posts.filter((_, i) => i !== idx);
    updateContent('posts', nextPosts);
    if (expandedIndex === idx) {
      setExpandedIndex(nextPosts.length > 0 ? Math.max(0, idx - 1) : null);
    } else if (expandedIndex !== null && expandedIndex > idx) {
      setExpandedIndex(expandedIndex - 1);
    }
  };

  const handleAddTag = (idx: number) => {
    const raw = (tagDrafts[idx] || '').trim();
    if (!raw) return;
    const post = posts[idx];
    const currentTags = post.tags || [];
    if (!currentTags.includes(raw)) {
      const next = [...posts];
      next[idx] = { ...post, tags: [...currentTags, raw] };
      updateContent('posts', next);
    }
    setTagDrafts((prev) => ({ ...prev, [idx]: '' }));
  };

  const handleRemoveTag = (postIdx: number, tagIdx: number) => {
    const post = posts[postIdx];
    const next = [...posts];
    next[postIdx] = {
      ...post,
      tags: (post.tags || []).filter((_, i) => i !== tagIdx),
    };
    updateContent('posts', next);
  };

  return (
    <div className="space-y-6">
      {/* Barre supérieure */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#9A6B1E]/10 text-[#9A6B1E] flex items-center justify-center shrink-0">
            <Newspaper className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 m-0">Articles du Blog</h3>
            <p className="text-xs text-gray-500 m-0">
              {posts.length} {posts.length > 1 ? 'articles publiés ou brouillons' : 'article'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCreatePost}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#9A6B1E] hover:bg-[#825917] text-white text-xs font-semibold border-0 cursor-pointer transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvel article</span>
        </button>
      </div>

      {/* État vide */}
      {posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-10 px-4 text-center space-y-2">
          <p className="text-xs font-medium text-gray-700 m-0">
            Aucun article de blog pour le moment.
          </p>
          <p className="text-xs text-gray-500 m-0">
            Cliquez sur « Nouvel article » pour rédiger une actualité ou un guide.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post: BlogPost, idx: number) => {
            const isExpanded = expandedIndex === idx;
            const tags = post.tags || [];

            return (
              <div
                key={`${post.slug}-${idx}`}
                className="rounded-xl border border-gray-200 bg-gray-50/70 overflow-hidden transition-colors"
              >
                {/* En-tête de l'article */}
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
                      {post.title?.trim() || 'Article sans titre'}
                    </span>
                    {post.date && (
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs text-gray-500 shrink-0">
                        <Calendar className="w-3 h-3 text-gray-400" />
                        <span>{post.date}</span>
                      </span>
                    )}
                    {post.slug && (
                      <span className="hidden md:inline-block text-[11px] font-mono text-gray-400 truncate">
                        /{post.slug}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemovePost(idx)}
                    aria-label="Supprimer l'article"
                    title="Supprimer"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-500 cursor-pointer transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Contenu de l'article */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5 bg-gray-50/50">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      <div className="md:col-span-8">
                        <label className={labelClass}>Titre de l&apos;article</label>
                        <input
                          type="text"
                          value={post.title}
                          onChange={(e) => {
                            const next = [...posts];
                            next[idx] = { ...post, title: e.target.value };
                            updateContent('posts', next);
                          }}
                          placeholder="Titre de l'article"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label className={labelClass}>Date de publication</label>
                        <input
                          type="text"
                          value={post.date}
                          onChange={(e) => {
                            const next = [...posts];
                            next[idx] = { ...post, date: e.target.value };
                            updateContent('posts', next);
                          }}
                          placeholder="YYYY-MM-DD"
                          className={`${inputClass} bg-white`}
                        />
                      </div>

                      <div className="md:col-span-5">
                        <label className={labelClass}>Slug (identifiant URL)</label>
                        <input
                          type="text"
                          value={post.slug}
                          onChange={(e) => {
                            const next = [...posts];
                            next[idx] = {
                              ...post,
                              slug: e.target.value,
                              link: `/blog-details/${e.target.value}`,
                            };
                            updateContent('posts', next);
                          }}
                          placeholder="mon-article"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>

                      <div className="md:col-span-7">
                        <label className={labelClass}>
                          <span className="inline-flex items-center gap-1">
                            <Link2 className="w-3.5 h-3.5 text-gray-400" />
                            <span>Lien complet</span>
                          </span>
                        </label>
                        <input
                          type="text"
                          value={post.link}
                          onChange={(e) => {
                            const next = [...posts];
                            next[idx] = { ...post, link: e.target.value };
                            updateContent('posts', next);
                          }}
                          placeholder="/blog-details/mon-article"
                          className={`${inputClass} bg-white font-mono text-xs`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={labelClass}>Extrait / Chapeau</label>
                      <textarea
                        rows={2}
                        value={post.excerpt}
                        onChange={(e) => {
                          const next = [...posts];
                          next[idx] = { ...post, excerpt: e.target.value };
                          updateContent('posts', next);
                        }}
                        placeholder="Court résumé affiché dans les listes d'articles..."
                        className={`${inputClass} bg-white`}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className={`${labelClass} mb-0`}>Contenu HTML</label>
                        <span className="text-[11px] text-gray-400">Balises HTML autorisées</span>
                      </div>
                      <textarea
                        rows={6}
                        value={post.html_content}
                        onChange={(e) => {
                          const next = [...posts];
                          next[idx] = { ...post, html_content: e.target.value };
                          updateContent('posts', next);
                        }}
                        className={`${inputClass} bg-white font-mono text-xs leading-relaxed`}
                      />
                    </div>

                    {/* Tags */}
                    <div className="pt-4 border-t border-gray-200/80 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <Tag className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Mots-clés / Tags ({tags.length})</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {tags.map((tag, tagIdx) => (
                          <span
                            key={`${tag}-${tagIdx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-gray-200 text-xs text-gray-700"
                          >
                            <span>{tag}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(idx, tagIdx)}
                              aria-label={`Supprimer le tag ${tag}`}
                              className="text-gray-400 hover:text-red-600 bg-transparent border-0 p-0 cursor-pointer leading-none text-xs"
                            >
                              ×
                            </button>
                          </span>
                        ))}

                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={tagDrafts[idx] || ''}
                            onChange={(e) =>
                              setTagDrafts((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddTag(idx);
                              }
                            }}
                            placeholder="Nouveau tag..."
                            className="h-8 px-2.5 rounded-lg bg-white border border-gray-200 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-[#9A6B1E]"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddTag(idx)}
                            className="h-8 px-2.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer transition-colors"
                          >
                            Ajouter
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Image de couverture */}
                    <div className="pt-4 border-t border-gray-200/80 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                        <ImageIcon className="w-3.5 h-3.5 text-[#9A6B1E]" />
                        <span>Visuel de couverture</span>
                      </div>
                      <ImageField
                        label="Image de couverture"
                        value={post.thumb}
                        onChange={(url) => {
                          const next = [...posts];
                          next[idx] = { ...post, thumb: url };
                          updateContent('posts', next);
                        }}
                        onOpenPicker={openMediaPicker}
                        onNotify={notify}
                      />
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