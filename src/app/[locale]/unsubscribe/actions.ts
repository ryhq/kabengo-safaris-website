"use server";

import { spendToken, type Outcome } from "./shared";

/**
 * The confirm button. A POST from a form the person submitted, never a GET: a mail scanner opens
 * every link it finds, and a link that acted on being opened would remove people who never asked.
 */
export async function unsubscribe(_previous: Outcome | null, form: FormData): Promise<Outcome> {
  const token = String(form.get("token") ?? "");
  const campaign = String(form.get("c") ?? "") || undefined;
  return spendToken(token, campaign);
}
