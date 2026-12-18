import { z } from "zod";

export const WebsiteNavItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(40),
  href: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
});

export const WebsiteSectionItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().max(120).default(""),
  description: z.string().trim().max(500).default(""),
  badge: z.string().trim().max(40).default(""),
  icon: z.string().trim().max(30).default("sparkles"),
  imageUrl: z.string().trim().max(300).default(""),
});

export const WebsiteSectionTypeSchema = z.enum([
  "hero",
  "featured_categories",
  "signature_dishes",
  "truck_status",
  "menu_highlights",
  "combos_offers",
  "nutrition_stats",
  "testimonials",
  "referral_banner",
  "faq",
  "rich_text",
  "cta_banner",
]);

export const WebsiteSectionSchema = z.object({
  id: z.string().min(1),
  type: WebsiteSectionTypeSchema,
  enabled: z.boolean().default(true),
  eyebrow: z.string().trim().max(80).default(""),
  title: z.string().trim().max(160).default(""),
  subtitle: z.string().trim().max(360).default(""),
  body: z.string().trim().max(2500).default(""),
  ctaLabel: z.string().trim().max(50).default(""),
  ctaHref: z.string().trim().max(140).default(""),
  secondaryCtaLabel: z.string().trim().max(50).default(""),
  secondaryCtaHref: z.string().trim().max(140).default(""),
  imageUrl: z.string().trim().max(300).default(""),
  bgColor: z.string().trim().max(20).default(""),
  items: z.array(WebsiteSectionItemSchema).default([]),
});

export const CustomWebsitePageSchema = z.object({
  id: z.string().min(1),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and hyphens only")
    .min(2)
    .max(50),
  title: z.string().trim().min(1).max(100),
  seoDescription: z.string().trim().max(200).default(""),
  isPublished: z.boolean().default(true),
  showInNav: z.boolean().default(true),
  sections: z.array(WebsiteSectionSchema).default([]),
});

export const OfflineTemplateSchema = z.enum([
  "something_cooking",
  "coming_soon",
  "kitchen_upgrade",
  "sold_out_today",
]);

export const OfflineModeSchema = z.object({
  isLive: z.boolean().default(true),
  template: OfflineTemplateSchema.default("something_cooking"),
  badgeText: z.string().trim().max(60).default("Something's Cooking"),
  headline: z.string().trim().max(140).default("Something Delicious is Cooking!"),
  subtitle: z.string().trim().max(320).default("We're prepping fresh flavors behind the scenes. Check back soon for our live menu and online ordering."),
  reopenTimeText: z.string().trim().max(100).default("Opening Soon"),
  footerNote: z.string().trim().max(180).default("Freshly prepared daily · Follow us for live updates"),
  showSocialLinks: z.boolean().default(true),
  showPhoneButton: z.boolean().default(true),
});

export type OfflineTemplate = z.infer<typeof OfflineTemplateSchema>;
export type OfflineModeConfig = z.infer<typeof OfflineModeSchema>;

export const OFFLINE_TEMPLATES: Record<
  OfflineTemplate,
  { label: string; badgeText: string; headline: string; subtitle: string; reopenTimeText: string; footerNote: string }
> = {
  something_cooking: {
    label: "Something is Cooking",
    badgeText: "Fire's On · Prepping Fresh",
    headline: "Something Delicious is Cooking!",
    subtitle: "We're firing up the grill and prepping something special. Online ordering will be live shortly!",
    reopenTimeText: "Back Live Soon",
    footerNote: "Freshly grilled daily · Stay tuned for today's menu drop",
  },
  coming_soon: {
    label: "Something New is Coming",
    badgeText: "New Menu Drop",
    headline: "Something New is Coming Soon",
    subtitle: "We're crafting an all-new menu experience with fresh bowls, combos, and rewards. Stay tuned!",
    reopenTimeText: "Launching Very Soon",
    footerNote: "Follow us for sneak peeks and launch-day offers",
  },
  kitchen_upgrade: {
    label: "Kitchen Break / Maintenance",
    badgeText: "Quick Kitchen Break",
    headline: "Refreshing the Kitchen",
    subtitle: "We're taking a short pause to restock and prep fresh ingredients. We'll be right back!",
    reopenTimeText: "Reopening Shortly",
    footerNote: "Thank you for your patience — good food takes fresh prep",
  },
  sold_out_today: {
    label: "Sold Out for Today",
    badgeText: "Sold Out · Thank You!",
    headline: "We Sold Out for Today!",
    subtitle: "Thank you for the amazing love today! We're prepping fresh batches for our next service.",
    reopenTimeText: "See You Tomorrow",
    footerNote: "Pre-order early tomorrow so you don't miss your favorite bowl",
  },
};

export const HeroSlideSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean().default(true),
  eyebrow: z.string().trim().max(60).default(""),
  title: z.string().trim().max(120).default(""),
  subtitle: z.string().trim().max(260).default(""),
  ctaLabel: z.string().trim().max(40).default("Order Now"),
  ctaHref: z.string().trim().max(160).default("/onlineorders/order"),
  bannerHref: z.string().trim().max(160).default("/onlineorders/order"),
  imageUrl: z.string().trim().max(300).default(""),
  mobileImageUrl: z.string().trim().max(300).default(""),
  bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1B1917"),
  startsAt: z.string().trim().max(40).default(""),
  endsAt: z.string().trim().max(40).default(""),
});

export type HeroSlide = z.infer<typeof HeroSlideSchema>;

export const CartMilestoneSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(80),
  thresholdPaise: z.number().int().min(0).max(500000),
  rewardType: z.enum(["free_delivery", "percent_discount", "flat_discount", "free_gift"]).default("free_delivery"),
  rewardValue: z.number().int().min(0).max(500000).default(0),
  giftName: z.string().trim().max(80).default(""),
  giftProductIds: z.array(z.string()).max(20).default([]),
  badgeLabel: z.string().trim().max(40).default(""),
  rewardText: z.string().trim().max(140).default(""),
});

export type CartMilestone = z.infer<typeof CartMilestoneSchema>;

export const DeliveryAreaSchema = z.object({
  id: z.string().min(1),
  areaName: z.string().trim().min(1).max(80),
  pincodes: z.string().trim().max(200).default(""),
  deliveryFeePaise: z.number().int().min(0).max(100000).default(0),
  freeAbovePaise: z.number().int().min(0).max(500000).nullable().default(null),
  enabled: z.boolean().default(true),
});

export type DeliveryArea = z.infer<typeof DeliveryAreaSchema>;

export const PincodeRequestSchema = z.object({
  id: z.string().min(1),
  pincode: z.string().trim().min(4).max(12),
  areaName: z.string().trim().max(80).default(""),
  phone: z.string().trim().max(20).default(""),
  requestedAt: z.string().trim().max(40).default(""),
});

export type PincodeRequest = z.infer<typeof PincodeRequestSchema>;

export const PunchRewardItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["free_gift", "points", "coupon"]).default("free_gift"),
  label: z.string().trim().min(1).max(120),
  productId: z.string().trim().max(80).optional(),
  points: z.number().int().min(0).max(100_000).optional(),
  couponCode: z.string().trim().max(40).optional(),
});

export type PunchRewardItem = z.infer<typeof PunchRewardItemSchema>;

export const FestiveDealTileSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().max(48).default(""),
  subtitle: z.string().trim().max(60).default(""),
  badge: z.string().trim().max(24).default(""),
  href: z.string().trim().max(180).default("/onlineorders/order"),
});

