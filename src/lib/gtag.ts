/**
 * Google Ads conversion tracking.
 *
 * The ads account could see clicks arriving and had no idea which of them asked for a quote, so
 * every decision about keywords and budget was being made blind. This is the other half: the tag
 * that tells Google a click turned into an enquiry.
 *
 * Neither value is secret - both are readable in the page source of any site running Google Ads -
 * so they live here rather than in the environment, where they would be one more thing to set
 * correctly on a deploy that nobody would notice was missing.
 */

/** The account's Google tag. One per advertiser. */
export const GOOGLE_ADS_ID = "AW-18580663347";

/**
 * The GA4 property.
 *
 * <p>A constant beside the Ads id, not an environment variable. A measurement id is public - it
 * ships in the page source either way - and the env route needed a secret in the deploy
 * workflow, where a missing one would have inlined nothing and dropped analytics from the build
 * in silence. That is the same class of failure as the form that said a file was attached.
 *
 * <p>Linking the property to the on-page tag in the GA4 interface was not enough: with only the
 * Ads id configured, every hit went to the Ads collector and nothing ever reached G-. The page
 * has to configure the destination itself.
 */
export const GA4_ID = "G-J44TZVEQZL";

/** The "Request quote (1)" conversion action within that account. */
const QUOTE_CONVERSION_LABEL = "4CzLCIHOr7odELPY-ZtF";

/**
 * The "Lead captured" conversion action - the one that fires on the first step.
 *
 * At a handful of enquiries a month a completed form will never reach the fifteen-odd
 * conversions a month smart bidding needs before it learns anything, so this is the action
 * with enough volume to bid on.
 */
export const LEAD_CAPTURED_LABEL = "WC3RCJb8ocIdELPY-ZtF";

type GtagArgs =
  | [command: "event", action: string, params?: Record<string, unknown>]
  /* Consent Mode. The default has to be pushed before config, and the update when the
     visitor chooses - see src/lib/consent.ts. */
  | [command: "consent", action: "default" | "update", params: Record<string, string | number>]
  | [command: "config" | "set" | "js", ...rest: unknown[]];

declare global {
  interface Window {
    gtag?: (...args: GtagArgs) => void;
    dataLayer?: unknown[];
  }
}

/**
 * Report that somebody asked us for a quote.
 *
 * <p>Call it when the request has actually been accepted by the API, never when the form is
 * submitted: a request that failed is not a lead, and counting it would teach Google to buy more
 * of whatever produced the failure.
 *
 * <p>Silent when the tag has not loaded - an ad blocker, or a preview build - because a missing
 * analytics script is not a reason to break a form the business depends on.
 */
export function trackQuoteRequest(reference?: string): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;

  /*
   * No value and no currency. This action and the lead one both feed All conversions, and a
   * completed form is not worth a hundredth of the step that precedes it - which is what two
   * actions reporting 1 and 100 would say. The account carries whatever value this action is
   * worth; the tag says only that it happened.
   */
  window.gtag("event", "conversion", {
    send_to: `${GOOGLE_ADS_ID}/${QUOTE_CONVERSION_LABEL}`,
    /*
     * The enquiry's own reference, so Google can tell a retry from a second enquiry. Without
     * it, a visitor who double-taps Send on a slow connection is counted twice, and the
     * campaign that produced them looks twice as good as it is.
     */
    ...(reference ? { transaction_id: reference } : {}),
  });
}

/**
 * Somebody gave us their name and their email.
 *
 * <p>Fired on the first step, which is where the lead is actually won: everything after it is
 * detail. It is a conversion action of its own rather than a plain event, because this is the
 * number the account bids on - the completed form is too rare to teach smart bidding anything.
 *
 * <p>The value is what a lead is assumed to be worth to us, not what the trip will cost. It
 * only has to be consistent, since all bidding does with it is compare one lead to another.
 *
 * <p>Pass the reference the server allocated. Without it a visitor who taps Next twice on a
 * slow connection is counted as two leads, and whatever produced them looks twice as good.
 */
export function trackLeadCaptured(reference?: string): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;

  window.gtag("event", "conversion", {
    send_to: `${GOOGLE_ADS_ID}/${LEAD_CAPTURED_LABEL}`,
    value: 100,
    currency: "USD",
    ...(reference ? { transaction_id: reference } : {}),
  });

  /*
   * The plain event as well. It costs nothing, it is what the step funnel is built from, and
   * it keeps working if the conversion action is ever renamed or retired in the account.
   */
  /*
   * No send_to. The conversion above names its Ads action and must; this one is the funnel
   * event, and naming the Ads id restricted it to the Ads tag, so GA4 saw nothing. Omitted, it
   * goes to every destination the page has configured, which is what both of them want.
   */
  window.gtag("event", "lead_captured");
}

/**
 * Which step of the form they reached.
 *
 * <p>The old form fired nothing until the end, so the one question nobody could answer was
 * where people were giving up. This is the cheapest possible answer to it.
 */
export function trackLeadStep(step: number, name: string): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  /* No send_to, for the reason given on lead_captured: it is the funnel, and GA4 is where it reads. */
  window.gtag("event", "lead_step", { step_number: step, step_name: name });
}

/**
 * Hand Google the email, hashed by them, so a conversion can be matched to a click it lost.
 *
 * <p>Only when ad_user_data has been granted. When it has not, Google discards first-party
 * data anyway, so sending it would be a privacy cost with no measurement benefit.
 */
export function setEnhancedConversionData(email: string, consented: boolean): void {
  if (!consented || typeof window === "undefined" || typeof window.gtag !== "function") return;
  if (!email) return;
  window.gtag("set", "user_data", { email: email.trim().toLowerCase() });
}
