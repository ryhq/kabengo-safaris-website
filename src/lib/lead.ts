/**
 * A lead, saved as it is typed.
 *
 * The form used to post once, at the very end. Somebody who gave their email and then stopped
 * at the next question left nothing behind - not the address, not the answer, not even a trace
 * that they had been interested. So the first step writes the lead down, and every step after
 * it appends.
 *
 * Three rules hold this together:
 *
 * - **A failed save never blocks the visitor.** The form is the business; the save is
 *   bookkeeping. If the network drops on step 3 the visitor carries on to step 4 and the
 *   answers travel with the next call, because every call sends the whole shape rather than
 *   only what changed.
 * - **The token is the lead.** It comes back from the first save and is kept for the session,
 *   so a refresh resumes instead of starting a second lead.
 * - **Nothing here decides what the visitor sees.** Errors are returned, never thrown.
 */

import { apiClient, getApiLocale } from "@/lib/api";
import { getAttribution } from "@/lib/attribution";

/** Where the token lives between a refresh and the step after it. */
const TOKEN_KEY = "ks_lead_token_v1";

/**
 * Everything the form can collect. Every field is optional but the two the first step asks
 * for, because every step after the first can be skipped.
 */
export interface LeadFields {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  country?: string;
  adults?: number;
  children?: number;
  preferredStartDate?: string;
  preferredEndDate?: string;
  preferredDurationDays?: number;
  budgetCategory?: string;
  tripType?: string;
  interests?: string[];
  destinationParkIds?: string[];
  specialRequests?: string;
  message?: string;
  safariIdentifier?: string;
  /** Which step produced this, so an abandoned lead says where it was lost. */
  step?: number;
  /** Hidden on the page. Anything in it was not typed by a person. */
  website?: string;
}

export interface LeadResult {
  ok: boolean;
  /** The inquiry's own reference, once the server has allocated one. */
  code?: string;
  message?: string;
}

/* -------------------------------------------------------------- the token */

/**
 * sessionStorage, not localStorage: a lead should resume across a refresh and a back button,
 * and should NOT still be open three weeks later when somebody else uses the same laptop.
 *
 * Wrapped because a private window, blocked site data or a thumbnail capture can each make
 * these throw rather than return nothing, and a form that crashes on a storage quirk is worse
 * than a form that forgets.
 */
function readToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* The flow still works without it. Only resuming is lost. */
  }
}

export function clearLeadToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing to clear */
  }
}

export function hasLeadInProgress(): boolean {
  return readToken() !== null;
}

/* --------------------------------------------------------------- the calls */

/** Strip the keys the visitor has not answered, so a step never clears an earlier one. */
function body(fields: LeadFields): Record<string, unknown> {
  const out: Record<string, unknown> = { locale: getApiLocale() };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

/**
 * Write the lead down. Call it as soon as there is a name and an email, and not before.
 *
 * <p>Returns ok even when the server could not be reached, because the visitor has done
 * nothing wrong and the next step will carry the same answers again.
 */
export async function startLead(fields: LeadFields): Promise<LeadResult> {
  try {
    const res = await apiClient.post("/public/booking-inquiries/draft", {
      ...body(fields),
      attribution: getAttribution(),
    });
    const token = res.data?.draftToken as string | undefined;
    if (token) writeToken(token);
    return { ok: true, code: res.data?.code };
  } catch (err) {
    console.error("[lead] Could not start the lead:", err);
    return { ok: false };
  }
}

/**
 * Add what they have just answered.
 *
 * <p>Silently does nothing when there is no token - the first step failed to save, the answers
 * are still in the page, and they will go up with the final call instead.
 */
export async function appendToLead(fields: LeadFields): Promise<LeadResult> {
  const token = readToken();
  if (!token) return { ok: false };

  try {
    const res = await apiClient.post(
      `/public/booking-inquiries/draft/${encodeURIComponent(token)}`,
      body(fields),
    );
    return { ok: true, code: res.data?.code };
  } catch (err) {
    console.error("[lead] Could not save that step:", err);
    return { ok: false };
  }
}

/**
 * They have finished. This is the call that tells anybody.
 *
 * <p>Falls back to the one-shot endpoint when there is no token, so a visitor whose first save
 * failed still reaches us rather than filling in a form that goes nowhere. That fallback is
 * the reason every call sends the whole shape: it has to be able to stand alone.
 */
export async function completeLead(fields: LeadFields): Promise<LeadResult> {
  const token = readToken();
  const payload = { ...body(fields), attribution: getAttribution() };

  try {
    const path = token
      ? `/public/booking-inquiries/draft/${encodeURIComponent(token)}/complete`
      : "/public/booking-inquiries";
    const res = await apiClient.post(path, payload);
    clearLeadToken();
    return { ok: true, code: res.data?.code, message: res.data?.message };
  } catch (err) {
    console.error("[lead] Could not send the enquiry:", err);
    return { ok: false };
  }
}
