import { notFound, redirect } from "next/navigation";
import { db } from "@/server/db/client";
import { getPublicWebsiteBundle } from "@/server/services/website";
import { WebsiteSectionRenderer } from "@/components/site/section-renderer";

export const dynamic = "force-dynamic";

export default async function CustomSitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const bundle = await getPublicWebsiteBundle(db);
  if (!bundle) redirect("/setup");

  const { slug } = await params;
  const page = bundle.config.customPages.find((p) => p.slug === slug && p.isPublished);
  if (!page) notFound();

  const ctx = {
    config: bundle.config,
    menu: bundle.menu,
    currency: bundle.settings.currency,
    locale: bundle.settings.locale,
    locations: bundle.locations,
    events: bundle.events,
    coupons: bundle.coupons,
    mealPassPlans: bundle.mealPassPlans,
    recentFeedback: bundle.recentFeedback,
  };

  return (
    <>
      <section className="px-4 py-10 text-center sm:px-6" style={{ borderBottom: "1px solid var(--site-border)" }}>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{page.title}</h1>
        {page.seoDescription ? <p className="mx-auto mt-2 max-w-2xl text-sm" style={{ color: "var(--site-muted)" }}>{page.seoDescription}</p> : null}
      </section>
      {page.sections.map((sec) => (
        <WebsiteSectionRenderer key={sec.id} section={sec} ctx={ctx} />
      ))}
    </>
  );
}
