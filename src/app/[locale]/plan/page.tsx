import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { buildAlternates } from "@/lib/seo";
import { fetchTestimonySummary, fetchFeaturedTestimonies } from "@/lib/server-api";
import LeadFlow from "@/components/lead/LeadFlow";
import { StarRating } from "@/components/ui/Glyphs";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const tm = await getTranslations({ locale, namespace: "meta" });
  return {
    title: tm("planTitle"),
    description: tm("planDescription"),
    alternates: buildAlternates(locale, "/plan"),
  };
}

const SERIF = "var(--font-source-serif), Georgia, serif";

/**
 * Ask for the trip.
 *
 * <p>The page used to stack a headline, a body paragraph, a four-point trust grid and a guest
 * review above the form on a phone, so the first question was several screens down and most
 * people never reached it. That material is still here - it is the reason somebody trusts a
 * stranger with their email - but it now sits <b>beside</b> the form from lg upwards and
 * <b>below</b> it on a phone. The question is the first thing on the page at every width.
 *
 * <p>/book renders the same component. One flow, one set of copy in nine languages, one
 * conversion to measure.
 */
export default async function PlanPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "planner" });
  const TRUST = t.raw("railTrust") as string[];

  const [summary, featured] = await Promise.all([
    fetchTestimonySummary(),
    fetchFeaturedTestimonies(locale),
  ]);
  const hasRating = !!(summary && summary.reviewCount > 0);
  const quote = featured.find((q) => q.message && q.message.trim().length > 20) || null;

  return (
    <div className="bg-gradient-to-b from-[#f1ece3] to-[#faf8f5]">
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-24 sm:px-6 lg:px-11 lg:pb-24 lg:pt-32">
        {/* The form first in the DOM, so it is first on a phone and first for a screen reader. */}
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,52fr)_minmax(0,48fr)] lg:items-start lg:gap-14">
          <div className="order-1 lg:order-2">
            <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/60" />}>
              <LeadFlow />
            </Suspense>
          </div>

          <aside className="order-2 lg:order-1 lg:pt-10">
            <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#96631a]">
              <span className="h-px w-6 bg-[#96631a]" />
              {t("railEyebrow")}
            </div>

            <h1
              className="text-[clamp(28px,4.6vw,44px)] font-bold leading-[1.08] tracking-tight text-[#2a2018]"
              style={{ fontFamily: SERIF }}
            >
              {t("railH1")}
            </h1>

            <p className="mt-4 max-w-prose text-[15px] leading-relaxed text-stone-600">
              {t("railBody")}
            </p>

            <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {TRUST.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand-green" />
                  {point}
                </li>
              ))}
            </ul>

            {(hasRating || quote) && (
              <figure className="mt-8 rounded-xl border border-stone-900/5 bg-white/70 p-5 shadow-sm">
                {hasRating && (
                  <figcaption className="mb-3 flex items-center gap-3">
                    <span className="text-2xl font-bold text-[#2a2018]">
                      {summary!.ratingValue.toFixed(1)}
                    </span>
                    <span>
                      <StarRating value={summary!.ratingValue} />
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {t("railReviews", { count: summary!.reviewCount })}
                      </span>
                    </span>
                  </figcaption>
                )}
                {quote && (
                  <blockquote
                    className="text-sm italic leading-relaxed text-stone-600"
                    style={{ fontFamily: SERIF }}
                  >
                    {quote.message}
                  </blockquote>
                )}
              </figure>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
