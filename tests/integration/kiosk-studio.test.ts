import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import type { UserActor } from "@/server/actor";
import type { Permission } from "@/server/auth/permissions";
import { freshDb, setupBusiness } from "../helpers/db";
import { menuFixture } from "../helpers/fixtures";
import { defaultKioskConfig } from "@/lib/kiosk-config";

// Uploads go to a throwaway folder; set before the upload module is loaded (dynamic imports below).
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `kiosk-test-${process.pid}`);

const svc = async () => ({
  ...(await import("@/server/services/kiosk/config")),
  ...(await import("@/server/services/kiosk/campaigns")),
  ...(await import("@/server/services/kiosk/media")),
  ...(await import("@/server/services/public-ordering")),
  ...(await import("@/server/services/devices")),
  ...(await import("@/server/services/promotions")),
});

async function png(width: number, height: number): Promise<File> {
  const sharp = (await import("sharp")).default;
  const buf = await sharp({ create: { width, height, channels: 3, background: "#0c3223" } }).png().toBuffer();
  return new File([new Uint8Array(buf)], "truck.png", { type: "image/png" });
}

let db: Db;
let owner: UserActor;
let editor: UserActor;
let f: Awaited<ReturnType<typeof menuFixture>>;

beforeAll(async () => {
  db = await freshDb();
  ({ owner } = await setupBusiness(db));
  f = await menuFixture(db, owner);
  editor = { ...owner, isOwner: false, permissions: new Set<Permission>(["kiosk.content"]) };
  await fs.mkdir(process.env.UPLOAD_DIR!, { recursive: true });
});

describe("kiosk studio — drafts, publishing and rollback", () => {
  it("serves defaults until something is published, and never leaks drafts", async () => {
    const { kioskRuntime, saveDraft, publishDraft, rollbackTo, listVersions } = await svc();
    const before = await kioskRuntime(db, owner.businessId, f.kiosk.id);
    expect(before.source).toBe("default");
    expect(before.config.screens.welcome.headline).toBe(defaultKioskConfig().screens.welcome.headline);

    const draft = defaultKioskConfig();
    draft.screens.welcome.headline = "Smash it, Green Fork style";
    await saveDraft(db, editor, draft);
    expect((await kioskRuntime(db, owner.businessId, f.kiosk.id)).config.screens.welcome.headline).not.toBe("Smash it, Green Fork style");
    expect((await kioskRuntime(db, owner.businessId, f.kiosk.id, { draft: true })).config.screens.welcome.headline).toBe("Smash it, Green Fork style");

    // Editors can't publish.
    await expect(publishDraft(db, editor)).rejects.toThrow(/permission/);
    const v1 = await publishDraft(db, owner, "Launch copy");
    expect(v1.version).toBe(1);
    expect((await kioskRuntime(db, owner.businessId, f.kiosk.id)).config.screens.welcome.headline).toBe("Smash it, Green Fork style");

    draft.screens.welcome.headline = "Second headline";
    await saveDraft(db, owner, draft);
    const v2 = await publishDraft(db, owner);
    expect(v2.version).toBe(2);

    await rollbackTo(db, owner, v1.id);
    const live = await kioskRuntime(db, owner.businessId, f.kiosk.id);
    expect(live.version).toBe(1);
    expect(live.config.screens.welcome.headline).toBe("Smash it, Green Fork style");
    expect((await listVersions(db, owner.businessId)).map((v) => v.version)).toEqual([2, 1]);
  });

  it("rejects invalid or unsafe config and blocks publishing broken references", async () => {
    const { saveDraft, publishDraft } = await svc();
    await expect(saveDraft(db, owner, { behavior: { idleSeconds: 5 } })).rejects.toThrow(/idleSeconds/);
    await expect(saveDraft(db, owner, { theme: { palette: "url(javascript:alert(1))" } })).rejects.toThrow();
    const cfg = defaultKioskConfig();
    cfg.screens.welcome.backgroundMediaId = "00000000-0000-4000-8000-000000000000";
    await saveDraft(db, owner, cfg);
    await expect(publishDraft(db, owner)).rejects.toThrow(/deleted/);
    await saveDraft(db, owner, defaultKioskConfig());
  });
});

