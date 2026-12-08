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
              </main>
    </>
  );
}
