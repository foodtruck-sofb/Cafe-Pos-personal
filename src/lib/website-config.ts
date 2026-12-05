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
  bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#9a3412"),
});

export type HeroSlide = z.infer<typeof HeroSlideSchema>;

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
    layoutTemplate: z.enum(["midnight_grill", "tastehouse", "ember_grill", "burgry_gold"]).default("tastehouse"),
    siteTitle: z.string().trim().min(1).max(80),
    tagline: z.string().trim().max(160),
    logoUrl: z.string().trim().max(300).default(""),
    heroImageUrl: z.string().trim().max(300).default(""),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ea580c"),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#f59e0b"),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0c0b0a"),
    surfaceColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#171412"),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#fafaf9"),
    footerTagline: z.string().trim().max(240).default(""),
    copyrightText: z.string().trim().max(120).default(""),
    greetingText: z.string().trim().max(80).default("Hey, Food Lover! 👋"),
    searchPlaceholder: z.string().trim().max(80).default("Search bowls, chicken, fries, drinks..."),
    popularTitle: z.string().trim().max(60).default("Popular Picks"),
    bestSellingTitle: z.string().trim().max(60).default("Best Selling"),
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
    instagramHandle: z.string().trim().max(60).default(""),
    instagramUrl: z.string().trim().max(200).default(""),
    googleMapsUrl: z.string().trim().max(300).default(""),
    googleReviewUrl: z.string().trim().max(300).default(""),
    cateringEmail: z.string().trim().max(100).default(""),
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
      allowDirectUpi: z.boolean().default(true),
      allowRazorpay: z.boolean().default(true),
      defaultPaymentMethod: z.enum(["online", "counter"]).default("online"),
      requirePhone: z.boolean().default(true),
      collectEmail: z.boolean().default(true),
      collectBirthday: z.boolean().default(true),
      allowNotes: z.boolean().default(true),
      allowReferralCode: z.boolean().default(true),
      onlinePayLabel: z.string().trim().max(60).default("Pay Online Now"),
      counterPayLabel: z.string().trim().max(60).default("Pay at Pickup (Cash / UPI)"),
    })
    .default({
      allowPayAtCounter: true,
      allowDirectUpi: true,
      allowRazorpay: true,
      defaultPaymentMethod: "online",
      requirePhone: true,
      collectEmail: true,
      collectBirthday: true,
      allowNotes: true,
      allowReferralCode: true,
      onlinePayLabel: "Pay Online Now",
      counterPayLabel: "Pay at Pickup (Cash / UPI)",
    }),
});

export type WebsiteConfig = z.infer<typeof WebsiteConfigSchema>;
export type WebsiteSection = z.infer<typeof WebsiteSectionSchema>;
export type WebsiteSectionItem = z.infer<typeof WebsiteSectionItemSchema>;
export type CustomWebsitePage = z.infer<typeof CustomWebsitePageSchema>;
export type WebsiteNavItem = z.infer<typeof WebsiteNavItemSchema>;

