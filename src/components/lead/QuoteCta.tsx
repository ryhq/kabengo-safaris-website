"use client";

/**
 * "Get your free quote", on the pages the ads actually land on.
 *
 * <p>Fifteen days of ad traffic landed thirty-two times and reached the form twice. Thirteen of
 * those landings were the home page, five the parks list and five the price article, and from
 * none of them was there anything on a phone screen saying where to ask for a quote. The form
 * was never the bottleneck; getting to it was.
 *
 * <p>**It has to be a client-side navigation.** Attribution is captured on arrival and, until
 * somebody accepts cookies, it is held in a module variable for the session rather than written
 * to localStorage. A plain anchor reloads the page, that variable goes with it, and the lead
 * arrives looking like direct traffic - which is precisely the measurement this is meant to fix.
 * So `Link` from the i18n navigation, never `<a href>`.
 */

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";

/**
 * The bar that follows you up the page, on phones only.
 *
 * <p>`lg:hidden` because on a wide screen the form is one obvious click away in the navigation
 * and a fixed bar would just cover the content. The padding carries the safe-area inset, or on
 * an iPhone the home indicator sits on top of the button.
 */
export function StickyQuoteCta() {
  const t = useTranslations("lead");
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-900/10 bg-white/95 px-4 py-3 shadow-[0_-6px_24px_rgba(0,0,0,0.10)] backdrop-blur lg:hidden"
      style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
    >
      <Link
        href="/plan"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-green px-6 py-3.5 text-base font-semibold text-white shadow-lg transition hover:bg-brand-green/90"
      >
        {t("ctaSticky")}
        <ArrowRight className="size-4" />
      </Link>
      <p className="mt-1.5 text-center text-[12px] text-stone-500">{t("ctaReassure")}</p>
    </div>
  );
}

/** The same offer, in the body of a page, where somebody has just read what things cost. */
export function InlineQuoteCta() {
  const t = useTranslations("lead");
  return (
    <aside className="my-8 rounded-2xl border border-stone-900/10 bg-stone-50 p-5 sm:p-6">
      <p className="text-[17px] font-semibold text-stone-800">{t("ctaInlineTitle")}</p>
      <p className="mt-1.5 text-[15px] leading-relaxed text-stone-600">{t("ctaInlineBody")}</p>
      <Link
        href="/plan"
        className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-green px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-brand-green/90"
      >
        {t("ctaSticky")}
        <ArrowRight className="size-4" />
      </Link>
    </aside>
  );
}
