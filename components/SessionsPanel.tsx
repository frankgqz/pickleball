"use client";

// The by-court session browser (Frank 2026-12-08: "no session history in
// by courts mode?" - the open edge, closed). Compact mirror of
// RoundHistoryPanel's session block: list, open, continue, end, delete.
import { useEffect, useState } from "react";
import { getSessionList } from "@/app/actions";

type Props = {
  userId?: string;
  currentDbSessionId?: string;
  sessionEnded: boolean;
  refreshKey?: number;
  onLoadSession: (id: string) => void;
  onContinueSession: (id: string) => void;
  onEndSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
};

export default function SessionsPanel({
  userId,
  currentDbSessionId,
  sessionEnded,
  refreshKey,
  onLoadSession,
  onContinueSession,
  onEndSession,
  onDeleteSession,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);

  useEffect(() => {
    if (!open || !userId) return;
    let alive = true;
    setLoading(true);
    getSessionList(userId)
      .then((r) => { if (alive && r.success) setSessions(r.sessions || []); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, userId, refreshKey]);

  const count = (s: any): number => {
    const ids = s.playerIds;
    if (Array.isArray(ids)) return ids.length;
    try { const p = JSON.parse(ids); return Array.isArray(p) ? p.length : 0; } catch { return 0; }
  };

  return (
    <section className="bg-panel rounded-2xl shadow-xl p-3">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-sm font-semibold text-text">Sessions</h2>
        <button
          onClick={() => setOpen((o) => !o)}
          className="role-quiet px-2 py-0.5 text-xs"
        >
          {open ? "\u25b2 hide" : "\U0001F4C2 history"}
        </button>
      </div>

      {!userId && (
        <div className="text-xs text-subtext py-3 text-center">
          sign in to keep session history
        </div>
      )}

      {userId && open && (
        loading ? (
          <div className="text-xs text-subtext py-3 text-center">loading...</div>
        ) : sessions.length === 0 ? (
          <div className="text-xs text-subtext py-3 text-center">no past sessions</div>
        ) : (
          <div className="space-y-1">
            {[...sessions].reverse().map((s) => {
              const ended = !!s.isEnded;
              const current = s.id === currentDbSessionId;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-2 text-xs border border-line rounded-lg px-2 py-1 ${current ? "bg-muted-bg" : ""}`}
                >
                  <span className="flex-1 min-w-0 truncate text-text">
                    {s.name || "session"}{" "}
                    <span className="text-subtext">
                      {new Date(s.createdAt).toLocaleDateString()} · {count(s)}p · {(s.rounds?.length ?? 0)}g · {(s.config as any)?.format === "COURT" ? "by court" : "by round"}
                    </span>
                  </span>
                  {current ? (
                    ended ? (
                      <button
                        onClick={() => onContinueSession(s.id)}
                        className="role-quiet px-2 py-0.5 rounded-md shrink-0"
                      >
                        continue
                      </button>
                    ) : (
                      <button
                        onClick={() => onEndSession(s.id)}
                        className="role-quiet px-2 py-0.5 rounded-md shrink-0"
                      >
                        end
                      </button>
                    )
                  ) : (
                    <>
                      <button
                        onClick={() => onLoadSession(s.id)}
                        className="role-quiet px-2 py-0.5 rounded-md shrink-0"
                      >
                        open
                      </button>
                      <button
                        onClick={() => onDeleteSession(s.id)}
                        className="role-quiet px-2 py-0.5 rounded-md shrink-0"
                        title="delete this session"
                      >
                        {"×"}
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}