export function defaultWebsiteConfig(businessName = "Green Fork Kitchen"): WebsiteConfig {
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
      layoutTemplate: "tastehouse",
      siteTitle: businessName,
      tagline: "High-Protein Bowls, Freshly Grilled Chicken & Street-Style Classics",
      logoUrl: "",
      heroImageUrl: "",
      primaryColor: "#ea580c",
      accentColor: "#f59e0b",
      backgroundColor: "#0c0b0a",
      surfaceColor: "#171412",
      textColor: "#fafaf9",
      footerTagline: "Macro-counted healthy meals & crowd-favorite comfort food, cooked fresh to order.",
      copyrightText: `© ${new Date().getFullYear()} ${businessName}. All rights reserved.`,
      greetingText: "Hey, Food Lover! 👋",
      searchPlaceholder: "Search bowls, chicken, fries, drinks...",
      popularTitle: "Popular Picks",
      bestSellingTitle: "Best Selling",
    },
    announcementBar: {
      enabled: true,
      text: "New! Grab a 5-Meal Protein Pass & save on your daily bowls",
      ctaLabel: "View Passes",
      ctaHref: "/onlineorders/offers",
    },
    contact: {
      phone: "",
      whatsappNumber: "",
      email: "",
      address: "",
      instagramHandle: "@greenfork",
      instagramUrl: "",
      googleMapsUrl: "",
      googleReviewUrl: "",
      cateringEmail: "",
    },
    navigation: [
      { id: "nav-home", label: "Home", href: "/onlineorders", enabled: true },
      { id: "nav-order", label: "Order Menu", href: "/onlineorders/order", enabled: true },
      { id: "nav-locations", label: "Find Us", href: "/onlineorders/find-us", enabled: true },
      { id: "nav-offers", label: "Offers & Passes", href: "/onlineorders/offers", enabled: true },
      { id: "nav-rewards", label: "My Rewards", href: "/onlineorders/rewards", enabled: true },
    ],
    heroSlides: [
      {
        id: "slide-1",
        enabled: true,
        eyebrow: "FRESH · HIGH PROTEIN",
        title: "Real Protein. Zero Compromise.",
        subtitle: "Order fresh Protein Bowls, Grilled Chicken, Salads & Rolls straight from your phone.",
        ctaLabel: "Order Now",
        ctaHref: "/onlineorders/order",
        bannerHref: "/onlineorders/order",
        imageUrl: "",
        bgColor: "#29150b",
      },
      {
        id: "slide-2",
        enabled: true,
        eyebrow: "DEALS & PASSES",
        title: "Save More With Meal Passes",
        subtitle: "Lock in daily savings with prepaid 5-Meal & 10-Meal Protein Passes.",
        ctaLabel: "View Offers",
        ctaHref: "/onlineorders/offers",
        bannerHref: "/onlineorders/offers",
        imageUrl: "",
        bgColor: "#1f1610",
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
        eyebrow: "Macro-Verified · Fresh Off The Grill",
        title: "Real Protein. Zero Compromise.",
        subtitle: "Skip the wait — order fresh Protein Bowls, Grilled Chicken, Salads, Fries & Rolls straight from your phone and pick up hot at the truck.",
        body: "",
        ctaLabel: "Order Pickup Now",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "Find Truck Today",
        secondaryCtaHref: "/onlineorders/find-us",
        imageUrl: "",
        items: [
          { id: "stat-1", title: "40g+ Protein", description: "Per signature bowl", badge: "Macro Checked", icon: "dumbbell", imageUrl: "" },
          { id: "stat-2", title: "Under 10 Min", description: "Freshly grilled pickup", badge: "Fast Prep", icon: "clock", imageUrl: "" },
          { id: "stat-3", title: "Earn Rewards", description: "Points on every order", badge: "Loyalty", icon: "award", imageUrl: "" },
        ],
      },
      {
        id: "sec-truck",
        type: "truck_status",
        enabled: true,
        eyebrow: "Live Schedule",
        title: "Where to Find Us Today",
        subtitle: "Check our active truck pitches, timings, and upcoming pop-up events.",
        body: "",
        ctaLabel: "View All Locations",
        ctaHref: "/onlineorders/find-us",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        items: [],
      },
      {
        id: "sec-menu",
        type: "menu_highlights",
        enabled: true,
        eyebrow: "Freshly Prepared",
        title: "Fan-Favorite Bowls & Street Classics",
        subtitle: "Whether you're hitting your daily protein goal or craving loaded fries & rolls, we cook every order fresh.",
        body: "",
        ctaLabel: "Explore Full Menu",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        items: [],
      },
      {
        id: "sec-offers",
        type: "combos_offers",
        enabled: true,
        eyebrow: "Save More",
        title: "Active Deals & Meal Passes",
        subtitle: "Lock in daily savings with prepaid Protein Passes or apply a promo code at checkout.",
        body: "",
        ctaLabel: "See All Offers",
        ctaHref: "/onlineorders/offers",
        secondaryCtaLabel: "Check My Rewards",
        secondaryCtaHref: "/onlineorders/rewards",
        imageUrl: "",
        items: [],
      },
      {
        id: "sec-why",
        type: "nutrition_stats",
        enabled: true,
        eyebrow: "Why Customers Love Us",
        title: "Built for Daily Fuel & Zero Guesswork",
        subtitle: "Transparent ingredients, weighed portions, and a kitchen you can trust.",
        body: "",
        ctaLabel: "Order Now",
        ctaHref: "/onlineorders/order",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        items: [
          { id: "why-1", title: "Weighed Protein Portions", description: "Every chicken thigh, drumstick, and protein bowl is portioned consistently for accurate macros.", badge: "Macro-Friendly", icon: "flame", imageUrl: "" },
          { id: "why-2", title: "Live Order Tracking", description: "Watch your ticket move from kitchen prep to Ready-to-Collect in real time on your phone.", badge: "Zero Waiting", icon: "clock", imageUrl: "" },
          { id: "why-3", title: "Punch Card & Points", description: "Every rupee earns loyalty points and punch card stamps toward free drinks and bowls.", badge: "Rewards", icon: "gift", imageUrl: "" },
        ],
      },
      {
        id: "sec-testimonials",
        type: "testimonials",
        enabled: true,
        eyebrow: "Community Love",
        title: "What Regulars Say",
        subtitle: "Real feedback from gym-goers, office teams, and foodies.",
        body: "",
        ctaLabel: "",
        ctaHref: "",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
        items: [
          { id: "rev-1", title: "Aarav M.", description: "Finally a food truck where I can hit 45g protein after the gym without eating bland food. The grilled chicken bowl is unbeatable.", badge: "5★ Regular", icon: "star", imageUrl: "" },
          { id: "rev-2", title: "Sneha K.", description: "Ordering via QR before walking out of the office saves me 15 minutes every lunch break. Always hot and ready!", badge: "5★ Lunch Pickup", icon: "star", imageUrl: "" },
          { id: "rev-3", title: "Rohan D.", description: "Loaded fries + masala maggi for cheat day, protein bowls all week. Best combo in town.", badge: "5★ Fan", icon: "star", imageUrl: "" },
        ],
      },
      {
        id: "sec-referral",
        type: "referral_banner",
        enabled: true,
        eyebrow: "Refer & Earn",
        title: "Share With Friends, Eat Free Together",
        subtitle: "Get your personal referral link in My Rewards. Every friend who orders unlocks bonus points for both of you.",
        body: "",
        ctaLabel: "Get My Referral Link",
        ctaHref: "/onlineorders/rewards",
        secondaryCtaLabel: "",
        secondaryCtaHref: "",
        imageUrl: "",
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
        items: [
          { id: "faq-1", title: "How do I pick up my online order?", description: "Place your order on the website, pay via UPI or at the counter, and show your pickup ticket number on your live tracker screen.", badge: "Pickup", icon: "help", imageUrl: "" },
          { id: "faq-2", title: "Are protein & calorie counts accurate?", description: "Yes! Our Healthy Menu items list verified protein grams and calories based on weighed cooked portions.", badge: "Nutrition", icon: "help", imageUrl: "" },
          { id: "faq-3", title: "How do Meal Passes work?", description: "Reserve a 5-Meal or 10-Meal Pass on the Offers page, pay once at the counter or UPI, and redeem meals anytime using your phone number.", badge: "Passes", icon: "help", imageUrl: "" },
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
            items: [],
          },
        ],
      },
    ],
    checkout: {
      allowPayAtCounter: true,
      allowDirectUpi: true,
      allowRazorpay: true,
      defaultPaymentMethod: "online",
      requirePhone: true,
      collectEmail: true,
      collectBirthday: true,
      allowNotes: true,
      allowReferralCode: true,
      onlinePayLabel: "Pay Online Now",
      counterPayLabel: "Pay at Pickup (Cash / UPI)",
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
export function mergeWebsiteConfig(raw: unknown, businessName = "Green Fork Kitchen"): WebsiteConfig {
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
    announcementBar: {
      ...defaults.announcementBar,
      ...(r.announcementBar ?? {}),
      ctaHref: normalizeCustomerHref(r.announcementBar?.ctaHref ?? defaults.announcementBar.ctaHref),
    },
    contact: { ...defaults.contact, ...(r.contact ?? {}) },
    navigation: rawNav.map((n) => ({ ...n, href: normalizeCustomerHref(n.href) })),
    heroSlides: rawSlides.map((sl) => ({
      ...sl,
      ctaHref: sl.ctaHref ? normalizeCustomerHref(sl.ctaHref) : "/onlineorders/order",
      bannerHref: sl.bannerHref ? normalizeCustomerHref(sl.bannerHref) : "/onlineorders/order",
    })),
    menuVisibility: {
      hiddenCategoryIds: Array.isArray(r.menuVisibility?.hiddenCategoryIds) ? r.menuVisibility.hiddenCategoryIds : [],
      hiddenProductIds: Array.isArray(r.menuVisibility?.hiddenProductIds) ? r.menuVisibility.hiddenProductIds : [],
    },
    homeSections: rawSections.map((sec) => ({
      ...sec,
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
    checkout: { ...defaults.checkout, ...(r.checkout ?? {}) },
  };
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
