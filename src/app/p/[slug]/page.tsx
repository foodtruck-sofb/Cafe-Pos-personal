import { redirect } from "next/navigation";
export default async function LegacyCustomPageRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/onlineorders/p/${slug}`);
}
