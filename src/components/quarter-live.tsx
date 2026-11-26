"use client";

import type { Quarter } from "@/lib/quarters";
import type { FeedEvent, QuarterState } from "@/lib/types";
import { Feed } from "./feed";
import { ReportCard } from "./report-card";
import { useLive } from "./use-live";

/** Live status and latest events of one quarter. */
export function QuarterLive({
  quarter,
  state,
  events,
  now,
  demo,
}: {
  quarter: Quarter;
  state: QuarterState;
  events: FeedEvent[];
  now: number;
  demo: boolean;
}) {
  const live = useLive({ now, demo, quarters: [state], events }, quarter.slug);
  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-2">
      <ReportCard
        quarter={quarter}
        state={live.states[quarter.slug]}
        now={live.now}
        demo={demo}
        onState={live.applyState}
        detailLink={false}
        title="État actuel"
      />
      <div className="min-w-0">
        <h2 className="eyebrow mb-3 text-muted">Derniers événements</h2>
        <Feed events={live.events} limit={5} showQuarter={false} />
      </div>
    </div>
  );
}