export type FestiveDealTile = z.infer<typeof FestiveDealTileSchema>;

export const FESTIVE_MODE_PRESETS = {
  none: {
    label: "Standard (Off)",
    badgeText: "",
    headline: "",
    bgGradient: "",
    accentHex: "#F36A18",
    pillTextHex: "#FFFFFF",
    emoji: "",
    effect: "none" as const,
  },
  ramadan: {
    label: "Ramadan",
    badgeText: "RAMADAN KAREEM",
    headline: "Iftar Charcoal Platters & Family Sharing Boxes",
    bgGradient: "linear-gradient(135deg, #042F2E 0%, #0A4A46 55%, #115E59 100%)",
    accentHex: "#FCD34D",
    pillTextHex: "#042F2E",
    emoji: "🌙",
    effect: "lanterns" as const,
  },
  eid_ul_fitr: {
    label: "Eid-ul-Fitr",
    badgeText: "EID MUBARAK",
    headline: "Celebrate Eid With Royal Charcoal Feast Boxes",
    bgGradient: "linear-gradient(135deg, #063829 0%, #0F5132 55%, #166534 100%)",
    accentHex: "#FACC15",
    pillTextHex: "#063829",
    emoji: "✨",
    effect: "lanterns" as const,
  },
  eid_ul_adha: {
    label: "Eid-ul-Adha",
    badgeText: "EID-UL-ADHA SPECIALS",
    headline: "Smoky Seekh, Whole Chicken & Festive Grill Platters",
    bgGradient: "linear-gradient(135deg, #1E293B 0%, #0F3D3E 55%, #115E59 100%)",
    accentHex: "#F59E0B",
    pillTextHex: "#1E293B",
    emoji: "🌙",
    effect: "lanterns" as const,
  },
  independence_day: {
    label: "Independence Day",
    badgeText: "15 AUG SPECIALS",
    headline: "Tricolor Feast Deals & Freedom Combo Boxes",
    bgGradient: "linear-gradient(135deg, #1E293B 0%, #172554 55%, #14532D 100%)",
    accentHex: "#FB923C",
    pillTextHex: "#FFFFFF",
    emoji: "🇮🇳",
    effect: "confetti" as const,
  },
  republic_day: {
    label: "Republic Day",
    badgeText: "26 JAN CELEBRATION",
    headline: "Republic Day Charcoal Specials & Combo Savings",
    bgGradient: "linear-gradient(135deg, #0F172A 0%, #1E3A8A 55%, #14532D 100%)",
    accentHex: "#F97316",
    pillTextHex: "#FFFFFF",
    emoji: "🇮🇳",
    effect: "confetti" as const,
  },
  diwali: {
    label: "Diwali",
    badgeText: "SHUBH DIWALI",
    headline: "Light Up Dinner with Signature Charcoal Boxes",
    bgGradient: "linear-gradient(135deg, #3B071E 0%, #5B0F2E 55%, #781D3A 100%)",
    accentHex: "#FBBF24",
    pillTextHex: "#3B071E",
    emoji: "🪔",
    effect: "diyas" as const,
  },
  dussehra: {
    label: "Dussehra",
    badgeText: "HAPPY DUSSEHRA",
    headline: "Grand Festive Grill Combos & Family Platters",
    bgGradient: "linear-gradient(135deg, #450A0A 0%, #7F1D1D 55%, #991B1B 100%)",
    accentHex: "#FBBF24",
    pillTextHex: "#450A0A",
    emoji: "🏹",
    effect: "embers" as const,
  },
  ganesh_chaturthi: {
    label: "Ganesh Chaturthi",
    badgeText: "FESTIVE SPECIALS",
    headline: "Celebrate Together With Veg & Charcoal Delights",
    bgGradient: "linear-gradient(135deg, #431407 0%, #7C2D12 55%, #9A3412 100%)",
    accentHex: "#FDE047",
    pillTextHex: "#431407",
    emoji: "🙏",
    effect: "diyas" as const,
  },
  christmas: {
    label: "Christmas",
    badgeText: "'TIS THE SEASON",
    headline: "Merriest Charcoal Feast & Holiday Combos",
    bgGradient: "linear-gradient(135deg, #07331E 0%, #0D4B2B 55%, #165B33 100%)",
    accentHex: "#F5B700",
    pillTextHex: "#07331E",
    emoji: "🎄",
    effect: "snow" as const,
  },
  new_year: {
    label: "New Year",
    badgeText: "NEW YEAR SPECIALS",
    headline: "Ring In The New Year With Hot Grill Combos",
    bgGradient: "linear-gradient(135deg, #111033 0%, #1E1B4B 55%, #312E81 100%)",
    accentHex: "#FBBF24",
    pillTextHex: "#111033",
    emoji: "✨",
    effect: "confetti" as const,
  },
  sankranti: {
    label: "Sankranti",
    badgeText: "HAPPY SANKRANTI",
    headline: "Fly High With Festive Combos & Crispy Fries",
    bgGradient: "linear-gradient(135deg, #0C4A6E 0%, #0369A1 55%, #0284C7 100%)",
    accentHex: "#FACC15",
    pillTextHex: "#0C4A6E",
    emoji: "🪁",
    effect: "confetti" as const,
  },
  holi: {
    label: "Holi",
    badgeText: "HAPPY HOLI",
    headline: "Vibrant Flavours, Loaded Fries & Festive Combos",
    bgGradient: "linear-gradient(135deg, #4A044E 0%, #86198F 55%, #BE185D 100%)",
    accentHex: "#FDE047",
    pillTextHex: "#4A044E",
    emoji: "🎨",
    effect: "confetti" as const,
  },
  valentines_day: {
    label: "Valentine's Day",
    badgeText: "SHARE THE LOVE",
    headline: "Duo Charcoal Boxes Made For Two",
    bgGradient: "linear-gradient(135deg, #4C0519 0%, #881337 55%, #9F1239 100%)",
    accentHex: "#FDA4AF",
    pillTextHex: "#4C0519",
    emoji: "❤️",
    effect: "embers" as const,
  },
  friendship_day: {
    label: "Friendship Day",
    badgeText: "SQUAD FEAST",
    headline: "Share Loaded Fries & Charcoal Wraps With Friends",
    bgGradient: "linear-gradient(135deg, #1E1B4B 0%, #3730A3 55%, #4338CA 100%)",
    accentHex: "#FBBF24",
    pillTextHex: "#1E1B4B",
    emoji: "🤝",
    effect: "confetti" as const,
  },
  mothers_day: {
    label: "Mother's Day",
    badgeText: "CELEBRATING MOM",
    headline: "Treat Mom To Her Favourite Charcoal Delights",
    bgGradient: "linear-gradient(135deg, #3B0764 0%, #6B21A8 55%, #7E22CE 100%)",
    accentHex: "#F9A8D4",
    pillTextHex: "#3B0764",
    emoji: "💐",
    effect: "embers" as const,
  },
  fathers_day: {
    label: "Father's Day",
    badgeText: "GRILL FOR DAD",
    headline: "Bold Charcoal Tikka & Full Barbeque For Dad",
    bgGradient: "linear-gradient(135deg, #1C1917 0%, #292524 55%, #44403C 100%)",
    accentHex: "#F36A18",
    pillTextHex: "#FFFFFF",
    emoji: "🔥",
    effect: "embers" as const,
  },
  eid: {
    label: "Eid & Ramadan",
    badgeText: "EID MUBARAK FEAST",
    headline: "Royal Charcoal Platters & Family Boxes",
    bgGradient: "linear-gradient(135deg, #042F2E 0%, #0B4F4A 55%, #115E59 100%)",
    accentHex: "#FCD34D",
    pillTextHex: "#042F2E",
    emoji: "🌙",
    effect: "lanterns" as const,
  },
  match_night: {
    label: "Match Night / Cricket",
    badgeText: "MATCH DAY COMBOS",
    headline: "Loaded Fries, Wings & Game-Night Boxes",
    bgGradient: "linear-gradient(135deg, #0A1833 0%, #132C5C 55%, #1D4ED8 100%)",
    accentHex: "#FB923C",
    pillTextHex: "#0A1833",
    emoji: "🏏",
    effect: "embers" as const,
  },
} as const;

