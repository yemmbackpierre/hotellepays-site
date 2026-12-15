export type ScheduledManualState = 'draft' | 'published' | 'archived';

export type ManualOverrideMode = 'auto' | 'force_active' | 'force_inactive';

export type ComputedScheduleStatus =
  | 'draft'
  | 'scheduled'
  | 'active'
  | 'expired'
  | 'archived'
  | 'blocked_manual'
  | 'auto_paused';

export type CelebrationCategory =
  | 'international'
  | 'senegal_religious'
  | 'hotel_tourism'
  | 'custom';

export type EventVisibilityScope =
  | 'all_public'
  | 'home_only'
  | 'rooms_and_pricing'
  | 'exclude_booking';

export type DecorationPresetKey =
  | 'christmas'
  | 'new_year'
  | 'valentine'
  | 'easter'
  | 'womens_day'
  | 'ramadan'
  | 'korite'
  | 'tabaski'
  | 'magal'
  | 'maouloud'
  | 'senegal_cultural'
  | 'tourism_season'
  | 'school_holidays'
  | 'summer_holidays'
  | 'wedding_season'
  | 'special_weekend'
  | 'year_end'
  | 'hotel_special'
  | 'custom';

export type CharacterThemeKey =
  | 'none'
  | 'santa_sleigh'
  | 'new_year_champagne'
  | 'valentine_hearts'
  | 'easter_spring'
  | 'womens_day_floral'
  | 'crescent_lantern_bearer'
  | 'tabaski_ram'
  | 'festive_host'
  | 'wedding_arch'
  | 'sun_umbrella';

export type LightEffectStyle =
  | 'none'
  | 'warm_halo'
  | 'gold_shimmer'
  | 'crescent_glow'
  | 'rose_aura'
  | 'emerald_lantern'
  | 'aurora_subtle';

export type FestiveFontKey =
  | 'default'
  | 'playfair'
  | 'cormorant'
  | 'cinzel'
  | 'marcellus'
  | 'outfit';

export type AnimationSpeed = 'slow' | 'normal' | 'lively';
export type AnimationIntensity = 'subtle' | 'balanced' | 'immersive' | 'normal';
export type VisitorMotionPreference = 'normal' | 'subtle' | 'off';

export interface AnimationControlsConfig {
  floatingParticles: boolean;
  snowflakes: boolean;
  stars: boolean;
  hearts: boolean;
  flowers: boolean;
  lanterns: boolean;
  confetti: boolean;
  animatedCharacters: boolean;
  lightEffects: boolean;
  animatedBanners: boolean;
  sectionAnimations: boolean;
  backgroundDecorations: boolean;
  themedEmojis?: boolean;
  headerDecorations?: boolean;
}

export interface FestiveThemeConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bannerBgColor: string;
  bannerTextColor: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerCtaText: string;
  bannerCtaLink: string;
  bannerImage: string;
  decorationGifUrl?: string;
  fontFamily?: FestiveFontKey;
  headerEmoji?: string;
  headerBadgeText?: string;
  headerThemed?: boolean;
  decorationPreset: DecorationPresetKey;
  characterTheme: CharacterThemeKey;
  lightEffect: LightEffectStyle;
  speed: AnimationSpeed;
  intensity: AnimationIntensity;
  animations: AnimationControlsConfig;
}

export interface SchedulableItemBase {
  id: string;
  slug: string;
  startDate: string; // YYYY-MM-DD in Africa/Dakar
  endDate: string; // YYYY-MM-DD in Africa/Dakar
  startTime: string; // HH:mm in Africa/Dakar
  endTime: string; // HH:mm in Africa/Dakar
  priority: number;
  manualState: ScheduledManualState;
  autoTriggerEnabled?: boolean;
  manualOverride?: ManualOverrideMode;
}

export interface FestiveEventRecord extends SchedulableItemBase {
  name: string;
  description: string;
  category: CelebrationCategory;
  isVariableDate: boolean;
  visibility: EventVisibilityScope;
  theme: FestiveThemeConfig;
  createdAt: string;
  updatedAt: string;
}

export type PromotionKind =
  | 'ad_banner'
  | 'announcement'
  | 'marketing_campaign'
  | 'promo_popup'
  | 'room_discount'
  | 'suite_discount'
  | 'weekend_offer'
  | 'last_minute'
  | 'seasonal_rate'
  | 'long_stay'
  | 'romantic_offer'
  | 'family_offer'
  | 'holiday_offer'
  | 'promo_code'
  | 'special_menu'
  | 'hotel_event'
  | 'welcome_message'
  | 'temp_info'
  | 'news_highlight'
  | 'special_campaign';

export type PromotionCategory = 'publicite' | 'promotion_hoteliere' | 'contenu_evenementiel';

export type PromotionVisibilityScope =
  | 'all_public'
  | 'home_only'
  | 'rooms_and_pricing'
  | 'booking_only'
  | 'menu_only';

export type TargetRoomCategory = 'simple' | 'double' | 'familiale' | 'suite';

export interface PromotionCommercialRule {
  appliesDiscount: boolean;
  discountType: 'percent' | 'fixed_xof';
  discountValue: number;
  promoCode?: string;
  targetRoomTypes: TargetRoomCategory[];
  minNights?: number;
  weekendOnly?: boolean;
  automaticApply?: boolean;
}

export interface PromotionDisplayConditions {
  showBanner: boolean;
  showPopup: boolean;
  minDwellSeconds: number;
  badgeLabel: string;
  ctaText: string;
  ctaLink: string;
  imageUrl: string;
  accentColor: string;
  textColor: string;
}

export interface ScheduledPromotionRecord extends SchedulableItemBase {
  title: string;
  description: string;
  category: PromotionCategory;
  kind: PromotionKind;
  visibility: PromotionVisibilityScope;
  display: PromotionDisplayConditions;
  commercialRule: PromotionCommercialRule;
  createdAt: string;
  updatedAt: string;
}

export interface SchedulingGlobalDefaults {
  defaultVisitorMotion: VisitorMotionPreference;
  disableFestiveOnSensitivePayment: boolean;
}

export interface SchedulingConfigBundle {
  timezone: 'Africa/Dakar';
  events: FestiveEventRecord[];
  promotions: ScheduledPromotionRecord[];
  globalDefaults: SchedulingGlobalDefaults;
  updatedAt?: string;
}

export interface ActiveScheduleEvaluation {
  timezone: 'Africa/Dakar';
  serverNowMs: number;
  dakarIsoNow: string;
  activeEvent: FestiveEventRecord | null;
  activeEvents: FestiveEventRecord[];
  nextEvent: FestiveEventRecord | null;
  activePromotions: ScheduledPromotionRecord[];
  nextTransitionAtMs: number | null;
  globalDefaults: SchedulingGlobalDefaults;
}

export interface AppliedPromotionSummary {
  id: string;
  title: string;
  kind: PromotionKind;
  promoCode?: string;
  discountType: 'percent' | 'fixed_xof';
  discountValue: number;
  discountAmountXof: number;
}
