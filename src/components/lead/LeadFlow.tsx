"use client";

/**
 * One form, four steps, saving as it goes.
 *
 * This replaces two wizards that did the same job in different numbers of questions - a ten
 * step planner and a four step booking form - which between them duplicated the lead object,
 * the success and error handling, the tracking call and the copy in nine languages.
 *
 * Two things decide the shape:
 *
 * **Contact details come first, not ninth.** The old planner asked who you were after you had
 * already answered nine questions, so anybody who gave up before the end left nothing behind
 * at all. Now the first step asks a first name and an email, saves, and every step after it
 * appends to a lead that already exists. Giving up on step 3 leaves a real lead with half an
 * answer, which somebody can follow up, instead of silence.
 *
 * **Every step after the first is skippable, out loud.** A visible Skip is what makes the
 * promise credible: the form is asking, not demanding, and the Send button on the last step
 * sends whatever exists. Questions nobody answers cost us nothing now that the lead is
 * already saved.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Binoculars, Check, Drum, Footprints, Gem, Heart, Loader2,
  MountainSnow, Minus, Plus, Send, Sparkles, Tent, Users, Waves,
} from "lucide-react";

import DateRangePicker from "@/components/ui/DateRangePicker";
import CountryPhoneInput from "@/components/ui/CountryPhoneInput";
import {
  completeLead, leadReference, onLeadSave, saveLead, startLead, type LeadFields,
} from "@/lib/lead";
import {
  setEnhancedConversionData, trackLeadCaptured, trackLeadStep, trackQuoteRequest,
} from "@/lib/gtag";
import { hasAdUserDataConsent } from "@/lib/consent";

/** The five things people come to Tanzania for, in the order they are asked about. */
const INTERESTS = [
  { key: "SAFARI", labelKey: "actSafari", Icon: Binoculars },
  { key: "GREAT_MIGRATION", labelKey: "actMigration", Icon: Footprints },
  { key: "ZANZIBAR_BEACH", labelKey: "actBeach", Icon: Waves },
  { key: "KILIMANJARO", labelKey: "actKili", Icon: MountainSnow },
  { key: "CULTURE", labelKey: "actCulture", Icon: Drum },
] as const;

/** Four bands, because a slider is a poor control on a phone and these map to the enum. */
const BUDGETS = [
  { key: "BACKPACKER", labelKey: "budgetBackpacker", Icon: Tent },
  { key: "MID_RANGE", labelKey: "budgetMid", Icon: Sparkles },
  { key: "LUXURY", labelKey: "budgetLuxury", Icon: Gem },
  { key: "ULTRA_LUXURY", labelKey: "budgetUltra", Icon: Gem },
] as const;

/** Who they are travelling as. Only the five a safari enquiry actually distinguishes. */
const TRIP_TYPES = [
  { key: "PRIVATE", labelKey: "tripPrivate", Icon: Users },
  { key: "FAMILY", labelKey: "tripFamily", Icon: Users },
  { key: "HONEYMOON", labelKey: "tripHoneymoon", Icon: Heart },
  { key: "GROUP", labelKey: "tripGroup", Icon: Users },
  { key: "ADVENTURE", labelKey: "tripAdventure", Icon: MountainSnow },
] as const;

const STEPS = ["contact", "when", "who", "budget", "wishes"] as const;
type StepName = (typeof STEPS)[number];
const LAST = STEPS.length - 1;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Marks rather than placeholders or types: copy is translated into nine languages. */
const FIRST_NAME_FIELD = "data-lead-first-name";
const EMAIL_FIELD = "data-lead-email";

/** What a box holds right now, server rendered or typed, and "" anywhere there is no DOM. */
const fieldValue = (mark: string): string => {
  if (typeof document === "undefined") return "";
  return document.querySelector<HTMLInputElement>(`[${mark}]`)?.value ?? "";
};