export type FestiveMode = keyof typeof FESTIVE_MODE_PRESETS;

export const FestiveCampaignSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  theme: z.string().default("diwali"),
  status: z.enum(["draft", "published"]).default("published"),
  priority: z.number().int().min(1).max(100).default(10),
  badgeText: z.string().trim().max(40).default(""),
  headline: z.string().trim().max(120).default(""),
  subtitle: z.string().trim().max(180).default(""),
  mediaUrl: z.string().trim().max(400).default(""),
  mediaType: z.enum(["none", "image", "gif", "video"]).default("none"),
  placement: z.enum(["banner", "hero", "floating", "all"]).default("all"),
  startsAt: z.string().trim().max(40).default(""),
  endsAt: z.string().trim().max(40).default(""),
  deals: z.array(FestiveDealTileSchema).max(4).default([]),
});

export type FestiveCampaign = z.infer<typeof FestiveCampaignSchema>;

export const FestiveSettingsSchema = z.object({
  globalEnabled: z.boolean().default(true),
  enableParticles: z.boolean().default(true),
  reduceAnimations: z.boolean().default(false),
  activeCampaignId: z.string().nullable().default(null),
  campaigns: z.array(FestiveCampaignSchema).max(40).default([]),
});

export type FestiveSettings = z.infer<typeof FestiveSettingsSchema>;

export const CustomLinkSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().max(60).default(""),
  url: z.string().trim().max(300).default(""),
  group: z.enum(["social", "footer"]).default("social"),
});

export type CustomLink = z.infer<typeof CustomLinkSchema>;

