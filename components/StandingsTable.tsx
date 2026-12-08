"use client";

import React, { useMemo, useState } from "react";
import { StandingsEntry } from "@/components/Types";

interface Props {
  standings: StandingsEntry[];
  onRegenerateByes?: () => void;
  pairMap?: Record<string, string>;

  // Optional external control (parent can pass these to control sorting)
  sortColumn?: string;
  sortDirection?: "asc" | "desc";
  onSortChange?: (column: string) => void;
  mode?: "round" | "court";
  courtScore?: Record<string, number>;
}

export default function StandingsTable({
  standings,
  onRegenerateByes,
  pairMap,
  sortColumn: externalSortColumn,
  sortDirection: externalSortDirection,
  onSortChange,
  mode = "round",
  courtScore,
}: Props) {
  // Internal fallback sort state when not externally controlled
  const [internalSortColumn, setInternalSortColumn] = useState<string>("seedTotal");
  // court mode: sort by the visible Score column (verify pass 2026-11-04)
  const [internalSortDirection, setInternalSortDirection] = useState<"asc" | "desc">("asc");

  const sortColumn = externalSortColumn ?? (mode === "court" && internalSortColumn === "seedTotal" ? "score" : internalSortColumn);
  const sortDirection = externalSortDirection ?? internalSortDirection;

  const headerClick = (col: string) => {
    // If parent provided onSortChange, call it and let parent handle toggling
    if (onSortChange) {
      onSortChange(col);
      return;
    }

    // Uncontrolled/toggle behavior
    if (col === internalSortColumn) {
      setInternalSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setInternalSortColumn(col);
      setInternalSortDirection("asc");
    }
  };

  const getSortIcon = (col: string) => (sortColumn === col ? (sortDirection === "asc" ? " ↑" : " ↓") : "");

  // compute derived fields (seedTotal, byeTotal, pointDiff, ptsPct, winPct)
  const computed = useMemo(() => {
    return standings.map((entry) => {
      const seedTotal = (entry.seed || 0) + (entry.seedAdjustment || 0);
      const byeBase = entry.byeBase || 0;
      const byeCount = entry.byeCount || 0;
      const sitOutCount = entry.sitOutCount || 0;
      const byeMod = entry.byeMod || 0;
      const byeTotal = byeBase + byeCount + sitOutCount * 0.5 + byeMod;
      const pointsFor = entry.pointsFor || 0;
      const pointsAgainst = entry.pointsAgainst || 0;
      const pointDiff = pointsFor - pointsAgainst;
      const ptsPct = pointsFor + pointsAgainst > 0 ? (pointsFor / (pointsFor + pointsAgainst)) * 100 : 50;
      const matchesPlayed = (entry.wins || 0) + (entry.losses || 0);
      const winPct = matchesPlayed > 0 ? ((entry.wins || 0) / matchesPlayed) * 100 : 0;

      return { ...entry, seedTotal, byeTotal, pointDiff, ptsPct, winPct, score: (courtScore || {})[entry.id] };
    });
  }, [standings, courtScore]);

  const sorted = useMemo(() => {
    const list = [...computed];
    list.sort((a, b) => {
      let aVal: number | string = 0;
      let bVal: number | string = 0;

      switch (sortColumn) {
        case "name":
          aVal = a.name.toLowerCase();
          bVal = b.name.toLowerCase();
          break;
        case "seedTotal":
          aVal = a.seedTotal;
          bVal = b.seedTotal;
          break;
        case "score":
          // gaps ascend: 0 = next on court first (Frank 2026-12-08)
          return ((a as any).score ?? 0) - ((b as any).score ?? 0);
        case "wins":
          aVal = a.wins || 0;
          bVal = b.wins || 0;
          break;
        case "losses":
          aVal = a.losses || 0;
          bVal = b.losses || 0;
          break;
        case "winPct":
          aVal = a.winPct || 0;
          bVal = b.winPct || 0;
          break;
        case "pointsFor":
          aVal = a.pointsFor || 0;
          bVal = b.pointsFor || 0;
          break;
        case "pointsAgainst":
          aVal = a.pointsAgainst || 0;
          bVal = b.pointsAgainst || 0;
          break;
        case "pointDiff":
          aVal = a.pointDiff;
          bVal = b.pointDiff;
          break;
        case "ptsPct":
          aVal = a.ptsPct;
          bVal = b.ptsPct;
          break;
        case "byeTotal":
          aVal = a.byeTotal;
          bVal = b.byeTotal;
          break;
        case "byeCount":
          aVal = a.byeCount || 0;
          bVal = b.byeCount || 0;
          break;
        default:
          aVal = a.seedTotal;
          bVal = b.seedTotal;
      }

      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortDirection === "asc" ? (aVal as string).localeCompare(bVal as string) : (bVal as string).localeCompare(aVal as string);
      }
      return sortDirection === "asc" ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    });
    return list;
  }, [computed, sortColumn, sortDirection]);

  return (
    <section className="bg-panel rounded-2xl shadow-xl p-4">
      <div className="flex justify-between items-center mb-3">
        <h2 className="text-base font-bold text-text">📊 Standings</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={onRegenerateByes}
            className="px-2.5 py-1 bg-muted-bg text-red-600 rounded-lg text-sm hover:bg-hover-bg border border-red-300"
            title="Regen bye base scores"
          >
            🎲 Regen Bye
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="text-subtext text-center py-6 text-sm">Add players to see standings</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="bg-muted-bg">
                <th
                  className="px-2.5 md:px-3 lg:px-4 py-1 text-left cursor-pointer hover:bg-hover-bg w-[1%] md:w-auto"
                  onClick={() => headerClick("name")}
                >
                  Name{getSortIcon("name")}
                </th>

                <th
                  className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap"
                  onClick={() => headerClick("wins")}
                >
                  W{getSortIcon("wins")}
                </th>

                <th
                  className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap"
                  onClick={() => headerClick("losses")}
                >
                  L{getSortIcon("losses")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center w-[1%] whitespace-nowrap" onClick={() => headerClick("winPct")}>
                  Win%{getSortIcon("winPct")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("pointsFor")}>
                  PF{getSortIcon("pointsFor")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("pointsAgainst")}>
                  PA{getSortIcon("pointsAgainst")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("pointDiff")}>
                  +/-{getSortIcon("pointDiff")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("ptsPct")}>
                  Pts%{getSortIcon("ptsPct")}
                </th>

                {mode !== "court" && (<>
                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("byeCount")}>
                  Byes{getSortIcon("byeCount")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("byeTotal")} title="Total bye score">
                  Bye{getSortIcon("byeTotal")}
                </th>

                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("seedTotal")} title="Seed after wins and losses (initial + adjustments)">
                  Seed{getSortIcon("seedTotal")}
                </th>
                </>)}
                {mode === "court" && (
                <th className="px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-pointer hover:bg-hover-bg w-[1%] whitespace-nowrap" onClick={() => headerClick("score")} title="the queue score (stable: games, sits, level)">
                  Score{getSortIcon("score")}
                </th>
                )}
              </tr>
            </thead>

            <tbody>
              {sorted.map((entry) => {
                const partnerId = pairMap?.[entry.id];
                const partner: any = partnerId && pairMap?.[partnerId] === entry.id
                  ? computed.find((c: any) => c.id === partnerId)
                  : undefined;
                // paired rows show the PAIR MEAN for both values (Frank's rule)
                const seedTotal = partner ? (entry.seedTotal + (partner.seedTotal ?? 0)) / 2 : entry.seedTotal;
                const byeTotal = partner ? (entry.byeTotal + (partner.byeTotal ?? 0)) / 2 : entry.byeTotal;
                const pointDiff = entry.pointDiff;
                const ptsPctVal = entry.ptsPct;
                const winPct = (entry as any).winPct ?? 0;
                return (
                  <tr key={entry.id} className="border-t hover:bg-hover-bg">
                    <td className="px-2.5 md:px-3 lg:px-4 py-1"><div className="flex items-center gap-1 min-w-0" title={entry.name}><span className="font-medium truncate max-w-[16ch] md:max-w-[17ch] lg:max-w-[20ch]">{entry.name}</span>{partner ? <span className="flex-none text-[11px] leading-none" title={`teammates: ${partner.name}`}>🤝</span> : null}</div></td>

                    <td className="px-2.5 md:px-3 lg:px-5 py-1 text-center text-green-600">{entry.wins || 0}</td>
                    <td className="px-2.5 md:px-3 lg:px-5 py-1 text-center text-red-500">{entry.losses || 0}</td>
                    <td className="px-2.5 md:px-3 lg:px-5 py-1 text-center text-text">{String(Math.round(winPct))}%</td>

                    <td className="px-2.5 md:px-3 lg:px-5 py-1 text-center">{entry.pointsFor || 0}</td>
                    <td className="px-2.5 md:px-3 lg:px-5 py-1 text-center">{entry.pointsAgainst || 0}</td>

                    <td className={`px-2.5 md:px-3 lg:px-5 py-1 text-center ${pointDiff >= 0 ? "text-green-600" : "text-red-600"}`}>{pointDiff >= 0 ? "+" : ""}{pointDiff}</td>

                    <td className="px-1 md:px-2 lg:px-3.5 py-1 text-center"><span className={ptsPctVal >= 50 ? "text-green-600" : "text-subtext"}>{ptsPctVal.toFixed(0)}%</span></td>

                    {mode !== "court" && (<>
                    <td className="px-1 md:px-2 lg:px-3.5 py-1 text-center"><span className="accent-text">{entry.byeCount || 0}</span></td>

                    <td className={`px-1 md:px-2 lg:px-3.5 py-1 text-center ${partner ? "accent-text" : byeTotal >= 0 ? "text-blue-600" : "text-orange-600"}`} title={`bye breakdown:\nbase: ${(entry.byeBase || 0).toFixed(2)}\n+ ${entry.byeCount || 0} byes\n+ ${((entry.sitOutCount || 0) * 0.5).toFixed(2)} sitBonus\n+ ${(entry.byeMod || 0).toFixed(2)} Other`}>{byeTotal >= 0 ? "+" : ""}{byeTotal.toFixed(2)}</td>

                    <td className={`px-1 md:px-2 lg:px-3.5 py-1 text-center cursor-help ${partner ? "accent-text" : "text-blue-600"}`} title={`Seed history:\ninitial seed: ${(entry.seed || 0).toFixed(2)}\n${entry.orderHistory.length > 0 ? "Changes:" : "No changes yet"}\n${entry.orderHistory.map((h) => `R${h.round}: ${h.change >= 0 ? "+" : ""}${h.change.toFixed(2)} (${h.reason})`).join("\n")}\ncurrent adjustment: ${(entry.seedAdjustment || 0) >= 0 ? "+" : ""}${(entry.seedAdjustment || 0).toFixed(2)}`}>{seedTotal.toFixed(2)}</td>
                    </>)}
                    {mode === "court" && (
                    <td className="px-1 md:px-2 lg:px-3.5 py-1 text-center text-text">{((entry as any).score ?? 0).toFixed(1)}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