export default function LeadFlow() {
  const t = useTranslations("lead");
  const params = useSearchParams();

  /* Where they came from. A trip page sends the package; a park page sends the park. */
  const safariIdentifier = params.get("safari") || undefined;
  const contextName =
    params.get("parkName") || params.get("activityName") || params.get("accommodationName") || "";

  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState<string | undefined>();
  const [saveState, setSaveState] = useState<"saving" | "saved" | "failed" | null>(null);

  /* Step 1 */
  /*
   * Seeded from the boxes themselves, not from "".
   *
   * Step 1 is server rendered and the name field carries autofocus, so on a phone the keyboard
   * is up and the visitor is typing about two seconds in - while React is still parsing. Those
   * inputs are controlled, so when hydration committed it wrote the empty initial state over
   * whatever they had typed. The name went blank, `contactReady` read that empty state, and
   * Next stayed disabled for good: a filled email, an empty name box they had just typed into,
   * and a dead button, with nothing on screen saying to type it again.
   *
   * The lazy initialiser runs during the hydration render, before React commits and before it
   * syncs any value, so this reads what is actually in the box at the last moment it is still
   * theirs. Adopting it afterwards in an effect would be too late - by then React has already
   * written over it.
   */
  const [firstName, setFirstName] = useState(() => fieldValue(FIRST_NAME_FIELD));
  const [email, setEmail] = useState(() => fieldValue(EMAIL_FIELD));
  /** Hidden from people, irresistible to scripts. */
  const [website, setWebsite] = useState("");

  /* Step 2 */
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [flexible, setFlexible] = useState(false);

  /* Step 3 */
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  /* Step 4 */
  const [budgetCategory, setBudgetCategory] = useState("");
  const [tripType, setTripType] = useState("");

  /* Step 5 */
  const [interests, setInterests] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState("");
  const [lastName, setLastName] = useState("");

  const cardRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const stepRef = useRef(0);

  const answers = useCallback(
    (): LeadFields => ({
      firstName: firstName.trim(),
      lastName: lastName.trim() || undefined,
      email: email.trim(),
      phone: phone.trim() || undefined,
      adults,
      children,
      preferredStartDate: !flexible && startDate ? startDate : undefined,
      preferredEndDate: !flexible && endDate ? endDate : undefined,
      budgetCategory: budgetCategory || undefined,
      tripType: tripType || undefined,
      interests: interests.length ? interests : undefined,
      message: message.trim() || undefined,
      safariIdentifier,
      specialRequests: contextName ? `Asked from: ${contextName}` : undefined,
    }),
    [firstName, lastName, email, phone, adults, children, flexible, startDate, endDate,
      budgetCategory, tripType, interests, message, safariIdentifier, contextName],
  );

  /* The card, not the document. Scrolling to the top of the page on every advance put the
   * visitor back above the hero and made the form feel like it had restarted. */
  useEffect(() => {
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step, done]);

  useEffect(() => {
    stepRef.current = step;
    trackLeadStep(step + 1, STEPS[step]);
  }, [step]);

  /*
   * A second chance at the same thing.
   *
   * The initialiser above reads the boxes during the hydration render. A keystroke that lands
   * after that read but before the commit would still be written over, and this catches it: a
   * layout effect runs as soon as React has committed and before the browser paints, so the
   * visitor never sees the field go empty. Only ever adopts, never clears - once somebody is
   * typing for real, onChange owns the value.
   */
  useLayoutEffect(() => {
    const typedName = fieldValue(FIRST_NAME_FIELD);
    const typedMail = fieldValue(EMAIL_FIELD);
    if (typedName) setFirstName((held) => (held ? held : typedName));
    if (typedMail) setEmail((held) => (held ? held : typedMail));
  }, []);

  /*
   * Readiness is read off the boxes, with state as the fallback - never the other way round.
   *
   * What disables Next has to agree with what the visitor can see, because they cannot act on
   * a disagreement: a name sitting in the box while the button insists there is no name is a
   * form that looks broken and gives no way out. Whatever the two inputs contain is the truth,
   * and this re-reads it on every render rather than trusting that state kept up.
   */
  const contactValues = () => ({
    name: fieldValue(FIRST_NAME_FIELD) || firstName,
    mail: fieldValue(EMAIL_FIELD) || email,
  });
  const { name: visibleName, mail: visibleMail } = contactValues();
  const contactReady = visibleName.trim().length > 0 && EMAIL.test(visibleMail.trim());

  /*
   * Once the lead exists, every change saves itself.
   *
   * Debounced, so typing a message is one write rather than one per keystroke, and coalesced
   * inside lead.ts, so a burst while a write is travelling collapses to the newest answers.
   * This is what makes going back to an earlier step and correcting something feel local: the
   * change is in the page at once and the server catches up without being asked.
   */
  useEffect(() => {
    if (!started.current) return;
    const timer = setTimeout(() => saveLead({ ...answers(), step: stepRef.current + 1 }), 700);
    return () => clearTimeout(timer);
    /*
     * Answers only. The step is read through a ref rather than listed here, because advancing
     * already saves immediately and on purpose - a visitor who taps Next and closes the tab
     * should not lose that step to a timer that never fired. Listing it would save twice.
     */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers]);

  /** A quiet word in the corner, never a blocking state. */
  useEffect(() => {
    onLeadSave(setSaveState);
    return () => onLeadSave(null);
  }, []);

  /**
   * Advance. The write happens behind the visitor, never in front of them.
   *
   * <p>Nothing is awaited here on purpose. A spinner between steps would turn a four-step form
   * into four page loads, and the save has nothing to tell the visitor anyway: if it fails,
   * the answers are still in the page and go up with the next step or the final send.
   */
  const saveAndAdvance = () => {
    setError("");

    if (step === 0) {
      /*
       * Send what is on screen, for the same reason the button reads it.
       *
       * Now that Next can be enabled by what the boxes contain, the payload has to come from
       * there too. Taking it from state instead would let a visitor press an enabled button
       * and post an empty firstName, which the API rejects - trading a dead button for a
       * failed save is not a fix.
       */
      const { name: typedName, mail: typedMail } = contactValues();
      if (typedName !== firstName) setFirstName(typedName);
      if (typedMail !== email) setEmail(typedMail);

      if (!contactReady) {
        setError(!typedName.trim() ? t("errName") : t("errEmail"));
        return;
      }
      if (!started.current) {
        started.current = true;
        /*
         * Before the conversion, never after: gtag reads user_data off the tag when the
         * conversion fires, so setting it afterwards hands Google nothing. Only when
         * ad_user_data is granted - a refusal means Google discards it anyway.
         */
        setEnhancedConversionData(typedMail, hasAdUserDataConsent());
        /* Not awaited. startLead is idempotent and everything after it queues behind it. */
        void startLead({
          ...answers(),
          firstName: typedName.trim(),
          email: typedMail.trim(),
          step: 1,
          website,
        }).then((token) => {
          const code = leadReference();
          if (token) trackLeadCaptured(code);
          setReference(code);
        });
      }
      setStep(1);
      return;
    }

    saveLead({ ...answers(), step: step + 1 });
    setStep((s) => Math.min(s + 1, LAST));
  };

  const send = async () => {
    setError("");
    setBusy(true);

    setEnhancedConversionData(email, hasAdUserDataConsent());
    const result = await completeLead({ ...answers(), step: STEPS.length, website });
    setBusy(false);

    if (!result.ok) {
      setError(t("errGeneric"));
      return;
    }
    trackQuoteRequest(result.code ?? reference);
    setDone(true);
  };

  const skip = () => {
    saveLead({ ...answers(), step: step + 1 });
    setStep((s) => Math.min(s + 1, LAST));
  };

  const toggleInterest = (key: string) =>
    setInterests((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key]);

  const progress = useMemo(() => ((step + 1) / STEPS.length) * 100, [step]);

  if (done) return <Finished reference={reference} />;

  return (
    <div ref={cardRef} className="w-full max-w-2xl mx-auto scroll-mt-28">
      {/*
        On a phone this is all there is above the question: a line of reassurance and a
        progress bar. The full persuasion rail only appears beside the card at lg, because a
        visitor who has to scroll past a hero, a headline and a review to reach question one
        mostly does not reach question one.
      */}
      <div className="mb-3 flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold uppercase tracking-wider text-brand-green">
          {t("trustLine")}
        </span>
        <span className="text-stone-500 tabular-nums">
          {t("stepOf", { current: step + 1, total: STEPS.length })}
        </span>
      </div>

      <div className="h-1.5 w-full rounded-full bg-stone-200 overflow-hidden" role="presentation">
        <motion.div
          className="h-full rounded-full bg-brand-accent"
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>

      <div className="mt-4 rounded-2xl bg-white shadow-xl ring-1 ring-stone-900/5 p-5 sm:p-8">
        {contextName && step === 0 && (
          <p className="mb-5 rounded-lg bg-brand-accent/10 px-3 py-2 text-sm text-brand-green">
            {t("contextChip", { name: contextName })}
          </p>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={STEPS[step]}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.18 }}
          >
            {step === 0 && (
              <Step title={t("contactTitle")} sub={t("contactSub")}>
                {/* One column. Two side-by-side name fields at 320px is why the old form
                    felt cramped on exactly the devices most people use. */}
                <div className="space-y-4">
                  <Field label={t("firstName")} required>
                    <input
                      autoFocus
                      {...{ [FIRST_NAME_FIELD]: "" }}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder={t("firstNamePlaceholder")}
                      className={INPUT}
                      autoComplete="given-name"
                    />
                  </Field>
                  <Field label={t("emailLabel")} required>
                    <input
                      type="email"
                      inputMode="email"
                      {...{ [EMAIL_FIELD]: "" }}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && contactReady && saveAndAdvance()}
                      placeholder={t("emailPlaceholder")}
                      className={INPUT}
                      autoComplete="email"
                    />
                  </Field>

                  {/* Not display:none - some scripts skip what is not rendered at all. */}
                  <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
                    <label>
                      Website
                      <input
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </label>
                  </div>

                  <p className="text-xs leading-relaxed text-stone-500">{t("contactPromise")}</p>
                </div>
              </Step>
            )}

            {step === 1 && (
              <Step title={t("whenTitle")} sub={t("whenSub")}>
                <DateRangePicker
                  startDate={startDate}
                  endDate={endDate}
                  onChangeStart={(v) => { setStartDate(v); setFlexible(false); }}
                  onChangeEnd={(v) => { setEndDate(v); setFlexible(false); }}
                  placeholder={t("datesPlaceholder")}
                />
                <button
                  type="button"
                  onClick={() => { setFlexible((f) => !f); setStartDate(""); setEndDate(""); }}
                  className={`mt-4 flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${
                    flexible
                      ? "border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent"
                      : "border-stone-200 hover:border-stone-300"
                  }`}
                >
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${
                    flexible ? "border-brand-accent bg-brand-accent text-white" : "border-stone-300"
                  }`}>
                    {flexible && <Check size={13} strokeWidth={3} />}
                  </span>
                  <span className="text-sm font-medium text-stone-700">{t("flexible")}</span>
                </button>
              </Step>
            )}

            {step === 2 && (
              <Step title={t("whoTitle")} sub={t("whoSub")}>
                <div className="space-y-3">
                  <Counter label={t("adults")} value={adults} min={1} onChange={setAdults} />
                  <Counter label={t("children")} value={children} min={0} onChange={setChildren} />
                </div>
              </Step>
            )}

            {step === 3 && (
              <Step title={t("budgetTitle")} sub={t("budgetSub")}>
                <p className="mb-2 text-sm font-medium text-stone-700">{t("budgetBandLabel")}</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {BUDGETS.map(({ key, labelKey, Icon }) => (
                    <Choice
                      key={key}
                      on={budgetCategory === key}
                      onClick={() => setBudgetCategory(budgetCategory === key ? "" : key)}
                      Icon={Icon}
                      label={t(labelKey)}
                    />
                  ))}
                </div>

                <p className="mb-2 mt-6 text-sm font-medium text-stone-700">{t("tripTypeLabel")}</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {TRIP_TYPES.map(({ key, labelKey, Icon }) => (
                    <Choice
                      key={key}
                      on={tripType === key}
                      onClick={() => setTripType(tripType === key ? "" : key)}
                      Icon={Icon}
                      label={t(labelKey)}
                    />
                  ))}
                </div>
              </Step>
            )}

            {step === 4 && (
              <Step title={t("wishesTitle")} sub={t("wishesSub")}>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {INTERESTS.map(({ key, labelKey, Icon }) => (
                    <Choice
                      key={key}
                      on={interests.includes(key)}
                      onClick={() => toggleInterest(key)}
                      Icon={Icon}
                      label={t(labelKey)}
                    />
                  ))}
                </div>

                <div className="mt-5 space-y-4">
                  <Field label={t("messageLabel")}>
                    <textarea
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={t("messagePlaceholder")}
                      className={`${INPUT} resize-y`}
                    />
                  </Field>
                  <Field label={t("phoneLabel")} hint={t("phoneHint")}>
                    <CountryPhoneInput
                      value={phone}
                      onChange={setPhone}
                      sizeClass="px-4 py-3 text-base"
                      radiusClass="rounded-xl"
                    />
                  </Field>
                  <Field label={t("lastName")} hint={t("lastNameHint")}>
                    <input
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className={INPUT}
                      autoComplete="family-name"
                    />
                  </Field>
                </div>
              </Step>
            )}
          </motion.div>
        </AnimatePresence>

        {error && (
          <p role="alert" className="mt-4 text-sm font-medium text-red-600">{error}</p>
        )}
      </div>

      {/*
        Sticky on a phone, so the way forward is always in reach however long the step is.
        The old form put it in normal flow and on the longer steps it sat below the fold.
      */}
      <div className="sticky bottom-0 z-10 mt-4 -mx-4 bg-gradient-to-t from-white via-white/95 to-transparent px-4 pb-4 pt-3 sm:static sm:mx-0 sm:bg-none sm:px-0 sm:pb-0">
        <div className="flex items-center gap-3">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="flex items-center gap-1.5 rounded-xl px-3 py-3 text-sm font-medium text-stone-500 hover:text-stone-800"
            >
              <ArrowLeft size={16} /> {t("back")}
            </button>
          )}

          <div className="flex-1" />

          {step > 0 && step < LAST && (
            <button
              type="button"
              onClick={skip}
              className="rounded-xl px-3 py-3 text-sm font-medium text-stone-500 underline-offset-4 hover:text-stone-800 hover:underline"
            >
              {t("skip")}
            </button>
          )}

          <button
            type="button"
            onClick={step === LAST ? send : saveAndAdvance}
            disabled={busy || (step === 0 && !contactReady)}
            className="flex min-w-[140px] items-center justify-center gap-2 rounded-xl bg-brand-green px-6 py-3.5 text-base font-semibold text-white shadow-lg transition hover:bg-brand-green/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <Loader2 size={18} className="animate-spin" />
            ) : step === LAST ? (
              <>{t("send")} <Send size={16} /></>
            ) : (
              <>{t("next")} <ArrowRight size={16} /></>
            )}
          </button>
        </div>

        {/*
          Deliberately understated. The visitor does not need to think about saving at all, so
          this is a word rather than a status: it reassures the person who wonders, and the
          person who does not wonder never notices it.
        */}
        <p className="mt-2 text-center text-xs text-stone-400 sm:text-right">
          {step === 0
            ? t("firstStepFoot")
            : saveState === "failed"
              ? t("saveRetry")
              : saveState
                ? t("saved")
                : t("laterStepFoot")}
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- small parts */

const INPUT =
  "w-full rounded-xl border border-stone-200 bg-white px-4 py-3 text-base text-stone-800 " +
  "placeholder:text-stone-400 focus:border-brand-accent focus:outline-none focus:ring-2 " +
  "focus:ring-brand-accent/20";

/** One tappable option. 56px tall, full width on a phone, same in three places. */
function Choice({
  on, onClick, Icon, label,
}: { on: boolean; onClick: () => void; Icon: React.ElementType; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
        on
          ? "border-brand-accent bg-brand-accent/5 ring-1 ring-brand-accent"
          : "border-stone-200 hover:border-stone-300"
      }`}
    >
      <Icon size={18} className={on ? "text-brand-accent" : "text-stone-400"} />
      <span className="text-sm font-medium text-stone-700">{label}</span>
    </button>
  );
}