export const WebsiteConfigSchema = z.object({
  offlineMode: OfflineModeSchema.default({
    isLive: true,
    template: "something_cooking",
    badgeText: "Fire's On · Prepping Fresh",
    headline: "Something Delicious is Cooking!",
    subtitle: "We're firing up the grill and prepping something special. Online ordering will be live shortly!",
    reopenTimeText: "Back Live Soon",
    footerNote: "Freshly grilled daily · Stay tuned for today's menu drop",
    showSocialLinks: true,
    showPhoneButton: true,
  }),
  brand: z.object({
    layoutTemplate: z.enum(["ash_flames", "midnight_grill", "tastehouse", "ember_grill", "burgry_gold"]).default("ash_flames"),
    siteTitle: z.string().trim().min(1).max(80),
    tagline: z.string().trim().max(160),
    logoUrl: z.string().trim().max(300).default(""),
    faviconUrl: z.string().trim().max(300).default(""),
    heroImageUrl: z.string().trim().max(300).default(""),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#F36A18"),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#B85B2A"),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#101010"),
    surfaceColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#1B1917"),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#F2E8D8"),
    footerTagline: z.string().trim().max(240).default(""),
    copyrightText: z.string().trim().max(120).default(""),
    greetingText: z.string().trim().max(80).default("Fresh Off The Charcoal Grill"),
    searchPlaceholder: z.string().trim().max(80).default("Search tikka, wraps, loaded fries, drinks..."),
    popularTitle: z.string().trim().max(60).default("Signature Dishes"),
    bestSellingTitle: z.string().trim().max(60).default("Customer Favorites"),
    festiveMode: z.string().default("none"),
    festiveBadgeText: z.string().trim().max(40).default(""),
    festiveHeadline: z.string().trim().max(120).default(""),
    festiveDeals: z.array(FestiveDealTileSchema).max(4).default([]),
    showVegToggle: z.boolean().default(true),
    showQuickFilters: z.boolean().default(true),
  }),
  festiveSettings: FestiveSettingsSchema.default({
    globalEnabled: true,
    enableParticles: true,
    reduceAnimations: false,
    activeCampaignId: null,
    campaigns: [],
  }),
  announcementBar: z.object({
    enabled: z.boolean().default(true),
    text: z.string().trim().max(180).default(""),
    ctaLabel: z.string().trim().max(40).default(""),
    ctaHref: z.string().trim().max(140).default("/onlineorders/offers"),
  }),
  contact: z.object({
    phone: z.string().trim().max(30).default(""),
    whatsappNumber: z.string().trim().max(30).default(""),
    email: z.string().trim().max(100).default(""),
    address: z.string().trim().max(200).default(""),
    operatingHours: z.string().trim().max(120).default(""),
    instagramHandle: z.string().trim().max(60).default(""),
    instagramUrl: z.string().trim().max(200).default(""),
    facebookUrl: z.string().trim().max(200).default(""),
    youtubeUrl: z.string().trim().max(200).default(""),
    twitterUrl: z.string().trim().max(200).default(""),
    googleMapsUrl: z.string().trim().max(300).default(""),
    googleReviewUrl: z.string().trim().max(300).default(""),
    cateringEmail: z.string().trim().max(100).default(""),
    customLinks: z.array(CustomLinkSchema).max(20).default([]),
  }),
  navigation: z.array(WebsiteNavItemSchema).default([]),
  heroSlides: z.array(HeroSlideSchema).default([]),
  menuVisibility: z
    .object({
      hiddenCategoryIds: z.array(z.string()).default([]),
      hiddenProductIds: z.array(z.string()).default([]),
    })
    .default({ hiddenCategoryIds: [], hiddenProductIds: [] }),
  homeSections: z.array(WebsiteSectionSchema).default([]),
  pages: z.object({
    order: z.object({
      enabled: z.boolean().default(true),
      title: z.string().trim().max(100).default("Order Fresh Pickup"),
      subtitle: z.string().trim().max(220).default("Skip the line — order ahead and pick up hot at the truck."),
      showNutritionBadges: z.boolean().default(true),
      showComboUpsells: z.boolean().default(true),
      showCouponBox: z.boolean().default(true),
      showLoyaltyRedemption: z.boolean().default(true),
      showReorderBar: z.boolean().default(true),
      comboUpsellTitle: z.string().trim().max(100).default("Make it a Combo & Save"),
      comboUpsellSubtitle: z.string().trim().max(160).default("Pair your meal with a fresh drink or crispy fries."),
      dealNudgeThresholdPaise: z.number().int().min(0).max(500000).default(29900),
      dealNudgeText: z.string().trim().max(160).default("Orders over ₹299 qualify for bonus loyalty points & combo savings!"),
    }),
    locations: z.object({
      enabled: z.boolean().default(true),
      title: z.string().trim().max(100).default("Find the Truck"),
      subtitle: z.string().trim().max(220).default("Catch us live at our daily pitches, gyms, and weekend pop-ups."),
      todaySpotlightTitle: z.string().trim().max(80).default("Live Pitches & Spots"),
      upcomingTitle: z.string().trim().max(80).default("Upcoming Events & Pop-Ups"),
      cateringTitle: z.string().trim().max(100).default("Book the Truck for Your Event"),
      cateringBody: z.string().trim().max(500).default("Office lunches, gym competitions, college fests, and private parties — custom high-protein and crowd-favorite menus."),
      cateringCtaLabel: z.string().trim().max(50).default("Inquire on WhatsApp"),
      showMapEmbed: z.boolean().default(true),
      mapEmbedQuery: z.string().trim().max(300).default(""),
      hoursLabel: z.string().trim().max(120).default(""),
      showCateringBanner: z.boolean().default(true),
    }),
    offers: z.object({
      enabled: z.boolean().default(true),
      title: z.string().trim().max(100).default("Deals, Passes & Referrals"),
      subtitle: z.string().trim().max(220).default("Save on every bowl with active promo codes, prepaid meal passes, and friend referrals."),
      couponsTitle: z.string().trim().max(80).default("Active Promo Codes"),
      passesTitle: z.string().trim().max(80).default("Prepaid Protein Meal Passes"),
      referralTitle: z.string().trim().max(100).default("Invite Friends, Earn Free Meals"),
      referralBody: z.string().trim().max(300).default("Share your personal referral code on WhatsApp. When your friend places their first order, you both earn bonus points!"),
      referralBonusPoints: z.number().int().min(0).max(5000).default(50),
    }),
    rewards: z.object({
      enabled: z.boolean().default(true),
      title: z.string().trim().max(100).default("Rewards & Punch Card"),
      subtitle: z.string().trim().max(220).default("Enter your phone number to check your points, meal passes, punch card stamps, and 1-tap reorder."),
      punchCardTarget: z.number().int().min(2).max(20).default(5),
      punchCardRewardText: z.string().trim().max(140).default("Every 5th order unlocks a FREE drink or bonus reward at the counter!"),
      loyaltyShortInfo: z.string().trim().max(240).default("Earn reward points on every item you order! Points are credited on payment and can be redeemed for discounts at checkout."),
      minLoyaltyRedeemPaise: z.number().int().min(0).max(500_000).default(10_000),
      loyaltyItemPoints: z.record(z.string(), z.number().int().min(0).max(100_000)).default({}),
      punchCardRewardPool: z.array(PunchRewardItemSchema).max(10).default([]),
      howItWorksSteps: z
        .array(
          z.object({
            id: z.string().min(1),
            title: z.string().trim().max(80),
            description: z.string().trim().max(200),
          }),
        )
        .default([]),
    }),
  }),
  customPages: z.array(CustomWebsitePageSchema).default([]),
  checkout: z
    .object({
      allowPayAtCounter: z.boolean().default(true),
      allowCashOnDelivery: z.boolean().default(true),
      allowDirectUpi: z.boolean().default(true),
      allowRazorpay: z.boolean().default(true),
      allowYoupi: z.boolean().default(false),
      defaultPaymentMethod: z.enum(["online", "counter"]).default("online"),
      requirePhone: z.boolean().default(true),
      collectEmail: z.boolean().default(true),
      collectBirthday: z.boolean().default(true),
      allowNotes: z.boolean().default(true),
      allowReferralCode: z.boolean().default(true),
      onlinePayLabel: z.string().trim().max(60).default("Pay Online Now"),
      counterPayLabel: z.string().trim().max(60).default("Pay at Pickup (Cash / UPI)"),
      codLabel: z.string().trim().max(60).default("Cash / UPI on Delivery"),
      enablePickup: z.boolean().default(true),
      enableHomeDelivery: z.boolean().default(true),
      enableDineIn: z.boolean().default(false),
      defaultFulfillment: z.enum(["pickup", "delivery", "dine_in"]).default("pickup"),
      deliveryFeePaise: z.number().int().min(0).max(100000).default(4000),
      freeDeliveryThresholdPaise: z.number().int().min(0).max(500000).default(49900),
      minDeliveryOrderPaise: z.number().int().min(0).max(500000).default(19900),
      deliveryGstRateBps: z.number().int().min(0).max(2800).default(0),
      codFeePaise: z.number().int().min(0).max(50000).default(0),
      codMaxLimitPaise: z.number().int().min(0).max(500000).default(0),
      serviceablePincodes: z.string().trim().max(500).default(""),
      serviceableAreas: z.string().trim().max(500).default(""),
      onlyDeliverToListedAreas: z.boolean().default(false),
      deliveryAreas: z.array(DeliveryAreaSchema).max(50).default([]),
      pincodeRequests: z.array(PincodeRequestSchema).max(50).default([]),
      estimatedPickupMinutes: z.number().int().min(5).max(180).default(15),
      estimatedDeliveryMinutes: z.number().int().min(10).max(240).default(35),
      enableScheduledOrders: z.boolean().default(true),
      enableCutleryOption: z.boolean().default(true),
      enableCookingInstructions: z.boolean().default(true),
      leaveAtDoorEnabled: z.boolean().default(true),
      requireUpiScreenshot: z.boolean().default(false),
      substitutionPreferenceEnabled: z.boolean().default(true),
      enableTipping: z.boolean().default(true),
      tipPresetsPaise: z.array(z.number().int().min(0).max(50000)).max(5).default([2000, 3000, 5000]),
      milestoneRewardRule: z.enum(["pick_one", "stack_all", "highest_only"]).default("stack_all"),
      milestones: z.array(CartMilestoneSchema).max(6).default([
        { id: "ms-free-del", title: "Free Delivery", thresholdPaise: 49900, rewardType: "free_delivery", rewardValue: 0, giftName: "", giftProductIds: [], badgeLabel: "Free Delivery", rewardText: "Free home delivery on orders ₹499+" },
        { id: "ms-vip", title: "5% OFF", thresholdPaise: 79900, rewardType: "percent_discount", rewardValue: 5, giftName: "", giftProductIds: [], badgeLabel: "5% Discount", rewardText: "Get 5% off on orders ₹799+" },
      ]),
      seoPageTitle: z.string().trim().max(120).default(""),
      seoMetaDescription: z.string().trim().max(260).default(""),
      deliveryPolicy: z.string().trim().max(500).default(""),
      returnRefundPolicy: z.string().trim().max(500).default(""),
    })
    .default({
      allowPayAtCounter: true,
      allowCashOnDelivery: true,
      allowDirectUpi: true,
      allowRazorpay: true,
      allowYoupi: false,
      defaultPaymentMethod: "online",
      requirePhone: true,
      collectEmail: true,
      collectBirthday: true,
      allowNotes: true,
      allowReferralCode: true,
      onlinePayLabel: "Pay Online Now",
      counterPayLabel: "Pay at Pickup (Cash / UPI)",
      codLabel: "Cash / UPI on Delivery",
      enablePickup: true,
      enableHomeDelivery: true,
      enableDineIn: false,
      defaultFulfillment: "pickup",
      deliveryFeePaise: 4000,
      freeDeliveryThresholdPaise: 49900,
      minDeliveryOrderPaise: 19900,
      deliveryGstRateBps: 0,
      codFeePaise: 0,
      codMaxLimitPaise: 0,
      serviceablePincodes: "",
      serviceableAreas: "",
      onlyDeliverToListedAreas: false,
      deliveryAreas: [],
      pincodeRequests: [],
      estimatedPickupMinutes: 15,
      estimatedDeliveryMinutes: 35,
      enableScheduledOrders: true,
      enableCutleryOption: true,
      enableCookingInstructions: true,
      leaveAtDoorEnabled: true,
      requireUpiScreenshot: false,
      substitutionPreferenceEnabled: true,
      enableTipping: true,
      tipPresetsPaise: [2000, 3000, 5000],
      milestoneRewardRule: "stack_all",
      milestones: [
        { id: "ms-free-del", title: "Free Delivery", thresholdPaise: 49900, rewardType: "free_delivery", rewardValue: 0, giftName: "", giftProductIds: [], badgeLabel: "Free Delivery", rewardText: "Free home delivery on orders ₹499+" },
        { id: "ms-vip", title: "5% OFF", thresholdPaise: 79900, rewardType: "percent_discount", rewardValue: 5, giftName: "", giftProductIds: [], badgeLabel: "5% Discount", rewardText: "Get 5% off on orders ₹799+" },
      ],
      seoPageTitle: "",
      seoMetaDescription: "",
      deliveryPolicy: "",
      returnRefundPolicy: "",
    }),
});

