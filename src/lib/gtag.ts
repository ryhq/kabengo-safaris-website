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

/** The "Request quote (1)" conversion action within that account. */
const QUOTE_CONVERSION_LABEL = "4CzLCIHOr7odELPY-ZtF";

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

  window.gtag("event", "conversion", {
    send_to: `${GOOGLE_ADS_ID}/${QUOTE_CONVERSION_LABEL}`,
    value: 1.0,
    currency: "USD",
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
 * detail. It is deliberately a plain event rather than a second conversion action, because two
 * conversion actions firing on one visit is how an account ends up bidding on the same person
 * twice. Promote it in Google Ads if it turns out to be the one with enough volume to bid on -
 * at a handful of enquiries a month, the completed-form conversion may never reach the
 * fifteen-odd a month smart bidding needs to learn from.
 */
export function trackLeadCaptured(): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", "lead_captured", { send_to: GOOGLE_ADS_ID });
}

/**
 * Which step of the form they reached.
 *
 * <p>The old form fired nothing until the end, so the one question nobody could answer was
 * where people were giving up. This is the cheapest possible answer to it.
 */
export function trackLeadStep(step: number, name: string): void {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", "lead_step", { send_to: GOOGLE_ADS_ID, step_number: step, step_name: name });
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
