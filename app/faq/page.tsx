// app/faq/page.tsx - the FAQ lives here (Frank 2026-12-08: moved off the
// home page so the app stays the first thing; the home links here).
// The FAQPage JSON-LD mirrors the visible Q&A exactly.
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

const FAQ: { q: string; a: string }[] = [
  {
    q: "How does the court queue work?",
    a: "Every free player carries a live score built from waiting time, games played and minutes on court, sits, and DUPR level. The waiting panel shows each player's score and how well they fit the court being built, and every number explains itself: click a row to see the formula with the current Court Settings values. Claim a court with the we're-on button, enter the result, and the queue re-sorts - people who have waited longer and played less move up, while DUPR matching keeps the game itself even. A recent-pairings strip remembers the groups that already played, so a quad can go back on court with one tap.",
  },
  {
    q: "Does it work on phones?",
    a: "Yes. The waiting panel, the court cards and score entry are built phone-first for use at the courtside - everything runs in the browser, nothing to install, and player names and scores stay readable on a small screen.",
  },
  {
    q: "Is it free?",
    a: "Yes. No ads, no analytics, no trackers - the site sends no data about you anywhere. Signing in with Google is optional and only saves your player database and session history between visits.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "FAQ",
    description:
      "How the Pickleball Court Queue works: the live scoring, phones, and what free means.",
    alternates: { canonical: "/faq" },
  };
}

export default function FaqPage() {
  return (
    <main id="faq" className="max-w-6xl mx-auto px-4 md:px-8 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <section className="space-y-3 max-w-3xl">
        <h1 className="text-2xl md:text-3xl font-bold">
          Pickleball court queue for club sessions
        </h1>
        <p className="text-sm text-subtext leading-relaxed">
          A free, no-account tool for running social pickleball. Add the day&apos;s
          players to the pool and the app works out who steps onto which court next
          - and shows the reasoning behind every pick. Built for club mornings and
          casual round-robins: fair rotation, balanced games, and scores entered the
          moment a game ends.
        </p>

        <div className="space-y-3 pt-4">
          <h2 className="text-lg font-semibold">Questions</h2>
          <p className="text-sm text-subtext leading-relaxed">
            How the queue works, phones, and what free means:
          </p>
          {FAQ.map(({ q, a }) => (
            <div key={q} className="space-y-1">
              <h2 className="text-lg font-semibold">{q}</h2>
              <p className="text-sm text-subtext leading-relaxed">{a}</p>
            </div>
          ))}
        </div>

        <div className="space-y-3 pt-4">
          <h2 className="text-lg font-semibold">Why it exists</h2>
          <p className="text-sm text-subtext leading-relaxed">
            Picking courts by hand at a busy session always ends the same way: the
            same four players together again, and someone quietly sure they have
            waited the longest. This app is the ledger that settles it - it counts
            the games, the waiting and the levels, and shows its working so the
            group can see why the next court is the next court.
          </p>
        </div>

        <p className="text-sm text-subtext leading-relaxed pt-4">
          <a href="/" className="underline hover:opacity-80">
            Back to the app
          </a>
        </p>
      </section>
    </main>
  );
}
