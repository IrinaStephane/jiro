import Link from "next/link";
import { findQuarter } from "@/lib/quarters";
import { formatClock } from "@/lib/time";
import type { FeedEvent } from "@/lib/types";

function describe(event: FeedEvent): string {
  if (event.type === "flip") return event.kind === "cut" ? "coupure confirmée" : "courant rétabli";
  return event.kind === "cut" ? "signalement « coupé »" : "signalement « revenu »";
}

/** Latest events, newest first. */
export function Feed({ events, limit = 10, showQuarter = true }: { events: FeedEvent[]; limit?: number; showQuarter?: boolean }) {
  if (events.length === 0) {
    return <p className="py-6 text-muted">Aucun signalement pour le moment.</p>;
  }
  return (
    <ol className="divide-y divide-line border-y border-line">
      {events.slice(0, limit).map((event) => {
        const flip = event.type === "flip";
        const quarter = findQuarter(event.quarter);
        return (
          <li key={event.id} className="feed-row flex items-center gap-3 py-3">
            <time className="eyebrow tabular w-11 shrink-0 text-muted" dateTime={new Date(event.at).toISOString()}>
              {formatClock(event.at)}
            </time>
            <span
              aria-hidden
              className={`size-2.5 shrink-0 rounded-full ${
                event.kind === "cut" ? "bg-ink" : "bg-amber"
              } ${flip ? "" : "scale-[0.6] opacity-60"}`}
            />
            <p className={`min-w-0 flex-1 truncate ${flip ? "font-semibold" : "text-muted"}`}>
              {showQuarter && quarter && (
                <>
                  <Link href={`/q/${quarter.slug}`} className="text-ink hover:underline">
                    {quarter.name}
                  </Link>
                  <span aria-hidden> · </span>
                </>
              )}
              {describe(event)}
            </p>
            {event.source === "sim" && <span className="eyebrow shrink-0 text-muted">simulé</span>}
          </li>
        );
      })}
    </ol>
  );
}
