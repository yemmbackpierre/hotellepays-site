import type {
  AboutData,
  BlogPost,
  ContactData,
  ExploreItem,
  FAQ,
  Feature,
  HeaderDataItem,
  InstagramItem,
  Pricing,
  Room,
  Service,
  Testimonial,
} from '@/app/types/hotelData';
import type { EmailTemplatesConfig } from '@/app/lib/emailTemplates';
import type { SchedulingConfigBundle } from '@/app/types/events';
import { footerData as defaultFooterData } from '@/app/types/hotelData';
import { isFirebaseBackendActive } from '@/app/lib/backendConfig.server';
import {
  buildDefaultSiteContent,
  getCmsSiteContent,
  resetCmsSiteContent,
  saveCmsSiteContent,
} from '@/app/lib/cmsStore.server';
import {
  getFirestoreSiteContent,
  resetFirestoreSiteContent,
  saveFirestoreSiteContent,
} from '@/app/lib/firestoreContent.server';

export type {
  AboutData,
  BlogPost,
  ContactData,
  ExploreItem,
  FAQ,
  Feature,
  HeaderDataItem,
  InstagramItem,
  Pricing,
  Room,
  Service,
  Testimonial,
};

export type SliderItem = {
  title: string;
  description: string;
  image: string;
  buttonText: string;
  buttonLink: string;
  videoLink?: string;
};

export type FooterDataType = typeof defaultFooterData;

export interface SiteContent {
  header: HeaderDataItem;
  slider: SliderItem[];
  about: AboutData;
  features: Feature[];
  gallery: string[];
  presentationRooms: Room[];
  rooms: Room[];
  suites: Room[];
  foods: ExploreItem[];
  destinations: ExploreItem[];
  testimonials: Testimonial[];
  posts: BlogPost[];
  instagram: InstagramItem[];
  services: Service[];
  pricings: Pricing[];
  faqs: FAQ[];
  contact: ContactData;
  footer: FooterDataType;
  emailTemplates: EmailTemplatesConfig;
  festiveConfig: SchedulingConfigBundle;
}

export function getDefaultSiteContent(): SiteContent {
  return buildDefaultSiteContent();
}

export async function getSiteContent(): Promise<SiteContent> {
  if (isFirebaseBackendActive()) {
    return getFirestoreSiteContent();
  }
  return getCmsSiteContent();
}

export async function saveSiteContent(
  nextContent: Partial<SiteContent>,
  actorEmail?: string
): Promise<SiteContent> {
  if (isFirebaseBackendActive()) {
    return saveFirestoreSiteContent(nextContent);
  }
  return saveCmsSiteContent(nextContent, actorEmail);
}

export async function resetSiteContent(actorEmail?: string): Promise<SiteContent> {
  if (isFirebaseBackendActive()) {
    return resetFirestoreSiteContent();
  }
  return resetCmsSiteContent(actorEmail);
}