export type WebsiteConfig = z.infer<typeof WebsiteConfigSchema>;
export type WebsiteSection = z.infer<typeof WebsiteSectionSchema>;
export type WebsiteSectionItem = z.infer<typeof WebsiteSectionItemSchema>;
export type CustomWebsitePage = z.infer<typeof CustomWebsitePageSchema>;
export type WebsiteNavItem = z.infer<typeof WebsiteNavItemSchema>;

export function defaultWebsiteConfig(businessName = "ASH & FLAMES"): WebsiteConfig {
  const brandTitle = businessName === "Green Fork Kitchen" ? "ASH & FLAMES" : businessName;
  return {
    offlineMode: {
      isLive: true,
      template: "something_cooking",
      badgeText: OFFLINE_TEMPLATES.something_cooking.badgeText,
      headline: OFFLINE_TEMPLATES.something_cooking.headline,
      subtitle: OFFLINE_TEMPLATES.something_cooking.subtitle,
      reopenTimeText: OFFLINE_TEMPLATES.something_cooking.reopenTimeText,
      footerNote: OFFLINE_TEMPLATES.something_cooking.footerNote,
      showSocialLinks: true,
      showPhoneButton: true,
    },
    brand: {
      layoutTemplate: "ash_flames",
      siteTitle: brandTitle,
      tagline: "CHARCOAL GRILL • FRIES • WRAPS",
      logoUrl: "/brand/logo.webp",
      faviconUrl: "/brand/profile.png",
      heroImageUrl: "/brand/banner.png",
      primaryColor: "#F36A18",
      accentColor: "#B85B2A",
      backgroundColor: "#101010",
      surfaceColor: "#1B1917",
      textColor: "#F2E8D8",
      footerTagline: "Authentic charcoal-grilled chicken, wraps, loaded fries & signature dips cooked fresh over live embers.",
      copyrightText: `© ${new Date().getFullYear()} ${brandTitle}. All rights reserved.`,
      greetingText: "Fresh Off The Charcoal Grill",
      searchPlaceholder: "Search tikka, wraps, loaded fries, drinks...",
      popularTitle: "Signature Dishes",
      bestSellingTitle: "Customer Favorites",
      festiveMode: "none",
      festiveBadgeText: "",
      festiveHeadline: "",
      festiveDeals: [],
      showVegToggle: true,
      showQuickFilters: true,
    },
    festiveSettings: {
      globalEnabled: true,
      enableParticles: true,
      reduceAnimations: false,
      activeCampaignId: null,
      campaigns: [],
    },
    announcementBar: {
      enabled: true,
      text: "ASH & FLAMES — Charcoal Grill • Fries • Wraps. Order fresh pickup online!",
      ctaLabel: "Explore Menu",
      ctaHref: "/onlineorders/order",
    },
    contact: {
      phone: "",
      whatsappNumber: "",
      email: "",
      address: "",
      operatingHours: "",
      instagramHandle: "",
      instagramUrl: "",
      facebookUrl: "",
      youtubeUrl: "",
      twitterUrl: "",
      googleMapsUrl: "",
      googleReviewUrl: "",
      cateringEmail: "",
      customLinks: [],
    },
    navigation: [
      { id: "nav-home", label: "Home", href: "/onlineorders", enabled: true },
      { id: "nav-order", label: "Order Menu", href: "/onlineorders/order", enabled: true },
      { id: "nav-locations", label: "Find Us", href: "/onlineorders/find-us", enabled: true },
      { id: "nav-offers", label: "Offers", href: "/onlineorders/offers", enabled: true },
      { id: "nav-rewards", label: "My Rewards", href: "/onlineorders/rewards", enabled: true },
    ],
    heroSlides: [
      {
        id: "slide-1",
        enabled: true,
        eyebrow: "CHARCOAL GRILL • FRIES • WRAPS",
        title: "Real Charcoal. Bold Flame.",
        subtitle: "Smoky chicken charcoal specials, loaded fries, signature wraps & fresh Rumali Roti — grilled to order.",
        ctaLabel: "Order Now",
        ctaHref: "/onlineorders/order",
        bannerHref: "/onlineorders/order",
        imageUrl: "/brand/banner.png",
        mobileImageUrl: "",
        bgColor: "#1B1917",
        startsAt: "",
        endsAt: "",
      },
    ],
    menuVisibility: {
      hiddenCategoryIds: [],
      hiddenProductIds: [],
    },
    homeSections: [
      {
        id: "sec-hero",
        type: "hero",
        enabled: true,
        eyebrow: "CHARCOAL GRILL • FRIES • WRAPS",
        title: "Real Charcoal. Bold Flame.",
        subtitle: "Smoky chicken charcoal specials, loaded fries, signature wraps & fresh Rumali Roti — grilled fresh to order.",
        body: "",
        ctaLabel: "Order Now",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "Explore Menu",
        secondaryCtaHref: "/onlineorders/order#menu",
        imageUrl: "/brand/banner.png",
        bgColor: "#101010",
        items: [
          { id: "stat-1", title: "Live Charcoal Grill", description: "Smoky tikkas, kebabs & barbeque", badge: "Authentic", icon: "flame", imageUrl: "" },
          { id: "stat-2", title: "Freshly Prepared", description: "Cooked hot to order for pickup", badge: "Fast Prep", icon: "clock", imageUrl: "" },
          { id: "stat-3", title: "Earn Rewards", description: "Points on every online order", badge: "Loyalty", icon: "award", imageUrl: "" },
        ],
      },
      {
        id: "sec-cats",
        type: "featured_categories",
        enabled: true,
        eyebrow: "Explore Menu",
        title: "Browse by Category",
        subtitle: "From charcoal chicken specials and wraps to loaded fries and chilled drinks.",
        body: "",
        ctaLabel: "Full Menu",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-sig",
        type: "signature_dishes",
        enabled: true,
        eyebrow: "House Signatures",
        title: "Signature Charcoal Dishes",
        subtitle: "Our most-loved charcoal grills, barbeque chicken & loaded fries.",
        body: "",
        ctaLabel: "Order Signatures",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-menu",
        type: "menu_highlights",
        enabled: true,
        eyebrow: "Fresh Off The Grill",
        title: "Order Online",
        subtitle: "Browse every category, pick your portions, and order fresh pickup.",
        body: "",
        ctaLabel: "Explore Full Menu",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-offers",
        type: "combos_offers",
        enabled: true,
        eyebrow: "Value Boxes",
        title: "Signature Combos & Offers",
        subtitle: "Complete meal boxes pairing our signature wraps, tikka & loaded fries with drinks.",
        body: "",
        ctaLabel: "See All Offers",
        ctaHref: "/onlineorders/offers",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-truck",
        type: "truck_status",
        enabled: true,
        eyebrow: "Location & Hours",
        title: "Where to Find Us",
        subtitle: "Check our active locations, timings, and upcoming pop-ups.",
        body: "",
        ctaLabel: "View Locations",
        ctaHref: "/onlineorders/find-us",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-testimonials",
        type: "testimonials",
        enabled: true,
        eyebrow: "Customer Reviews",
        title: "What Our Guests Say",
        subtitle: "Verified ratings from Ash & Flames orders.",
        body: "",
        ctaLabel: "",
        ctaHref: "",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [],
      },
      {
        id: "sec-faq",
        type: "faq",
        enabled: true,
        eyebrow: "Quick Answers",
        title: "Frequently Asked Questions",
        subtitle: "",
        body: "",
        ctaLabel: "",
        ctaHref: "",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        bgColor: "",
        items: [
          { id: "faq-1", title: "How do I pick up my online order?", description: "Place your order online, pay via UPI/card or at pickup, and show your order number on your live tracking link.", badge: "Pickup", icon: "help", imageUrl: "" },
          { id: "faq-2", title: "Are Full and Half Chicken Barbeque available?", description: "Yes! Both Full Chicken Barbeque (with 2 Rumali Rotis & Garlic Sauce) and Half Chicken Barbeque (with 1 Rumali Roti & Garlic Sauce) are available as separate items.", badge: "Barbeque", icon: "help", imageUrl: "" },
        ],
      },
    ],
    pages: {
      order: {
        enabled: true,
        title: "Order Fresh Pickup",
        subtitle: "Customize your bowl, apply promo codes or loyalty points, and track prep live.",
        showNutritionBadges: true,
        showComboUpsells: true,
        showCouponBox: true,
        showLoyaltyRedemption: true,
        showReorderBar: true,
        comboUpsellTitle: "Complete Your Meal",
        comboUpsellSubtitle: "Add a chilled drink or crispy side in 1 tap.",
        dealNudgeThresholdPaise: 29900,
        dealNudgeText: "Spend ₹299+ to maximize your loyalty points and unlock combo value!",
      },
      locations: {
        enabled: true,
        title: "Find the Truck",
        subtitle: "Check where we are parked today, view timings, or book us for your next event.",
        todaySpotlightTitle: "Active Truck Pitches",
        upcomingTitle: "Upcoming Pop-Ups & Events",
        cateringTitle: "Book Us for Catering & Pop-Ups",
        cateringBody: "Hosting a fitness event, corporate lunch, or college fest? We bring the full grill and macro-friendly menu to your venue.",
        cateringCtaLabel: "Message Us on WhatsApp",
        showMapEmbed: true,
        mapEmbedQuery: "",
        hoursLabel: "",
        showCateringBanner: true,
      },
      offers: {
        enabled: true,
        title: "Deals, Passes & Referrals",
        subtitle: "Save on every order with promo codes, prepaid protein meal passes, and friend referrals.",
        couponsTitle: "Active Promo Codes",
        passesTitle: "Prepaid Meal Passes",
        referralTitle: "Refer Friends & Earn Points",
        referralBody: "Share your personal referral code on WhatsApp. When a friend orders with your code, you both earn bonus points!",
        referralBonusPoints: 50,
      },
      rewards: {
        enabled: true,
        title: "My Rewards & Punch Card",
        subtitle: "Enter your phone number to view your points, punch card stamps, meal passes, and 1-tap reorder.",
        punchCardTarget: 5,
        punchCardRewardText: "Complete 5 orders to unlock a FREE drink or bonus reward!",
        loyaltyShortInfo: "Earn reward points on every item you order! Points are credited on payment and can be redeemed for discounts at checkout.",
        minLoyaltyRedeemPaise: 10_000,
        loyaltyItemPoints: {},
        punchCardRewardPool: [],
        howItWorksSteps: [
          { id: "step-1", title: "Order with Your Phone", description: "Enter your mobile number whenever you order at the counter, kiosk, QR, or website." },
          { id: "step-2", title: "Collect Points & Stamps", description: "Every order adds loyalty points and moves your punch card one step closer to a freebie." },
          { id: "step-3", title: "Redeem & Refer", description: "Use points directly at checkout and share your referral code on WhatsApp for bonus rewards." },
        ],
      },
    },
    customPages: [
      {
        id: "page-about",
        slug: "about",
        title: "Our Story & Kitchen Standards",
        seoDescription: "Learn how we craft high-protein bowls and street classics fresh every day.",
        isPublished: true,
        showInNav: true,
        sections: [
          {
            id: "about-hero",
            type: "rich_text",
            enabled: true,
            eyebrow: "About Us",
            title: "Freshly Grilled. Macro-Transparent. Zero Shortcuts.",
            subtitle: "We started with one simple idea: fast street food shouldn't force you to choose between taste and your fitness goals.",
            body: "Every morning we prep fresh marinades, weigh our chicken and protein portions, and fire up the grill. Whether you're grabbing a 45g protein bowl after a workout or sharing loaded fries with friends, everything is cooked to order.",
            ctaLabel: "Order Now",
            ctaHref: "/onlineorders/order",
            secondaryCtaLabel: "Find Our Truck",
            secondaryCtaHref: "/onlineorders/find-us",
            imageUrl: "",
            bgColor: "",
            items: [],
          },
        ],
      },
    ],
    checkout: {
      allowPayAtCounter: true,
      allowCashOnDelivery: true,
      allowDirectUpi: true,
      allowRazorpay: true,
      allowYoupi: false,
      defaultPaymentMethod: "online",
      requirePhone: true,
      collectEmail: true,
      collectBirthday: true,
      allowNotes: true,
      allowReferralCode: true,
      onlinePayLabel: "Pay Online Now",
      counterPayLabel: "Pay at Pickup (Cash / UPI)",
      codLabel: "Cash / UPI on Delivery",
      enablePickup: true,
      enableHomeDelivery: true,
      enableDineIn: false,
      defaultFulfillment: "pickup",
      deliveryFeePaise: 4000,
      freeDeliveryThresholdPaise: 49900,
      minDeliveryOrderPaise: 19900,
      deliveryGstRateBps: 0,
      codFeePaise: 0,
      codMaxLimitPaise: 0,
      serviceablePincodes: "",
      serviceableAreas: "",
      onlyDeliverToListedAreas: false,
      deliveryAreas: [],
      pincodeRequests: [],
      estimatedPickupMinutes: 15,
      estimatedDeliveryMinutes: 35,
      enableScheduledOrders: true,
      enableCutleryOption: true,
      enableCookingInstructions: true,
      leaveAtDoorEnabled: true,
      requireUpiScreenshot: false,
      substitutionPreferenceEnabled: true,
      enableTipping: true,
      tipPresetsPaise: [2000, 3000, 5000],
      milestoneRewardRule: "stack_all",
      milestones: [
        { id: "ms-free-del", title: "Free Delivery", thresholdPaise: 49900, rewardType: "free_delivery", rewardValue: 0, giftName: "", giftProductIds: [], badgeLabel: "Free Delivery", rewardText: "Free home delivery on orders ₹499+" },
        { id: "ms-vip", title: "5% OFF", thresholdPaise: 79900, rewardType: "percent_discount", rewardValue: 5, giftName: "", giftProductIds: [], badgeLabel: "5% Discount", rewardText: "Get 5% off on orders ₹799+" },
      ],
      seoPageTitle: "",
      seoMetaDescription: "",
      deliveryPolicy: "",
      returnRefundPolicy: "",
    },
  };
}

