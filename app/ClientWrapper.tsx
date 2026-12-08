"use client";
import dynamic from "next/dynamic";
// A Client Component - but SSR is ON (2026-12-04): with ssr:false the app
// area painted at 0px and the mount shoved the content block down = the
// CLS 1.0 Lighthouse failure. The app still runs entirely client-side;
// SSR just emits its first paint. localStorage is isBrowser-guarded.
const MainApp = dynamic(() => import("./MainApp"));
export default function ClientWrapper() {
  return <MainApp />;
}