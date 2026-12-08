"use client";

import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from './ThemeProvider'

// No mounted gate (2026-12-04): the old `if (!mounted) return Loading...`
// kept EVERYTHING out of the server HTML - the empty-shell bug that made
// the page invisible to search. Both providers are SSR-safe (context
// only; the theme-init script owns the first paint), so children render
// on the server and the app's client chunk simply arrives after.
export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider>
        {children}
      </ThemeProvider>
    </SessionProvider>
  );
}