function normalizeCustomerHref(href: string): string {
  const h = href.trim();
  if (h === "/" || h === "") return "/onlineorders";
  if (h === "/order" || h.startsWith("/order?")) return h.replace("/order", "/onlineorders/order");
  if (h === "/find-us") return "/onlineorders/find-us";
  if (h === "/offers") return "/onlineorders/offers";
  if (h === "/rewards") return "/onlineorders/rewards";
  if (h.startsWith("/p/")) return `/onlineorders${h}`;
  return h;
}

/** Merges stored JSON config with defaults so partial/older configs never crash the site. */
export function mergeWebsiteConfig(raw: unknown, businessName = "ASH & FLAMES"): WebsiteConfig {
  const defaults = defaultWebsiteConfig(businessName);
  if (!raw || typeof raw !== "object") return defaults;
  const r = raw as Partial<WebsiteConfig>;
  const rawNav = Array.isArray(r.navigation) && r.navigation.length ? r.navigation : defaults.navigation;
  const rawSlides = Array.isArray(r.heroSlides) && r.heroSlides.length ? r.heroSlides : defaults.heroSlides;
  const rawSections = Array.isArray(r.homeSections) && r.homeSections.length ? r.homeSections : defaults.homeSections;
  const rawCustomPages = Array.isArray(r.customPages) ? r.customPages : defaults.customPages;

  return {
    offlineMode: { ...defaults.offlineMode, ...(r.offlineMode ?? {}) },
    brand: { ...defaults.brand, ...(r.brand ?? {}) },
    festiveSettings: {
      ...defaults.festiveSettings,
      ...(r.festiveSettings ?? {}),
      campaigns: Array.isArray(r.festiveSettings?.campaigns)
        ? r.festiveSettings.campaigns
        : defaults.festiveSettings.campaigns,
    },
    announcementBar: {
      ...defaults.announcementBar,
      ...(r.announcementBar ?? {}),
      ctaHref: normalizeCustomerHref(r.announcementBar?.ctaHref ?? defaults.announcementBar.ctaHref),
    },
    contact: { ...defaults.contact, ...(r.contact ?? {}) },
    navigation: rawNav.map((n) => ({ ...n, href: normalizeCustomerHref(n.href) })),
    heroSlides: rawSlides.map((sl) => ({
      ...sl,
      mobileImageUrl: sl.mobileImageUrl ?? "",
      startsAt: sl.startsAt ?? "",
      endsAt: sl.endsAt ?? "",
      ctaHref: sl.ctaHref ? normalizeCustomerHref(sl.ctaHref) : "/onlineorders/order",
      bannerHref: sl.bannerHref ? normalizeCustomerHref(sl.bannerHref) : "/onlineorders/order",
    })),
    menuVisibility: {
      hiddenCategoryIds: Array.isArray(r.menuVisibility?.hiddenCategoryIds) ? r.menuVisibility.hiddenCategoryIds : [],
      hiddenProductIds: Array.isArray(r.menuVisibility?.hiddenProductIds) ? r.menuVisibility.hiddenProductIds : [],
    },
    homeSections: rawSections.map((sec) => ({
      ...sec,
      bgColor: sec.bgColor ?? "",
      ctaHref: sec.ctaHref ? normalizeCustomerHref(sec.ctaHref) : sec.ctaHref,
      secondaryCtaHref: sec.secondaryCtaHref ? normalizeCustomerHref(sec.secondaryCtaHref) : sec.secondaryCtaHref,
    })),
    pages: {
      order: { ...defaults.pages.order, ...(r.pages?.order ?? {}) },
      locations: { ...defaults.pages.locations, ...(r.pages?.locations ?? {}) },
      offers: { ...defaults.pages.offers, ...(r.pages?.offers ?? {}) },
      rewards: {
        ...defaults.pages.rewards,
        ...(r.pages?.rewards ?? {}),
        howItWorksSteps:
          Array.isArray(r.pages?.rewards?.howItWorksSteps) && r.pages.rewards.howItWorksSteps.length
            ? r.pages.rewards.howItWorksSteps
            : defaults.pages.rewards.howItWorksSteps,
      },
    },
    customPages: rawCustomPages.map((cp) => ({
      ...cp,
      sections: (cp.sections ?? []).map((sec) => ({
        ...sec,
        ctaHref: sec.ctaHref ? normalizeCustomerHref(sec.ctaHref) : sec.ctaHref,
        secondaryCtaHref: sec.secondaryCtaHref ? normalizeCustomerHref(sec.secondaryCtaHref) : sec.secondaryCtaHref,
      })),
    })),
    checkout: {
      ...defaults.checkout,
      ...(r.checkout ?? {}),
      deliveryAreas: Array.isArray(r.checkout?.deliveryAreas)
        ? r.checkout.deliveryAreas.map((a) => ({
            ...a,
            pincodes: a.pincodes ?? "",
            deliveryFeePaise: a.deliveryFeePaise ?? 0,
            freeAbovePaise: a.freeAbovePaise ?? null,
            enabled: a.enabled ?? true,
          }))
        : defaults.checkout.deliveryAreas,
      pincodeRequests: Array.isArray(r.checkout?.pincodeRequests) ? r.checkout.pincodeRequests : defaults.checkout.pincodeRequests,
      milestones: Array.isArray(r.checkout?.milestones)
        ? r.checkout.milestones.map((m) => ({
            ...m,
            rewardType: m.rewardType ?? "free_delivery",
            rewardValue: m.rewardValue ?? 0,
            giftName: m.giftName ?? "",
            giftProductIds: Array.isArray(m.giftProductIds) ? m.giftProductIds : [],
            badgeLabel: m.badgeLabel ?? m.title,
            rewardText: m.rewardText ?? "",
          }))
        : defaults.checkout.milestones,
    },
  };
}

