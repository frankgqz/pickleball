"use client";
// A plain import - NOT next/dynamic (2026-12-08): the dynamic chunk had a
// load gap at hydration (server HTML -> empty -> chunk lands = the app
// area blinking, 85k px twice, caught by frame diff). The main bundle
// carries the app, so SSR + hydration paint the same code = no gap. The
// app still runs entirely client-side.
import MainApp from "./MainApp";
export default function ClientWrapper() {
  return <MainApp />;
}