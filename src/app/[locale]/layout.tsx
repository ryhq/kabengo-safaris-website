import Script from "next/script";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { GOOGLE_ADS_ID } from "@/lib/gtag";
import { CONSENT_STORAGE_KEY } from "@/lib/consent";

/*
 * GA4 is optional. The site has only ever had the Ads tag, which can say that a click became an
 * enquiry but not what the visitor did in between. Setting NEXT_PUBLIC_GA4_ID switches it on;
 * leaving it unset changes nothing, so this ships without anybody having to create a property.
 */
const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Source_Serif_4, Inter } from "next/font/google";
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import ApiLocaleSync from "@/lib/ApiLocaleSync";
import AttributionCapture from "@/components/analytics/AttributionCapture";
import ImageProtection from "@/components/ui/ImageProtection";
import { buildAlternates, buildOpenGraph, buildTwitter } from "@/lib/seo";
import { JsonLd, getWebSiteJsonLd } from "@/lib/jsonld";
import WhatsAppButton from "@/components/ui/WhatsAppButton";
import BackToTopButton from "@/components/ui/BackToTopButton";
import PrivacyBanner from "@/components/ui/PrivacyBanner";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  /*
   * Only the locale belongs here -- but `openGraph: { locale }` alone REPLACED the root
   * layout's whole block, taking og:type, og:site_name and the picture with it. Spelling the
   * defaults out again is the only way they survive the merge.
   */
  return {
    alternates: buildAlternates(locale),
    openGraph: buildOpenGraph({
      title: "Kabengo Safaris - Tailor-made safaris in Tanzania, planned in Arusha",
      description:
        "Private, tailor-made Tanzania safaris to the Serengeti, Ngorongoro, Tarangire and Zanzibar. Planned in Arusha, guided by Tanzanians, priced honestly.",
      url: `https://kabengosafaris.com/${locale}`,
      locale,
    }),
    twitter: buildTwitter({
      title: "Kabengo Safaris - Tailor-made safaris in Tanzania, planned in Arusha",
      description:
        "Private, tailor-made Tanzania safaris to the Serengeti, Ngorongoro, Tarangire and Zanzibar. Planned in Arusha, guided by Tanzanians, priced honestly.",
    }),
  };
}

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const messages = await getMessages();

  return (
    <html lang={locale} className={`${sourceSerif.variable} ${inter.variable}`}>
      <body className="min-h-screen flex flex-col">
        {/*
          Consent FIRST, then the tag.

          The order is the whole thing. A `consent default` command that arrives after `config`
          has already run is too late: the tag has decided what it may store and has stored it.
          Until now this block called `config` and nothing else, which meant every visitor was
          measured as though they had agreed - on a site published in German, French, Italian,
          Spanish, Portuguese, Russian and Ukrainian, so very largely in the EEA.

          A raw inline script rather than next/script. `beforeInteractive` is only honoured in
          the ROOT layout, and this is a nested one, so it would have been quietly downgraded to
          run alongside the tag it is supposed to precede - the exact failure this guards
          against, and an invisible one. A plain inline script executes where the parser meets
          it, which is before anything next/script loads, with no strategy to get wrong.

          Denied by default everywhere, because almost all of this site's traffic is European
          and a default of "denied" is the one that is lawful without asking first. The banner
          sends `consent update` when somebody chooses - see src/lib/consent.ts.

          And the stored choice is re-applied here, on every single page load. The banner only
          sends the update at the moment somebody clicks it; a visitor who agreed last week
          never sees the banner again, so nothing lifted the denied defaults and every one of
          their visits after the first was measured cookieless. They had consented, we had
          recorded it, and we threw it away on the next page load. It has to happen in this
          script and not in a component: React mounts after the tag has loaded and run config,
          by which point the tag has already decided what it may store.

          Raw localStorage rather than readConsent(), for the same reason as the gtag stub
          below - this executes before any module does. The key is imported so at least that
          much is not written down twice.

          url_passthrough keeps the click id travelling in the URL when cookies are refused, so
          a visitor who says no can still be matched to the ad that brought them if they enquire
          in the same visit. ads_data_redaction strips what is left from the requests the tag
          makes when ad_storage is denied.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{
  ad_storage:'denied',
  ad_user_data:'denied',
  ad_personalization:'denied',
  analytics_storage:'denied',
  wait_for_update: 500
});
try {
  var stored = JSON.parse(window.localStorage.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)}) || 'null');
  if (stored && (stored.choice === 'granted' || stored.choice === 'denied')) {
    gtag('consent','update',{
      ad_storage: stored.choice,
      ad_user_data: stored.choice,
      ad_personalization: stored.choice,
      analytics_storage: stored.choice
    });
  }
} catch (e) {}
gtag('set','url_passthrough',true);
gtag('set','ads_data_redaction',true);`,
          }}
        />

        {/*
          The Google tag, which has to be present on every page for a conversion fired on any one
          of them to be attributed to the ad click that brought the visitor. afterInteractive, so
          it never sits in front of the page rendering - nobody waits on an advertising script.
        */}
        <Script
          id="google-tag"
          src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-tag-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GOOGLE_ADS_ID}');${GA4_ID ? `
gtag('config', '${GA4_ID}');` : ""}`}
        </Script>
        <JsonLd data={getWebSiteJsonLd(locale)} />
        <NextIntlClientProvider messages={messages}>
          <ApiLocaleSync />
          <AttributionCapture />
          <ImageProtection />
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <WhatsAppButton />
          <BackToTopButton />
          <PrivacyBanner />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