function Step({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div>
      {/* The question is the first thing on the page, on every screen size. */}
      <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">{title}</h2>
      <p className="mt-1.5 mb-6 text-sm text-stone-500">{sub}</p>
      {children}
    </div>
  );
}

function Field({
  label, hint, required, children,
}: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-stone-700">
        {label}
        {required && <span className="ml-0.5 text-red-500">*</span>}
        {hint && <span className="ml-2 font-normal text-stone-400">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function Counter({
  label, value, min, onChange,
}: { label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-stone-200 p-4">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      <div className="flex items-center gap-1">
        {/* 44px targets. Anything smaller is a miss on a phone held one-handed. */}
        <button
          type="button"
          aria-label={`${label} -`}
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="grid h-11 w-11 place-items-center rounded-lg border border-stone-200 text-stone-600 transition hover:border-stone-300 disabled:opacity-30"
        >
          <Minus size={16} />
        </button>
        <span className="w-10 text-center text-lg font-semibold tabular-nums text-stone-900">
          {value}
        </span>
        <button
          type="button"
          aria-label={`${label} +`}
          onClick={() => onChange(value + 1)}
          className="grid h-11 w-11 place-items-center rounded-lg border border-stone-200 text-stone-600 transition hover:border-stone-300"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}

function Finished({ reference }: { reference?: string }) {
  const t = useTranslations("lead");
  return (
    <div className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-8 text-center shadow-xl ring-1 ring-stone-900/5 sm:p-12">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 18 }}
        className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-green text-white"
      >
        <Check size={30} strokeWidth={3} />
      </motion.div>
      <h2 className="mt-6 text-2xl font-bold text-stone-900">{t("successTitle")}</h2>
      <p
        className="mt-3 text-stone-600"
        dangerouslySetInnerHTML={{ __html: t.raw("successBody") as string }}
      />
      {reference && (
        <p className="mt-4 text-sm text-stone-400">
          {t("reference")} <span className="font-mono text-stone-600">{reference}</span>
        </p>
      )}
    </div>
  );
}
