// app/page.tsx
// Server Component - forces dynamic rendering, no static pre-render
export const dynamic = 'force-dynamic';
import ClientWrapper from "./ClientWrapper";

// The content shell (2026-12-04): MainApp mounts client-side only, so THIS
// is the text search engines and screen readers get - plain, true, useful.
// The FAQ lives on /faq (Frank 2026-12-08) with its own JSON-LD; the home
// keeps the h1 + the honest intro + the link.

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      name: "Pickleball Court Queue",
      url: "https://pickleball.gqz.app",
      description:
        "Free pickleball session manager: a live court queue showing who plays next and why - plus rounds, scores, standings and DUPR-aware matching.",
      applicationCategory: "SportsApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "AUD" },
    },
  ],
};

export default function Page() {
  return (
    <>
      <ClientWrapper />
      <main id="about" className="max-w-6xl mx-auto px-4 md:px-8 pb-16">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <section className="border-t border-line pt-8 mt-2 space-y-3">
          <h1 className="text-2xl md:text-3xl font-bold">
            Pickleball court queue for club sessions
          </h1>
          <p className="text-sm text-subtext leading-relaxed max-w-3xl">
            A free, no-account tool for running social pickleball. Add the day's
            players to the pool and the app works out who steps onto which court next
            - and shows the reasoning behind every pick. Built for club mornings and
            casual round-robins: fair rotation, balanced games, and scores entered the
            moment a game ends.
          </p>

          <div className="space-y-3 pt-4 max-w-3xl">
            <h2 className="text-lg font-semibold">Questions</h2>
            <p className="text-sm text-subtext leading-relaxed">
              How the queue works, phones, and what free means -{" "}
              <a href="/faq" className="underline hover:opacity-80">
                read the FAQ
              </a>
              .
            </p>

            <h2 className="text-lg font-semibold">Why it exists</h2>
            <p className="text-sm text-subtext leading-relaxed">
              Picking courts by hand at a busy session always ends the same way: the same
              four players together again, and someone quietly sure they have waited the
              longest. This app is the ledger that settles it - it counts the games, the
              waiting and the levels, and shows its working so the group can see why the
              next court is the next court.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
