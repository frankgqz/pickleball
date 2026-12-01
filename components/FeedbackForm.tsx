"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * The feedback button + dialog (Frank 2026-11-26): no name field, just a
 * message \u2014 it lands in Frank's inbox. Emoji icon to match the header's
 * house style: an envelope beside the header's home icon.
 */
export function FeedbackForm({ context }: { context?: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const send = async () => {
    const text = message.trim();
    if (!text || state === "sending") return;
    setState("sending");
    try {
      const r = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text, context }),
      });
      if (r.ok) {
        setState("sent");
        setMessage("");
        setTimeout(() => { setOpen(false); setState("idle"); }, 1400);
      } else {
        setState("error");
      }
    } catch {
      setState("error");
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="bg-muted-bg text-text px-2.5 py-1 rounded-md text-xs font-medium hover:bg-hover-bg transition-colors"
        aria-label="Send a message"
        title="send a message"
      >
        {"\u2709\uFE0F"}
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.35)" }}
          onClick={(e) => { if (e.target === e.currentTarget && state !== "sending") setOpen(false); }}
        >
          <div
            className="w-full max-w-md rounded-xl border border-line bg-muted-bg p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-semibold text-text">Send a message</div>
            <p className="text-xs text-subtext">
              Goes straight to Frank \u2014 no name needed. Sign it in the message if you like.
            </p>
            <textarea
              ref={area}
              value={message}
              onChange={(e) => { setMessage(e.target.value); if (state === "error") setState("idle"); }}
              rows={5}
              maxLength={2000}
              placeholder="What's on your mind?"
              className="w-full px-2.5 py-2 border border-line rounded-md text-sm bg-card text-text resize-y"
            />
            {/* honeypot \u2014 humans never see or fill this */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={""}
              onChange={() => {}}
              aria-hidden="true"
              className="absolute opacity-0 pointer-events-none h-0 w-0"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-subtext">
                {state === "sent" ? "Thanks \u2014 sent \u2713" : state === "error" ? "Couldn't send \u2014 try again?" : `${message.length}/2000`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setOpen(false)}
                  disabled={state === "sending"}
                  className="bg-muted-bg text-text px-3 py-1 rounded-md text-xs font-medium hover:bg-hover-bg transition-colors disabled:opacity-50"
                >
                  Close
                </button>
                <button
                  onClick={send}
                  disabled={!message.trim() || state === "sending" || state === "sent"}
                  className="bg-muted-bg text-text px-3 py-1 rounded-md text-xs font-medium hover:bg-hover-bg transition-colors disabled:opacity-50"
                >
                  {state === "sending" ? "Sending\u2026" : "Send"}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
