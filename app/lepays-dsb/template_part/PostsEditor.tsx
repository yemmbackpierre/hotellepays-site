import React from 'react';
import type { SiteContent, BlogPost } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface PostsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function PostsEditor({ content, updateContent, openMediaPicker, notify }: PostsEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Articles du Blog</h2>
        <button
          type="button"
          onClick={() => {
            const slug = `article-${Date.now()}`;
            updateContent('posts', [
              ...content.posts,
              {
                title: 'Nouvel article',
                slug,
                date: '2026-04-01',
                thumb: '/assets/images/blog/blog-thumb1.jpg',
                link: `/blog-details/${slug}`,
                excerpt: "Résumé de l'article.",
                html_content: '<article><p>Contenu de votre article.</p></article>',
                images: ['/assets/images/blog/blog-thumb1.jpg'],
                comments: [],
                tags: [],
                comments_number: 0,
              },
            ]);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvel article</span>
        </button>
      </div>
      {content.posts.map((post: BlogPost, idx: number) => (
        <div key={`${post.slug}-${idx}`} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">{post.title}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'posts',
                  content.posts.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className={labelClass}>Titre</label>
              <input
                type="text"
                value={post.title}
                onChange={(e) => {
                  const next = [...content.posts];
                  next[idx] = { ...post, title: e.target.value };
                  updateContent('posts', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Date</label>
              <input
                type="text"
                value={post.date}
                onChange={(e) => {
                  const next = [...content.posts];
                  next[idx] = { ...post, date: e.target.value };
                  updateContent('posts', next);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Slug</label>
              <input
                type="text"
                value={post.slug}
                onChange={(e) => {
                  const next = [...content.posts];
                  next[idx] = {
                    ...post,
                    slug: e.target.value,
                    link: `/blog-details/${e.target.value}`,
                  };
                  updateContent('posts', next);
                }}
                className={inputClass}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelClass}>Lien</label>
              <input
                type="text"
                value={post.link}
                onChange={(e) => {
                  const next = [...content.posts];
                  next[idx] = { ...post, link: e.target.value };
                  updateContent('posts', next);
                }}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Extrait</label>
            <textarea
              rows={2}
              value={post.excerpt}
              onChange={(e) => {
                const next = [...content.posts];
                next[idx] = { ...post, excerpt: e.target.value };
                updateContent('posts', next);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Contenu HTML</label>
            <textarea
              rows={6}
              value={post.html_content}
              onChange={(e) => {
                const next = [...content.posts];
                next[idx] = { ...post, html_content: e.target.value };
                updateContent('posts', next);
              }}
              className={inputClass}
            />
          </div>
          <ImageField
            label="Image de couverture"
            value={post.thumb}
            onChange={(url) => {
              const next = [...content.posts];
              next[idx] = { ...post, thumb: url };
              updateContent('posts', next);
            }}
            onOpenPicker={openMediaPicker}
            onNotify={notify}
          />
        </div>
      ))}
    </div>
  );
}
