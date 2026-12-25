import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { lookupToken } from "../shared";
import { UnsubscribeForm } from "../form";
import { UnsubscribeShell } from "../shell";

/*
 * Rendered for each request and never stored. The same address shows a button today and nothing
 * tomorrow, so a cached copy would be wrong for somebody either way.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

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
 * Where the link at the foot of a broadcast lands.
 *
 * Opening it changes nothing; it shows the masked address and one button. A token with nothing
 * behind it, whether invented, mistyped or already used, is sent on to the one calm page that
 * carries no token at all, so the two cannot be told apart by anything on the page or in its
 * address. Nothing here ever says "invalid".
 */
export default async function UnsubscribeTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { locale, token } = await params;
  const { c } = await searchParams;
  const t = await getTranslations({ locale, namespace: "unsubscribe" });
  const answer = await lookupToken(token);

  if (answer.status === "nothing_to_do") redirect(`/${locale}/unsubscribe`);

  if (answer.status !== "actionable") {
    return (
      <UnsubscribeShell locale={locale} title={t("title")} privacy={t("privacy")}>
        <p className="text-stone-600">{answer.status === "slow_down" ? t("slowDown") : t("unavailable")}</p>
      </UnsubscribeShell>
    );
  }

  return (
    <UnsubscribeShell locale={locale} title={t("title")} privacy={t("privacy")}>
      <UnsubscribeForm
        token={token}
        campaign={typeof c === "string" ? c : undefined}
        labels={{
          lead: t("lead", { email: answer.maskedEmail }),
          button: t("button"),
          working: t("working"),
          doneTitle: t("doneTitle"),
          done: t.raw("done") as string,
          calm: t("calm"),
          slowDown: t("slowDown"),
          unavailable: t("unavailable"),
        }}
      />
    </UnsubscribeShell>
  );
}
