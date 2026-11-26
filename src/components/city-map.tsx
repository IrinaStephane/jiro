"use client";

import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/map";
import type { Cell } from "@/lib/map";
import type { QuarterState } from "@/lib/types";
import { statusLine } from "./report-card";
import { activePending } from "./use-live";

/** How long a change of status keeps its "just happened" animation flag. */
const FRESH_FOR = 20_000;

export function CityMap({
  cells,
  states,
  fresh,
  now,
  selected,
  onSelect,
}: {
  cells: Cell[];
  states: Record<string, QuarterState>;
  fresh: Record<string, number>;
  now: number;
  selected: string | null;
  onSelect: (slug: string) => void;
}) {
  const lit = cells.filter((cell) => states[cell.slug].status === "on");
  const pending = cells.filter((cell) => activePending(states[cell.slug], now));
  const selectedCell = cells.find((cell) => cell.slug === selected);

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="group"
      aria-label="Carte schématique des quartiers d’Antananarivo. Chaque cellule est un quartier."
      className="on-plate mx-auto block h-auto max-h-[min(80dvh,46rem)] w-full"
    >
      <defs>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <pattern id="stripes" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="9" fill="#fff3d6" />
        </pattern>
      </defs>

      <g>
        {cells.map((cell) => {
          const state = states[cell.slug];
          const isFresh = now - (fresh[cell.slug] ?? 0) < FRESH_FOR;
          return (
            <path
              key={cell.slug}
              d={cell.path}
              className="cell"
              data-status={state.status}
              data-fresh={isFresh}
              fillOpacity={state.status === "on" ? 0.8 + cell.tone * 0.2 : 1}
              role="button"
              tabIndex={0}
              aria-pressed={selected === cell.slug}
              aria-label={`${cell.name} — ${statusLine(state, now)}`}
              onClick={() => onSelect(cell.slug)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(cell.slug);
                }
              }}
            >
              <title>{`${cell.name} — ${statusLine(state, now)}`}</title>
            </path>
          );
        })}
      </g>

      {/* Light that spills from the lit quarters onto their dark neighbours. */}
      <g filter="url(#glow)" opacity="0.5" style={{ mixBlendMode: "screen", pointerEvents: "none" }} aria-hidden>
        {lit.map((cell) => (
          <path key={cell.slug} d={cell.path} fill="#ff9d0a" />
        ))}
      </g>

      <g aria-hidden>
        {pending.map((cell) => (
          <path key={cell.slug} d={cell.path} fill="url(#stripes)" className="cell-pending" />
        ))}
      </g>

      <g aria-hidden>
        {cells.map(
          (cell) =>
            cell.label && (
              <text
                key={cell.slug}
                x={cell.x}
                y={cell.y}
                className="cell-label max-sm:hidden"
                fill={states[cell.slug].status === "on" ? "#3a2500" : "#a2967f"}
              >
                {cell.name}
              </text>
            ),
        )}
      </g>

      {selectedCell && (
        <path
          d={selectedCell.path}
          fill="none"
          stroke="#fff8e8"
          strokeWidth="3"
          strokeLinejoin="round"
          pointerEvents="none"
          aria-hidden
        />
      )}
    </svg>
  );
}
