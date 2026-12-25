import type { ReactNode } from "react";

/** The frame both unsubscribe pages share: a heading, the content, and the privacy notice. */
export function UnsubscribeShell({
  locale,
  title,
  privacy,
  children,
}: {
  locale: string;
  title: string;
  privacy: string;
  children: ReactNode;
}) {
  return (
    <section className="min-h-[60vh] flex items-center justify-center px-4 py-20">
      <div className="max-w-lg w-full">
        <h1 className="text-3xl md:text-4xl font-serif font-bold text-brand-brown mb-6">{title}</h1>
        {children}
        <p className="mt-10 text-sm text-stone-500">
          <a href={`/${locale}/privacy-policy`} rel="noreferrer" className="underline hover:text-brand-brown">
            {privacy}
          </a>
        </p>
      </div>
    </section>
  );
}