describe("kiosk studio — media", () => {
  it("validates uploads, keeps unpublished files private and refuses to delete used files", async () => {
    const { uploadMedia, isLiveMediaPath, saveDraft, publishDraft, deleteMedia, mediaUsage } = await svc();
    await expect(uploadMedia(db, editor, await png(100, 100), {})).rejects.toThrow(/too small/);
    const svg = new File([new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')], "x.svg");
    await expect(uploadMedia(db, editor, svg, {})).rejects.toThrow(/Unsupported file type/);

    const media = await uploadMedia(db, editor, await png(1600, 900), { name: "Hero truck" });
    expect(media).toMatchObject({ type: "image", width: 1600, height: 900 });
    expect(media.thumbPath).toBeTruthy();
    expect(await isLiveMediaPath(db, media.path)).toBe(false);

    const cfg = defaultKioskConfig();
    cfg.screens.welcome.backgroundMediaId = media.id;
    await saveDraft(db, editor, cfg);
    expect((await mediaUsage(db, owner.businessId, media.id)).map((u) => u.where)).toContain("Draft kiosk content");
    await publishDraft(db, owner);
    expect(await isLiveMediaPath(db, media.path)).toBe(true);
    await expect(deleteMedia(db, editor, media.id)).rejects.toThrow(/Still used/);
  });
});

describe("kiosk studio — campaigns", () => {
  it("shows only published campaigns inside their window, in priority order, with offers backed by real coupons", async () => {
    const { saveCampaign, setCampaignStatus, liveCampaigns, campaignState, saveCoupon, uploadMedia } = await svc();
    const media = await uploadMedia(db, owner, await png(1280, 720), { name: "Promo" });
    const now = new Date();
    const hour = 3600_000;

    const draft = await saveCampaign(db, editor, { name: "Draft promo", headline: "Hidden", mediaId: media.id });
    const live = await saveCampaign(db, editor, { name: "Lunch", headline: "Lunch rush", mediaId: media.id, priority: 5, startsAt: new Date(now.getTime() - hour), endsAt: new Date(now.getTime() + hour) });
    const top = await saveCampaign(db, editor, { name: "Top", headline: "Top pick", mediaId: media.id, priority: 9 });
    const future = await saveCampaign(db, editor, { name: "Tomorrow", headline: "Soon", mediaId: media.id, startsAt: new Date(now.getTime() + 24 * hour) });
    const past = await saveCampaign(db, editor, { name: "Yesterday", headline: "Gone", mediaId: media.id, startsAt: new Date(now.getTime() - 48 * hour), endsAt: new Date(now.getTime() - 24 * hour) });

    await expect(setCampaignStatus(db, editor, live.id, "published")).rejects.toThrow(/permission/);
    for (const c of [live, top, future, past]) await setCampaignStatus(db, owner, c.id, "published");

    const shown = await liveCampaigns(db, owner.businessId, f.kiosk.id, now);
    expect(shown.map((c) => c.headline)).toEqual(["Top pick", "Lunch rush"]);
    expect(shown.some((c) => c.id === draft.id)).toBe(false);
    expect(campaignState({ status: "published", startsAt: future.startsAt, endsAt: null }, now)).toBe("scheduled");
    expect(campaignState({ status: "published", startsAt: past.startsAt, endsAt: past.endsAt }, now)).toBe("expired");

    // Expiry boundary: at endsAt the campaign is gone.
    expect((await liveCampaigns(db, owner.businessId, f.kiosk.id, new Date(now.getTime() + hour))).map((c) => c.headline)).toEqual(["Top pick"]);

    // An offer needs a coupon; it disappears when the coupon isn't redeemable on the kiosk channel.
    await expect(saveCampaign(db, editor, { name: "Fake offer", headline: "20% off", offerText: "20% off" })).rejects.toThrow(/coupon/);
    const coupon = await saveCoupon(db, owner, { code: "KIOSK20", name: "Kiosk 20", kind: "percent", value: 2000, channelIds: [f.kiosk.id] });
    const offer = await saveCampaign(db, owner, { name: "Offer", headline: "20% off bowls", mediaId: media.id, couponId: coupon.id, offerText: "20% off" });
    await setCampaignStatus(db, owner, offer.id, "published");
    expect((await liveCampaigns(db, owner.businessId, f.kiosk.id)).find((c) => c.id === offer.id)?.offer).toMatchObject({ text: "20% off", code: "KIOSK20" });
    expect((await liveCampaigns(db, owner.businessId, f.pos.id)).find((c) => c.id === offer.id)?.offer).toBeNull();

    await setCampaignStatus(db, owner, top.id, "paused");
    expect((await liveCampaigns(db, owner.businessId, f.kiosk.id)).some((c) => c.id === top.id)).toBe(false);
  });
});

describe("kiosk studio — ordering guards", () => {
  it("maintenance blocks new kiosk orders and service modes follow the published config", async () => {
    const { saveDevice, issuePairingCode, pairDevice, deviceFromToken, placeKioskOrder, setMaintenance, saveDraft, publishDraft } = await svc();
    const device = await saveDevice(db, owner, { name: "Front kiosk", type: "kiosk" });
    const { code } = await issuePairingCode(db, owner, device.id);
    const { token } = await pairDevice(db, { code, ip: "10.0.0.1" });
    const k = (await deviceFromToken(db, token))!;
    const order = (key: string, extra: object = {}) => placeKioskOrder(db, k.actor, k.device, { idempotencyKey: key, items: [{ variantId: f.variant.id, quantity: 1 }], customerName: "Ravi", ...extra });

    await expect(setMaintenance(db, editor, { enabled: true })).rejects.toThrow(/permission/);
    await setMaintenance(db, owner, { enabled: true, message: "Back at 6 pm" });
    await expect(order("maint-order-1")).rejects.toThrow(/Back at 6 pm/);
    await setMaintenance(db, owner, { enabled: false });

    await expect(order("dine-order-1", { fulfillment: "dine_in" })).rejects.toThrow(/service option/);
    const cfg = defaultKioskConfig();
    cfg.behavior.serviceModes = ["takeaway", "dine_in"];
    await saveDraft(db, owner, cfg);
    await publishDraft(db, owner);
    const dine = await order("dine-order-2", { fulfillment: "dine_in" });
    const fulfillmentOf = async (id: string) => (await db.select({ v: s.orders.fulfillment }).from(s.orders).where(eq(s.orders.id, id)))[0].v;
    expect(await fulfillmentOf(dine.id)).toBe("dine_in");
    const take = await order("take-order-1");
    expect(await fulfillmentOf(take.id)).toBe("pickup");
    // Same idempotency key returns the same order (retry after a failure never duplicates).
    expect((await order("take-order-1")).id).toBe(take.id);
  });
});
