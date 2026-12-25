import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UnsubscribeShell } from "./shell";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "unsubscribe" });
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

/**
 * The calm page. Every unsubscribe link with nothing behind it ends here: one already used, one
 * never issued, one mistyped. It reads the same for all of them, because a page that told them
 * apart would tell a stranger holding a forwarded email whether that address is still on the list.
 */
export default async function UnsubscribeCalmPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "unsubscribe" });
  return (
    <UnsubscribeShell locale={locale} title={t("calmTitle")} privacy={t("privacy")}>
      <p className="text-stone-600">{t("calm")}</p>
    </UnsubscribeShell>
  );
}
