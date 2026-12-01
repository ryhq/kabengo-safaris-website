"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { subscribeToNewsletter } from "@/lib/api";

/**
 * The one part of the footer that has to run in the browser.
 *
 * It lives in its own file so the rest of the footer can be a server component and fetch the
 * company's details with the page. A single "use client" at the top of the old file made the
 * whole footer client-side, which is why its contact details could only ever be literals.
 */
export default function FooterNewsletter() {
  const t = useTranslations("footer");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    await subscribeToNewsletter(email.trim());
    setStatus("done");
    setEmail("");
    setTimeout(() => setStatus("idle"), 3000);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={t("emailPlaceholder")}
        required
        className="w-full px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-stone-400 text-sm focus:outline-none focus:ring-2 focus:ring-accent-gold/50 transition-all"
      />
      <button
        type="submit"
        disabled={status === "loading"}
        className="w-full px-4 py-2.5 bg-accent-gold hover:bg-accent-gold/90 text-brand-brown-dark text-sm font-semibold rounded-lg transition-all disabled:opacity-50"
      >
        {status === "done" ? <Check size={16} aria-label="Subscribed" /> : status === "loading" ? "..." : t("subscribeBtn")}
      </button>
    </form>
  );
}
