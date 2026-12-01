import React from 'react';
import type { SiteContent } from '@/app/lib/siteContent';
import { cardClass, inputClass, labelClass, ImageField } from './utils';

interface FooterEditorProps {
  content: SiteContent;
  updateContent: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
  notify: (type: 'success' | 'error', msg: string) => void;
}

export default function FooterEditor({ content, updateContent, openMediaPicker, notify }: FooterEditorProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-[#1F1A17] m-0">Pied de page (Footer)</h2>
      <div className={cardClass}>
        <ImageField
          label="Logo Footer"
          value={content.footer.logo}
          onChange={(url) => updateContent('footer', { ...content.footer, logo: url })}
          onOpenPicker={openMediaPicker}
          onNotify={notify}
        />
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            rows={3}
            value={content.footer.description}
            onChange={(e) =>
              updateContent('footer', { ...content.footer, description: e.target.value })
            }
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Téléphone</label>
            <input
              type="text"
              value={content.footer.contact.phone}
              onChange={(e) =>
                updateContent('footer', {
                  ...content.footer,
                  contact: { ...content.footer.contact, phone: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Numéro WhatsApp (sans +)</label>
            <input
              type="text"
              value={content.footer.contact.whatsapp}
              onChange={(e) =>
                updateContent('footer', {
                  ...content.footer,
                  contact: { ...content.footer.contact, whatsapp: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Email</label>
            <input
              type="text"
              value={content.footer.contact.email}
              onChange={(e) =>
                updateContent('footer', {
                  ...content.footer,
                  contact: { ...content.footer.contact, email: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Adresse</label>
            <input
              type="text"
              value={content.footer.contact.address}
              onChange={(e) =>
                updateContent('footer', {
                  ...content.footer,
                  contact: { ...content.footer.contact, address: e.target.value },
                })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Copyright</label>
            <input
              type="text"
              value={content.footer.copyright}
              onChange={(e) =>
                updateContent('footer', { ...content.footer, copyright: e.target.value })
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Crédit / Créé par</label>
            <input
              type="text"
              value={content.footer.createdBy}
              onChange={(e) =>
                updateContent('footer', { ...content.footer, createdBy: e.target.value })
              }
              className={inputClass}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
