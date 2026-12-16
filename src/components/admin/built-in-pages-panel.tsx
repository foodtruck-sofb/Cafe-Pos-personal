"use client";

import { ExternalLink, MapPin } from "lucide-react";
import { buildGoogleMapsEmbedUrl, type WebsiteConfig } from "@/lib/website-config";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/layout";

function LiveToggleBadge({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <Badge tone={enabled ? "green" : "neutral"}>{enabled ? "Live" : "Unlive"}</Badge>
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onToggle(e.target.checked)}
        className="size-4 accent-brand-700"
      />
    </label>
  );
}

export function BuiltInPagesPanel({
  config,
  setConfig,
}: {
  config: WebsiteConfig;
  setConfig: (next: WebsiteConfig) => void;
}) {
  const loc = config.pages.locations;
  const mapPreviewUrl = buildGoogleMapsEmbedUrl(
    loc.mapEmbedQuery || config.contact.googleMapsUrl,
    config.contact.address,
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Order Page */}
      <Card>
        <CardHeader
          title="Order Page (/onlineorders/order)"
          description="Checkout features, upsells, coupons & loyalty redemption"
          actions={
            <LiveToggleBadge
              enabled={config.pages.order.enabled}
              onToggle={(v) =>
                setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, enabled: v } } })
              }
            />
          }
        />
        <CardBody className="space-y-3">
          <label className="block text-xs font-bold text-ink">
            Page Title
            <input
              value={config.pages.order.title}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, title: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Subtitle
            <input
              value={config.pages.order.subtitle}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, order: { ...config.pages.order, subtitle: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <div className="grid gap-2 pt-1 sm:grid-cols-2">
            {[
              { key: "showCouponBox", label: "Show Promo Code Box" },
              { key: "showComboUpsells", label: "Show 1-Tap Combo Upsells" },
              { key: "showLoyaltyRedemption", label: "Show Loyalty Redemption" },
              { key: "showNutritionBadges", label: "Show Protein/Calorie Badges" },
            ].map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(config.pages.order[f.key as keyof typeof config.pages.order])}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      pages: { ...config.pages, order: { ...config.pages.order, [f.key]: e.target.checked } },
                    })
                  }
                  className="size-4 accent-brand-700"
                />
                {f.label}
              </label>
            ))}
          </div>
          <label className="block text-xs font-bold text-ink">
            Deal Nudge Threshold (₹)
            <input
              type="number"
              value={Math.round(config.pages.order.dealNudgeThresholdPaise / 100)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: {
                    ...config.pages,
                    order: {
                      ...config.pages.order,
                      dealNudgeThresholdPaise: Math.max(0, Number(e.target.value) || 0) * 100,
                    },
                  },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Deal Nudge Text
            <input
              value={config.pages.order.dealNudgeText}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: { ...config.pages, order: { ...config.pages.order, dealNudgeText: e.target.value } },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
        </CardBody>
      </Card>

      {/* Find Us & Google Maps Page */}
      <Card>
        <CardHeader
          title="Find Us & Catering (/onlineorders/find-us)"
          description="Google Maps embed preview, hours, locations & catering CTA"
          actions={
            <div className="flex items-center gap-3">
              <a
                href="/onlineorders/find-us"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
              >
                View <ExternalLink className="size-3" />
              </a>
              <LiveToggleBadge
                enabled={loc.enabled}
                onToggle={(v) =>
                  setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, enabled: v } } })
                }
              />
            </div>
          }
        />
        <CardBody className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-ink">
              Page Title
              <input
                value={loc.title}
                onChange={(e) =>
                  setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, title: e.target.value } } })
                }
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-ink">
              Opening Hours Label
              <input
                value={loc.hoursLabel}
                onChange={(e) =>
                  setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, hoursLabel: e.target.value } } })
                }
                placeholder="e.g. Daily 12:00 PM – 11:30 PM"
                className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
              />
            </label>
          </div>
          <label className="block text-xs font-bold text-ink">
            Subtitle
            <input
              value={loc.subtitle}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, subtitle: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>

          {/* Google Maps Location + Live Preview */}
          <div className="rounded-xl border border-line bg-canvas/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <MapPin className="size-3.5 text-brand-700" /> Google Maps Location &amp; Preview
              </span>
              <label className="flex items-center gap-1.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={loc.showMapEmbed !== false}
                  onChange={(e) =>
                    setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, showMapEmbed: e.target.checked } } })
                  }
                  className="size-4 accent-brand-700"
                />
                Show Map on Page
              </label>
            </div>
            <input
              value={loc.mapEmbedQuery || config.contact.googleMapsUrl}
              onChange={(e) => {
                const val = e.target.value;
                setConfig({
                  ...config,
                  contact: { ...config.contact, googleMapsUrl: val },
                  pages: { ...config.pages, locations: { ...loc, mapEmbedQuery: val } },
                });
              }}
              placeholder="Paste Google Maps link, coordinates (17.3616,78.4747), or full address"
              className="h-9 w-full rounded-xl border border-line bg-white px-3 text-xs font-normal"
            />
            {mapPreviewUrl ? (
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                <iframe
                  title="Admin Google Maps Preview"
                  src={mapPreviewUrl}
                  className="h-44 w-full"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            ) : (
              <p className="text-[11px] text-muted">
                Paste a Google Maps link, coordinates, or street address above to preview the live map.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-ink">Catering &amp; Events Banner</span>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={loc.showCateringBanner !== false}
                onChange={(e) =>
                  setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, showCateringBanner: e.target.checked } } })
                }
                className="size-4 accent-brand-700"
              />
              Show Banner
            </label>
          </div>
          <label className="block text-xs font-bold text-ink">
            Catering Headline
            <input
              value={loc.cateringTitle}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, cateringTitle: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Catering Description
            <textarea
              value={loc.cateringBody}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, locations: { ...loc, cateringBody: e.target.value } } })
              }
              rows={2}
              className="mt-1 w-full rounded-xl border border-line bg-white p-2.5 text-sm font-normal"
            />
          </label>
        </CardBody>
      </Card>

      {/* Offers & Referrals Page */}
      <Card>
        <CardHeader
          title="Offers & Referrals (/onlineorders/offers)"
          description="Coupons, Meal Passes & Referral bonus points"
          actions={
            <LiveToggleBadge
              enabled={config.pages.offers.enabled}
              onToggle={(v) =>
                setConfig({ ...config, pages: { ...config.pages, offers: { ...config.pages.offers, enabled: v } } })
              }
            />
          }
        />
        <CardBody className="space-y-3">
          <label className="block text-xs font-bold text-ink">
            Page Title
            <input
              value={config.pages.offers.title}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, offers: { ...config.pages.offers, title: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Referral Bonus Points (given to both referrer &amp; friend)
            <input
              type="number"
              value={config.pages.offers.referralBonusPoints}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: {
                    ...config.pages,
                    offers: { ...config.pages.offers, referralBonusPoints: Math.max(0, Number(e.target.value) || 0) },
                  },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Referral Headline
            <input
              value={config.pages.offers.referralTitle}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: { ...config.pages, offers: { ...config.pages.offers, referralTitle: e.target.value } },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
        </CardBody>
      </Card>

      {/* Rewards & Punch Card Page */}
      <Card>
        <CardHeader
          title="Rewards & Punch Card (/onlineorders/rewards)"
          description="Stamp card target & reward text"
          actions={
            <LiveToggleBadge
              enabled={config.pages.rewards.enabled}
              onToggle={(v) =>
                setConfig({ ...config, pages: { ...config.pages, rewards: { ...config.pages.rewards, enabled: v } } })
              }
            />
          }
        />
        <CardBody className="space-y-3">
          <label className="block text-xs font-bold text-ink">
            Page Title
            <input
              value={config.pages.rewards.title}
              onChange={(e) =>
                setConfig({ ...config, pages: { ...config.pages, rewards: { ...config.pages.rewards, title: e.target.value } } })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Punch Card Target (Orders to complete 1 card)
            <input
              type="number"
              min={2}
              max={20}
              value={config.pages.rewards.punchCardTarget}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: {
                    ...config.pages,
                    rewards: {
                      ...config.pages.rewards,
                      punchCardTarget: Math.min(20, Math.max(2, Number(e.target.value) || 5)),
                    },
                  },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Punch Card Reward Text
            <input
              value={config.pages.rewards.punchCardRewardText}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: { ...config.pages, rewards: { ...config.pages.rewards, punchCardRewardText: e.target.value } },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Loyalty Short Info (shown on menu, cart &amp; rewards page)
            <input
              value={config.pages.rewards.loyaltyShortInfo}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: { ...config.pages, rewards: { ...config.pages.rewards, loyaltyShortInfo: e.target.value } },
                })
              }
              placeholder="Earn reward points on every item you order! Redeem at checkout."
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-ink">
            Minimum Points Value to Redeem at Checkout (₹)
            <input
              type="number"
              min={0}
              max={5000}
              value={Math.round((config.pages.rewards.minLoyaltyRedeemPaise ?? 10000) / 100)}
              onChange={(e) =>
                setConfig({
                  ...config,
                  pages: {
                    ...config.pages,
                    rewards: {
                      ...config.pages.rewards,
                      minLoyaltyRedeemPaise: Math.max(0, Number(e.target.value) || 0) * 100,
                    },
                  },
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal"
            />
            <span className="mt-1 block text-[11px] font-normal text-muted">
              Example: set to 100 so customers can redeem points once they accumulate ₹100+ worth of points (0 = no minimum).
            </span>
          </label>
        </CardBody>
      </Card>
    </div>
  );
}
