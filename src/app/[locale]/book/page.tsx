import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import LeadFlow from "@/components/lead/LeadFlow";

const SERIF = "var(--font-source-serif), Georgia, serif";

/**
 * Book a particular trip.
 *
 * <p>Same component as /plan, and deliberately so. These were two separate wizards asking the
 * same questions in different numbers - ten steps on one, four on the other - which meant two
 * lead objects, two success screens, two tracking calls and two sets of copy to keep translated
 * into nine languages. They also disagreed: one validated the email address and asked for
 * consent, the other did neither and let its step dots jump straight to the Send button.
 *
 * <p>The only thing this route still does differently is carry {@code ?safari=} through, which
 * the flow reads and attaches to the lead so the office knows which trip was being looked at.
 */
export default async function BookPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "planner" });
  const tb = await getTranslations({ locale, namespace: "bookingInquiry" });
  const TRUST = t.raw("railTrust") as string[];

  return (
    <div className="bg-gradient-to-b from-[#f1ece3] to-[#faf8f5]">
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-24 sm:px-6 lg:px-11 lg:pb-24 lg:pt-32">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,52fr)_minmax(0,48fr)] lg:items-start lg:gap-14">
          {/* Form first in the DOM: first on a phone, first for a screen reader. */}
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
              {tb("title")}
            </h1>

            <p className="mt-4 max-w-prose text-[15px] leading-relaxed text-stone-600">
              {tb("subtitle")}
            </p>

            <ul className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {TRUST.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-stone-700">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand-green" />
                  {point}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
