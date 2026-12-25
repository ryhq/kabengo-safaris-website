import { headers } from "next/headers";

/*
 * The unsubscribe page's two calls to the API. Never cached, by anybody: a cached "confirm" page
 * would offer a button for a token that has since been spent, and a cached answer would be the
 * same for every visitor.
 */
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4450/api";

export type Lookup =
  | { status: "actionable"; maskedEmail: string; locale?: string }
  | { status: "nothing_to_do" }
  | { status: "slow_down" }
  | { status: "unavailable" };

export type Outcome =
  | { status: "done"; maskedEmail: string }
  | { status: "nothing_to_do" }
  | { status: "slow_down" }
  | { status: "unavailable" };

/** The visitor's address, passed on so the API's rate limit counts people, not this server. */
async function visitor(): Promise<Record<string, string>> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for") ?? h.get("x-real-ip");
  return forwarded ? { "X-Forwarded-For": forwarded.split(",")[0].trim() } : {};
}

const SHAPE = /^[A-Za-z0-9_-]{43}$/;

export async function lookupToken(token: string): Promise<Lookup> {
  /* the API refuses anything else without a lookup; asking would only cost a round trip */
  if (!SHAPE.test(token)) return { status: "nothing_to_do" };
  try {
    const res = await fetch(`${API_BASE_URL}/public/unsubscribe/${encodeURIComponent(token)}`, {
      cache: "no-store",
      headers: await visitor(),
    });
    if (res.status === 429) return { status: "slow_down" };
    if (!res.ok) return { status: "unavailable" };
    const body = (await res.json()) as { status?: string; maskedEmail?: string; locale?: string };
    if (body.status === "actionable" && body.maskedEmail) {
      return { status: "actionable", maskedEmail: body.maskedEmail, locale: body.locale };
    }
    return { status: "nothing_to_do" };
  } catch {
    return { status: "unavailable" };
  }
}

export async function spendToken(token: string, campaign?: string): Promise<Outcome> {
  if (!SHAPE.test(token)) return { status: "nothing_to_do" };
  const query = campaign && /^[A-Za-z0-9-]{1,30}$/.test(campaign) ? `?c=${encodeURIComponent(campaign)}` : "";
  try {
    const res = await fetch(`${API_BASE_URL}/public/unsubscribe/${encodeURIComponent(token)}${query}`, {
      method: "POST",
      cache: "no-store",
      headers: await visitor(),
    });
    if (res.status === 429) return { status: "slow_down" };
    if (!res.ok) return { status: "unavailable" };
    const body = (await res.json()) as { status?: string; receipt?: { maskedEmail?: string } };
    if (body.status === "done") return { status: "done", maskedEmail: body.receipt?.maskedEmail ?? "" };
    return { status: "nothing_to_do" };
  } catch {
    return { status: "unavailable" };
  }
}
