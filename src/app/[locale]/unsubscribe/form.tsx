"use client";

import { useActionState } from "react";
import { unsubscribe } from "./actions";
import type { Outcome } from "./shared";

export interface UnsubscribeLabels {
  lead: string;
  button: string;
  working: string;
  doneTitle: string;
  done: string;
  calm: string;
  slowDown: string;
  unavailable: string;
}

/**
 * The one button on the page. Works without JavaScript too: the form posts to the server action
 * and the page comes back with the outcome.
 */
export function UnsubscribeForm({
  token,
  campaign,
  labels,
}: {
  token: string;
  campaign?: string;
  labels: UnsubscribeLabels;
}) {
  const [outcome, action, pending] = useActionState<Outcome | null, FormData>(unsubscribe, null);

  if (outcome?.status === "done") {
    return (
      <div role="status">
        <h2 className="text-xl font-serif font-bold text-brand-brown mb-3">{labels.doneTitle}</h2>
        <p className="text-stone-600">{labels.done.replace("{email}", outcome.maskedEmail)}</p>
      </div>
    );
  }
  if (outcome?.status === "nothing_to_do") {
    return (
      <p role="status" className="text-stone-600">
        {labels.calm}
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <p className="text-stone-600">{labels.lead}</p>
      <input type="hidden" name="token" value={token} />
      {campaign ? <input type="hidden" name="c" value={campaign} /> : null}
      {outcome?.status === "slow_down" && <p className="text-amber-700 text-sm">{labels.slowDown}</p>}
      {outcome?.status === "unavailable" && <p className="text-amber-700 text-sm">{labels.unavailable}</p>}
      <div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-brand-brown text-white font-medium hover:bg-brand-brown-dark transition-colors disabled:opacity-60"
        >
          {pending ? labels.working : labels.button}
        </button>
      </div>
    </form>
  );
}
