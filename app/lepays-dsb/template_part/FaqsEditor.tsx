import React from 'react';
import type { SiteContent, FAQ } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass } from './utils';
import { Plus, Trash2 } from 'lucide-react';

interface FaqsEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
}

export default function FaqsEditor({ content, updateContent }: FaqsEditorProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Foire aux questions (FAQ)</h2>
        <button
          type="button"
          onClick={() =>
            updateContent('faqs', [
              ...content.faqs,
              { question: 'Nouvelle question ?', answer: 'Votre réponse.' },
            ])
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#A67628] hover:bg-[#8E631E] text-white font-semibold px-3.5 py-2 text-xs border-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une question</span>
        </button>
      </div>
      {content.faqs.map((faq: FAQ, idx: number) => (
        <div key={idx} className={cardClass}>
          <div className="flex items-center justify-between pb-2 border-b border-[#E7E0D5]">
            <span className="text-sm font-semibold text-[#A67628]">Question #{idx + 1}</span>
            <button
              type="button"
              onClick={() =>
                updateContent(
                  'faqs',
                  content.faqs.filter((_, i) => i !== idx)
                )
              }
              className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 cursor-pointer transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
          <div>
            <label className={labelClass}>Question</label>
            <input
              type="text"
              value={faq.question}
              onChange={(e) => {
                const next = [...content.faqs];
                next[idx] = { ...faq, question: e.target.value };
                updateContent('faqs', next);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Réponse</label>
            <textarea
              rows={3}
              value={faq.answer}
              onChange={(e) => {
                const next = [...content.faqs];
                next[idx] = { ...faq, answer: e.target.value };
                updateContent('faqs', next);
              }}
              className={inputClass}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
