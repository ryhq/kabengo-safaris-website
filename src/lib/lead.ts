/**
 * A lead, saved as it is typed.
 *
 * The form used to post once, at the very end. Somebody who gave their email and then stopped
 * at the next question left nothing behind - not the address, not the answer, not even a trace
 * that they had been interested. So the first step writes the lead down, and every step after
 * it appends.
 *
 * Four rules hold this together:
 *
 * - **Nothing here is ever awaited by the UI except the final send.** The form must feel local.
 *   A visitor who types their email and taps Next moves to the next question immediately; the
 *   write happens behind them. A spinner between steps would make a four-step form feel like
 *   four page loads.
 * - **A failed save never blocks the visitor.** The form is the business; the save is
 *   bookkeeping. If the network drops on step 3 the visitor carries on to step 4 and the
 *   answers travel with the next call, because every call sends the whole shape rather than
 *   only what changed. That is also what lets a late edit on an earlier step simply overwrite.
 * - **The token is the lead.** It comes back from the first save and is kept for the session,
 *   so a refresh resumes instead of starting a second lead. Saves made before it arrives wait
 *   for it rather than racing it, which is the only way to avoid creating two leads.
 * - **Nothing here decides what the visitor sees.** Errors are returned, never thrown.
 */

import { apiClient, getApiLocale } from "@/lib/api";
import { getAttribution } from "@/lib/attribution";

/** Where the token lives between a refresh and the step after it. */
const TOKEN_KEY = "ks_lead_token_v1";
const CODE_KEY = "ks_lead_code_v1";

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
    window.sessionStorage.removeItem(CODE_KEY);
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
 * In flight, so that nothing started twice and nothing appends to a lead that does not exist.
 *
 * React can run an effect twice in development, a visitor can double-tap Next, and an autosave
 * can fire while the first write is still travelling. All three end in two leads unless the
 * very first call is the one everything else waits behind.
 */
let starting: Promise<string | null> | null = null;

/** The newest answers waiting to go up, and whether a write is already on its way. */
let queued: LeadFields | null = null;
let flushing = false;

/** Told after every attempt, so the page can show a quiet "saved" without asking. */
type SaveListener = (state: "saving" | "saved" | "failed") => void;
let listener: SaveListener | null = null;

export function onLeadSave(fn: SaveListener | null): void {
  listener = fn;
}

function announce(state: "saving" | "saved" | "failed"): void {
  try {
    listener?.(state);
  } catch {
    /* A listener that throws must not take the save down with it. */
  }
}

/**
 * Write the lead down, once, however many times this is called.
 *
 * <p>Returns the token so callers can wait for it; everything after the first step does.
 */
export async function startLead(fields: LeadFields): Promise<string | null> {
  const existing = readToken();
  if (existing) return existing;
  if (starting) return starting;

  starting = (async () => {
    try {
      const res = await apiClient.post("/public/booking-inquiries/draft", {
        ...body(fields),
        attribution: getAttribution(),
      });
      const token = res.data?.draftToken as string | undefined;
      if (token) writeToken(token);
      rememberCode(res.data?.code);
      announce("saved");
      return token ?? null;
    } catch (err) {
      console.error("[lead] Could not start the lead:", err);
      announce("failed");
      /*
       * Cleared so a later step can try again. The alternative - remembering the failure - is a
       * visitor whose connection dropped for one second silently never reaching us at all.
       */
      starting = null;
      return null;
    }
  })();

  return starting;
}

/**
 * The reference the server allocated, once it has.
 *
 * <p>Kept beside the token rather than only in memory, because it is what deduplicates the
 * conversion. A visitor who reloads mid-form and steps forward again starts a second
 * conversion ping for the same lead; with the reference on it Google collapses the two, and
 * without it the campaign reads as having won twice.
 */
let lastCode: string | undefined;

function rememberCode(code: string | undefined): void {
  if (!code) return;
  lastCode = code;
  try {
    window.sessionStorage.setItem(CODE_KEY, code);
  } catch {
    /* In memory is enough for this page view. */
  }
}

export function leadReference(): string | undefined {
  if (lastCode) return lastCode;
  try {
    lastCode = window.sessionStorage.getItem(CODE_KEY) ?? undefined;
  } catch {
    /* no storage, no resume */
  }
  return lastCode;
}

/**
 * Save the answers as they stand. Fire and forget: nobody awaits this.
 *
 * <p>Coalesced rather than queued. If three changes happen while one write is travelling, only
 * the last one is sent afterwards - every call carries the whole shape, so the newest answers
 * already contain the older ones, and sending all three would be three writes to say one
 * thing. This is what makes going back to an earlier step and editing it feel local: the edit
 * is kept in the page immediately and the server catches up on its own.
 */
export function saveLead(fields: LeadFields): void {
  queued = fields;
  void flush();
}

async function flush(): Promise<void> {
  if (flushing || !queued) return;
  flushing = true;

  try {
    while (queued) {
      const fields = queued;
      queued = null;

      const token = (await startLead(fields)) ?? readToken();
      if (!token) {
        /* The lead does not exist yet and could not be created. The answers stay in the page
         * and go up with the next attempt, or with the final send. */
        announce("failed");
        continue;
      }

      announce("saving");
      try {
        const res = await apiClient.post(
          `/public/booking-inquiries/draft/${encodeURIComponent(token)}`,
          body(fields),
        );
        rememberCode(res.data?.code);
        announce("saved");
      } catch (err) {
        console.error("[lead] Could not save that step:", err);
        announce("failed");
      }
    }
  } finally {
    flushing = false;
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
  /*
   * Everything in flight has to land first. Without this, a save still travelling from the
   * step before can arrive AFTER the completion and append to a lead that has already been
   * sent - which the API refuses, so the last edit would be quietly dropped.
   */
  queued = null;
  const token = (await startLead(fields)) ?? readToken();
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
