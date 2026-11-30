/**
 * What the visitor has actually agreed to.
 *
 * The site measures its advertising, and most of the people it advertises to are in the EEA -
 * it is published in German, French, Italian, Spanish, Portuguese, Russian and Ukrainian. That
 * makes consent a legal requirement rather than a nicety, and Google requires Consent Mode v2
 * before it will personalise ads or build audiences from EEA traffic at all.
 *
 * The banner this feeds used to be a notice with two buttons that both dismissed it. Dismissing
 * a notice is not consent, and a measurement that assumes it is will be wrong in a way nobody
 * notices until somebody asks.
 *
 * Four signals, which is Consent Mode v2 rather than v1. ad_user_data and ad_personalization
 * are the two that were added: without them an EEA visitor contributes nothing to remarketing
 * or audiences, and hashed first-party data for enhanced conversions is discarded.
 */

export type ConsentChoice = "granted" | "denied";

/**
 * Exported because the page head has to read it too.
 *
 * <p>The choice has to be re-applied before the tag loads on every page, which means a few
 * lines of raw inline script - it cannot import this module and wait for React. Sharing the
 * key is the part of that duplication that can be shared; see the layout for the rest.
 */
export const CONSENT_STORAGE_KEY = "ks_consent_v1";

const STORAGE_KEY = CONSENT_STORAGE_KEY;

/** Raised when the choice changes, so the page can react without a reload. */
export const CONSENT_EVENT = "ks-consent-change";

interface StoredConsent {
  choice: ConsentChoice;
  at: string;
}

/**
 * Read the stored choice, or null when nobody has chosen yet.
 *
 * <p>Wrapped, because site data can be blocked or cleared and a private window can make the
 * accessor throw outright. Unknown is the safe answer: it means denied until they say
 * otherwise, and it means the banner is shown again.
 */
export function readConsent(): ConsentChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredConsent;
    return parsed.choice === "granted" || parsed.choice === "denied" ? parsed.choice : null;
  } catch {
    return null;
  }
}

/**
 * Record the choice and tell Google about it.
 *
 * <p>The update is what lifts the denied defaults set in the page head. Both directions are
 * written down: a recorded "denied" is what stops the banner asking again on every page, and
 * it is also the evidence that they were asked.
 */
export function setConsent(choice: ConsentChoice): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ choice, at: new Date().toISOString() } satisfies StoredConsent),
    );
  } catch {
    /* The signal below still applies for this page view, which is the part that matters. */
  }

  window.gtag?.("consent", "update", {
    ad_storage: choice,
    ad_user_data: choice,
    ad_personalization: choice,
    analytics_storage: choice,
  });

  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: { choice } }));
}

/** Nobody has been asked yet, so the banner has a job to do. */
export function consentUndecided(): boolean {
  return readConsent() === null;
}

/**
 * May we hand Google a hashed email for enhanced conversions?
 *
 * <p>Only on an explicit grant. When ad_user_data is denied Google discards first-party data
 * anyway, so sending it would be a privacy cost that buys no measurement.
 */
export function hasAdUserDataConsent(): boolean {
  return readConsent() === "granted";
}

/**
 * May we keep a record of where this visitor came from, for a year, in their browser?
 *
 * <p>Same answer as above and for the same reason. Attribution is advertising measurement, not
 * a strictly necessary function of a safari website, so the storage needs consent even though
 * it is first-party and never leaves our own origin.
 */
export function mayPersistAttribution(): boolean {
  return readConsent() === "granted";
}
