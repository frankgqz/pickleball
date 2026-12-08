export const dynamic = 'force-dynamic';
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
// The theme's five families SELF-HOSTED (Frank 2026-12-08: "keep the crayon
// in the room"): next/font downloads them at build and preloads them, so
// the page paints in the real lettering - no external stylesheet, no
// swap reflow. display:block = if a face is somehow slow, the text waits
// rather than jumping. Family names match theme.ts's stacks unchanged.
import {
  Bellota,
  Fredericka_the_Great,
  JetBrains_Mono,
  Shantell_Sans,
  Source_Sans_3,
} from "next/font/google";

const bellota = Bellota({ weight: ["300", "400", "700"], subsets: ["latin"], display: "block", variable: "--font-bellota" });
const fredericka = Fredericka_the_Great({ weight: "400", subsets: ["latin"], display: "block", variable: "--font-fredericka" });
const jetbrains = JetBrains_Mono({ weight: ["400", "500", "700"], subsets: ["latin"], display: "block", variable: "--font-jetbrains" });
const shantell = Shantell_Sans({ subsets: ["latin"], display: "block", variable: "--font-shantell" });
const sourceSans = Source_Sans_3({ subsets: ["latin"], display: "block", variable: "--font-sourcesans3" });
import Providers from "./Providers";  // ADD THIS
import { cookies } from "next/headers";
//import '@gqz/theme/theme.css'
import "./globals.css";
import Script from 'next/script'


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE = "https://pickleball.gqz.app";
const TITLE = "Pickleball Court Queue \u2014 fair rotation for club sessions";
const DESCRIPTION =
  "Free pickleball session manager: a live court queue showing who plays next and why \u2014 plus rounds, scores, standings and DUPR-aware matching.";

// The SEO kit (2026-12-04): the app mounts client-side only (ssr:false in
// ClientWrapper), so this metadata + the content shell in page.tsx are
// what search engines and link previews actually read.
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(SITE),
    title: { default: TITLE, template: "%s \u00b7 Pickleball Court Queue" },
    description: DESCRIPTION,
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      url: SITE,
      siteName: "Pickleball Court Queue",
      title: TITLE,
      description: DESCRIPTION,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Pickleball Court Queue" }],
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: DESCRIPTION,
      images: ["/og.png"],
    },
  };
}

// theme-color lives in the viewport export (Next 14+), matched to the two
// system themes the theme-init script picks between
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1a120b" },
    { media: "(prefers-color-scheme: dark)", color: "#131316" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // One source of truth for the theme (2026-12-08): the pre-paint script
  // reads the cookie, and now the server does too - so the SSR'd markup
  // (the theme toggle's swell, the first paint) MATCHES the client's and
  // nothing reconfigures after hydration. The legacy map mirrors the
  // inline script + storage.ts.
  const cookieTheme = (await cookies()).get("gqz-theme")?.value ?? "";
  const LEGACY: Record<string, string> = { dark: "night", ink: "onigiri", sky: "bubble", matcha: "onsen" };
  const VALID = ["wood", "night", "bubble", "onsen", "onigiri"];
  const mapped = LEGACY[cookieTheme] ?? cookieTheme;
  const initialTheme = VALID.includes(mapped) ? mapped : undefined;
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bellota.variable} ${fredericka.variable} ${jetbrains.variable} ${shantell.variable} ${sourceSans.variable} h-full antialiased`}
    >
      <head>
        {/* theme fonts self-host via next/font (preloaded) - the external
            stylesheet retired with the font-in-the-box change */}
        <Script id="theme-init" strategy="beforeInteractive">
          {`(function(){
            var m = document.cookie.match(/(?:^|;\\s*)gqz-theme=([^;]+)/);
            var saved = m ? decodeURIComponent(m[1]) : null;
            var sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            if (saved === 'dark') saved = 'night';
            if (saved === 'ink') saved = 'onigiri';
            if (saved === 'sky') saved = 'bubble';
            if (saved === 'matcha') saved = 'onsen';
            var theme = saved || (sysDark ? 'night' : 'wood');
            document.documentElement.setAttribute('data-theme', theme);
          })();`}
        </Script>
      </head>
      <body className="min-h-full flex flex-col">
        <Providers initialTheme={initialTheme as never}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