/** Resolves delivery fee & free-above threshold for an optional selected area or pincode. */
export function resolveDeliveryArea(
  checkout: WebsiteConfig["checkout"],
  opts: { areaId?: string; pincode?: string },
): {
  area: DeliveryArea | null;
  feePaise: number;
  freeAbovePaise: number;
  serviceable: boolean;
} {
  const enabledAreas = (checkout.deliveryAreas ?? []).filter((a) => a.enabled);
  const pin = opts.pincode?.trim() ?? "";

  let matched: DeliveryArea | null = null;
  if (opts.areaId) {
    matched = enabledAreas.find((a) => a.id === opts.areaId) ?? null;
  }
  if (!matched && pin) {
    matched =
      enabledAreas.find((a) =>
        a.pincodes
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean)
          .includes(pin),
      ) ?? null;
  }

  if (matched) {
    return {
      area: matched,
      feePaise: matched.deliveryFeePaise,
      freeAbovePaise: matched.freeAbovePaise ?? checkout.freeDeliveryThresholdPaise,
      serviceable: true,
    };
  }

  // Fallback to legacy comma-separated serviceablePincodes if configured
  const legacyPins = (checkout.serviceablePincodes ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (checkout.onlyDeliverToListedAreas && enabledAreas.length > 0) {
    return {
      area: null,
      feePaise: checkout.deliveryFeePaise,
      freeAbovePaise: checkout.freeDeliveryThresholdPaise,
      serviceable: false,
    };
  }
  if (legacyPins.length > 0 && pin && !legacyPins.includes(pin)) {
    return {
      area: null,
      feePaise: checkout.deliveryFeePaise,
      freeAbovePaise: checkout.freeDeliveryThresholdPaise,
      serviceable: false,
    };
  }
  if (legacyPins.length > 0 && !pin && checkout.onlyDeliverToListedAreas) {
    return {
      area: null,
      feePaise: checkout.deliveryFeePaise,
      freeAbovePaise: checkout.freeDeliveryThresholdPaise,
      serviceable: false,
    };
  }

  return {
    area: null,
    feePaise: checkout.deliveryFeePaise,
    freeAbovePaise: checkout.freeDeliveryThresholdPaise,
    serviceable: true,
  };
}

