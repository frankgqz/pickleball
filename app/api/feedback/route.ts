import { NextResponse } from "next/server";

/**
 * Feedback \u2192 Frank's inbox (Frank 2026-11-26): no name, just the message.
 * Sends through the shared Resend account (the fgg/ggagency workers' key),
 * from: "Pickleball Feedback <feedback@frankg.com.au>" to frankgqz@gmail.com
 * (his primary machinery-alert inbox).
 * Guards: honeypot drop, length cap, origin check, best-effort per-IP rate
 * limit \u2014 this endpoint is public and unauthenticated, so it is abuse-shaped.
 */

const MAX = 2000;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= MAX_PER_WINDOW) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  return false;
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin") ?? "";
  if (origin && !/^https:\/\/([a-z0-9-]+\.)*(gqz\.app|frankg\.com\.au)$/i.test(origin)) {
    return NextResponse.json({ error: "bad origin" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  if (body.website) return NextResponse.json({ ok: true }); // honeypot: silently drop

  const message = String(body.message ?? "").trim();
  const context = String(body.context ?? "").trim().slice(0, 300);
  if (!message || message.length > MAX) {
    return NextResponse.json({ error: "message must be 1-" + MAX + " characters" }, { status: 400 });
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "slow down a little \u2014 try again soon" }, { status: 429 });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "mail not configured" }, { status: 503 });
  }

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      from: "Pickleball Feedback <feedback@frankg.com.au>",
      to: ["frankgqz@gmail.com"],
      subject: "Pickleball feedback \u2014 " + message.slice(0, 40),
      text: message + (context ? "\n\n\u2014\n" + context : ""),
    }),
  });
  if (!r.ok) {
    return NextResponse.json({ error: "send failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
