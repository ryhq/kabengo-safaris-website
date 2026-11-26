"use client";

/**
 * Asking, rather than announcing.
 *
 * This used to be a notice with two controls - "Got it" and a close cross - which both did the
 * same thing: set a flag saying it had been dismissed. It never touched the advertising tag, so
 * whatever the visitor clicked, and whether or not they clicked anything at all, the site
 * measured them exactly the same way. Dismissing a notice is not consent, and on a site
 * published in seven EEA languages that is a real exposure rather than a technicality.
 *
 * So there are now two buttons that do different things, with equal weight. Refusing has to be
 * exactly as easy as accepting - a reject hidden behind a link, or greyed out beside a bright
 * accept, is the pattern regulators single out.
 *
 * The page head has already told Google that everything is denied. This only ever lifts that,
 * or writes the refusal down so the question is not asked again on the next page.
 */

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { consentUndecided, setConsent } from "@/lib/consent";

export default function PrivacyBanner() {
  const t = useTranslations("privacy");
  const [visible, setVisible] = useState(false);
  const [bookingBarVisible, setBookingBarVisible] = useState(false);

  useEffect(() => {
    /* Only when nobody has answered. A recorded "no" is an answer and is not asked again. */
    setVisible(consentUndecided());
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setBookingBarVisible(detail?.visible ?? false);
    };
    window.addEventListener("mobile-booking-bar", handler);
    return () => window.removeEventListener("mobile-booking-bar", handler);
  }, []);

  const choose = (choice: "granted" | "denied") => {
    setConsent(choice);
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-live="polite"
          aria-label={t("bannerTitle")}
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-x-0 z-40 bg-brand-secondary px-4 py-4 text-white shadow-2xl"
          style={{ bottom: bookingBarVisible ? 60 : 0 }}
        >
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
            <p className="text-center text-sm text-stone-300 sm:text-left">
              {t("bannerMessage")}{" "}
              <Link
                href="/privacy-policy"
                className="text-white underline transition-colors hover:text-brand-accent"
              >
                {t("learnMore")}
              </Link>
            </p>

            {/*
              Same size, same shape, same prominence. The only difference is colour, and the
              refusal is not the quieter of the two.
            */}
            <div className="flex w-full shrink-0 items-center gap-3 sm:w-auto">
              <button
                onClick={() => choose("denied")}
                className="flex-1 cursor-pointer rounded-lg border border-stone-400 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:flex-none"
              >
                {t("reject")}
              </button>
              <button
                onClick={() => choose("granted")}
                className="flex-1 cursor-pointer rounded-lg bg-brand-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-accent/90 sm:flex-none"
              >
                {t("accept")}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
