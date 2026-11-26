"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Cell } from "@/lib/map";
import { QUARTERS, findQuarter, isQuarterSlug } from "@/lib/quarters";
import { formatAgo } from "@/lib/time";
import type { Snapshot } from "@/lib/types";
import { CityMap } from "./city-map";
import { Feed } from "./feed";
import { QuarterSearch } from "./quarter-search";
import { ReportCard } from "./report-card";
import { useLive } from "./use-live";

const STORAGE_KEY = "jiro:quarter";
const STORAGE_EVENT = "jiro:quarter-change";

function subscribeToSaved(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
}

function readSaved(): string | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved && isQuarterSlug(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** The live part of the home page: headline, map, report card and feed. */
export function LiveCity({
  snapshot,
  cells,
  aside,
}: {
  snapshot: Snapshot;
  cells: Cell[];
  aside: ReactNode;
}) {
  const { states, events, fresh, now, connected, applyState } = useLive(snapshot);
  // The visitor's quarter is remembered in this browser only.
  const saved = useSyncExternalStore(subscribeToSaved, readSaved, () => null);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? saved;

  const select = useCallback((slug: string) => {
    setPicked(slug);
    try {
      window.localStorage.setItem(STORAGE_KEY, slug);
      window.dispatchEvent(new Event(STORAGE_EVENT));
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  }, []);

  const total = QUARTERS.length;
  const dark = QUARTERS.filter((quarter) => states[quarter.slug].status === "off").length;
  const lastFlip = events.find((event) => event.type === "flip");
  const quarter = selected ? findQuarter(selected) : undefined;

  return (
    <>
      <section className="mx-auto grid max-w-[88rem] gap-x-10 gap-y-8 px-5 pt-6 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-10">
        <div className="min-w-0 lg:pt-6">
          <p className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <span className="flex items-center gap-2 text-ink">
              <span className="live-dot" data-connected={connected} />
              {connected ? "En direct" : "Connexion…"}
            </span>
            <span>Antananarivo</span>
            {snapshot.demo && (
              <span className="rounded-full border border-line px-2 py-0.5">Démo · données simulées</span>
            )}
          </p>

          <h1 className="mt-6 text-[clamp(2.4rem,5.4vw,4.6rem)] leading-[0.98] font-semibold tracking-[-0.035em] text-balance">
            {dark === 0 ? (
              <>Toute la ville a du courant.</>
            ) : (
              <>
                <span className="tabular mr-3 inline-block align-[-0.06em] text-[2.1em] leading-[0.8] font-bold tracking-[-0.06em]">
                  {dark}
                </span>
                quartier{dark > 1 ? "s" : ""} sur {total} {dark > 1 ? "sont" : "est"} dans le noir.
              </>
            )}
          </h1>

          <div
            className="mt-7 flex gap-[3px]"
            role="img"
            aria-label={`${total - dark} quartiers avec courant, ${dark} sans courant.`}
          >
            {QUARTERS.map((item) => (
              <span
                key={item.slug}
                className={`h-5 flex-1 rounded-full transition-colors duration-700 ${
                  states[item.slug].status === "on" ? "bg-amber" : "bg-ink"
                }`}
              />
            ))}
          </div>

          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted">
            Jiro suit les délestages quartier par quartier, à partir des signalements des habitants.
            Un quartier ne bascule que lorsqu’un deuxième habitant confirme.
            {lastFlip && (
              <span className="tabular text-ink">
                {" "}
                Dernier changement : {findQuarter(lastFlip.quarter)?.name},{" "}
                {lastFlip.kind === "cut" ? "coupé" : "rétabli"} {formatAgo(lastFlip.at, now)}.
              </span>
            )}
          </p>
        </div>

        <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="rounded-[2rem] bg-plate p-3 sm:p-5">
            <CityMap
              cells={cells}
              states={states}
              fresh={fresh}
              now={now}
              selected={selected}
              onSelect={select}
            />
            <div className="eyebrow flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3 pt-1 pb-2 text-plate-muted">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px] bg-amber" /> Courant
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px] border border-plate-line bg-plate-2" /> Coupé
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[3px] bg-[repeating-linear-gradient(45deg,#fff3d6_0_2px,transparent_2px_4px)]" />{" "}
                  À confirmer
                </span>
              </div>
              <span>Carte schématique · positions approximatives</span>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-2 lg:self-end">
          <QuarterSearch onSelect={select} />
          {quarter ? (
            <ReportCard
              key={quarter.slug}
              quarter={quarter}
              state={states[quarter.slug]}
              now={now}
              demo={snapshot.demo}
              onState={applyState}
            />
          ) : (
            <div className="rounded-[1.75rem] border border-dashed border-line p-6 text-muted">
              <p className="text-lg font-medium text-ink">Votre quartier est-il coupé ?</p>
              <p className="mt-1">
                Touchez-le sur la carte ou cherchez son nom pour voir son état et le signaler. Sans compte, en un
                geste.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto mt-20 grid max-w-[88rem] gap-x-10 gap-y-14 px-5 sm:px-8 lg:mt-28 lg:grid-cols-2">
        <div className="min-w-0">
          <h2 className="text-3xl font-semibold tracking-tight">Fil en direct</h2>
          <p className="mt-2 mb-6 text-muted">Chaque signalement et chaque bascule, à la seconde où ils arrivent.</p>
          <Feed events={events} />
        </div>
        {aside}
      </section>
    </>
  );
}