/** Evaluates unlocked cart milestone rewards deterministically (used on both client & server). */
export function evaluateMilestones(
  subtotalPaise: number,
  milestones: CartMilestone[],
  rule: "pick_one" | "stack_all" | "highest_only",
  selectedMilestoneId?: string | null,
): {
  unlocked: CartMilestone[];
  applied: CartMilestone[];
  freeDelivery: boolean;
  discountPaise: number;
  freeGifts: string[];
  freeGiftProductIds: string[];
} {
  const sorted = [...milestones].sort((a, b) => a.thresholdPaise - b.thresholdPaise);
  const unlocked = sorted.filter((m) => subtotalPaise >= m.thresholdPaise);
  if (unlocked.length === 0) {
    return { unlocked: [], applied: [], freeDelivery: false, discountPaise: 0, freeGifts: [], freeGiftProductIds: [] };
  }

  let applied: CartMilestone[] = unlocked;
  if (rule === "highest_only") {
    applied = [unlocked[unlocked.length - 1]];
  } else if (rule === "pick_one") {
    const picked = selectedMilestoneId ? unlocked.find((m) => m.id === selectedMilestoneId) : undefined;
    applied = [picked ?? unlocked[unlocked.length - 1]];
  }

  let freeDelivery = false;
  let discountPaise = 0;
  const freeGifts: string[] = [];
  const freeGiftProductIds: string[] = [];

  for (const m of applied) {
    if (m.rewardType === "free_delivery") {
      freeDelivery = true;
    } else if (m.rewardType === "percent_discount") {
      const pct = Math.min(100, Math.max(0, m.rewardValue));
      discountPaise += Math.round((subtotalPaise * pct) / 100);
    } else if (m.rewardType === "flat_discount") {
      discountPaise += Math.min(subtotalPaise, Math.max(0, m.rewardValue));
    } else if (m.rewardType === "free_gift") {
      if (m.giftName.trim()) freeGifts.push(m.giftName.trim());
      for (const pid of m.giftProductIds ?? []) {
        if (pid && !freeGiftProductIds.includes(pid)) freeGiftProductIds.push(pid);
      }
    }
  }

  return {
    unlocked,
    applied,
    freeDelivery,
    discountPaise: Math.min(subtotalPaise, discountPaise),
    freeGifts,
    freeGiftProductIds,
  };
}

/**
 * Computes Smiles.ae-style per-item loyalty points plus fallback store-wide spend points
 * for items without an explicit per-item point override.
 */
export function computeOrderRewardPoints(
  items: { productId: string | null; quantity: number; lineSubtotalPaise: number }[],
  loyaltyItemPoints: Record<string, number> | undefined,
  loyaltyPointsPer100Paise: number,
  orderTotalPaise: number,
): number {
  const map = loyaltyItemPoints ?? {};
  let itemPoints = 0;
  let hasExplicitItemPoints = false;
  let fallbackSubtotalPaise = 0;

  for (const item of items) {
    const ptsPerUnit = item.productId ? (map[item.productId] ?? 0) : 0;
    if (ptsPerUnit > 0) {
      hasExplicitItemPoints = true;
      itemPoints += item.quantity * ptsPerUnit;
    } else {
      fallbackSubtotalPaise += item.lineSubtotalPaise;
    }
  }

  const spendBasisPaise = hasExplicitItemPoints ? fallbackSubtotalPaise : orderTotalPaise;
  const fallbackPoints =
    loyaltyPointsPer100Paise > 0 ? Math.floor(spendBasisPaise / 10_000) * loyaltyPointsPer100Paise : 0;

  return Math.max(0, itemPoints + fallbackPoints);
}

/** Returns true when a 6-digit hex color is dark (used for adaptive contrast on customer site). */
export function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return true;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55;
}

/** Piecewise-linear progress percentage aligned to equally spaced milestone grid nodes. */
export function computeMilestoneProgressPct(
  subtotalPaise: number,
  visibleMilestones: { thresholdPaise: number }[],
): number {
  const n = visibleMilestones.length;
  if (n === 0 || subtotalPaise <= 0) return 0;
  const lastThreshold = visibleMilestones[n - 1].thresholdPaise;
  if (lastThreshold <= 0 || subtotalPaise >= lastThreshold) return 100;

  let prevThreshold = 0;
  let prevPct = 0;
  for (let i = 0; i < n; i++) {
    const threshold = Math.max(prevThreshold + 1, visibleMilestones[i].thresholdPaise);
    const nodePct = ((i + 0.5) / n) * 100;
    if (subtotalPaise <= threshold) {
      const ratio = (subtotalPaise - prevThreshold) / (threshold - prevThreshold);
      return Math.max(0, Math.min(100, Math.round(prevPct + ratio * (nodePct - prevPct))));
    }
    prevThreshold = threshold;
    prevPct = nodePct;
  }
  return 100;
}

/** Resolves Cart Drawer & Checkout palette to match the active Website Layout Template. */
export function resolveCartDrawerTheme(config: WebsiteConfig) {
  const tpl = config.brand.layoutTemplate;
  const isLight = tpl === "tastehouse" || tpl === "ember_grill" || !isDarkHex(config.brand.backgroundColor);
  const primary =
    tpl === "burgry_gold"
      ? "#ffba00"
      : isLight && config.brand.primaryColor === "#194432"
        ? "#f97316"
        : config.brand.primaryColor || "#F36A18";
  const primaryText = tpl === "burgry_gold" ? "#1c1917" : "#ffffff";
  return { isLight, primary, primaryText };
}

/** Extracts a clean query string from a Google Maps URL or address for iframe embed & directions. */
export function extractMapsQuery(googleMapsUrl?: string | null, fallbackAddress?: string | null): string {
  const raw = (googleMapsUrl ?? "").trim();
  if (raw) {
    // Match @lat,lng or ?q=lat,lng or ?q=place
    const atMatch = raw.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) return `${atMatch[1]},${atMatch[2]}`;
    try {
      const u = new URL(raw);
      const q = u.searchParams.get("q") || u.searchParams.get("query") || u.searchParams.get("destination");
      if (q) return q.trim();
      const placeMatch = u.pathname.match(/\/place\/([^/]+)/);
      if (placeMatch) return decodeURIComponent(placeMatch[1].replace(/\+/g, " "));
    } catch {
      // Not a URL — treat raw text itself as a search query / coordinates
      return raw;
    }
  }
  return (fallbackAddress ?? "").trim();
}

/** Builds a keyless Google Maps embed URL from a Maps URL, coordinates, or address. */
export function buildGoogleMapsEmbedUrl(googleMapsUrl?: string | null, fallbackAddress?: string | null): string | null {
  const q = extractMapsQuery(googleMapsUrl, fallbackAddress);
  if (!q) return null;
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`;
}

/** Builds a clickable Google Maps directions URL. */
export function buildGoogleMapsDirectionsUrl(googleMapsUrl?: string | null, fallbackAddress?: string | null): string | null {
  const raw = (googleMapsUrl ?? "").trim();
  if (raw && /^https?:\/\//i.test(raw)) return raw;
  const q = extractMapsQuery(raw, fallbackAddress);
  if (!q) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
