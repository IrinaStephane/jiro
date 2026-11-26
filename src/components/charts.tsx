import Link from "next/link";
import { findQuarter } from "@/lib/quarters";
import { riskiestWindow } from "@/lib/stats";
import { DAY, formatClock, formatDayMonth, formatDuration, formatHours, formatWeekday } from "@/lib/time";
import type { HourMatrixRow, RankingRow } from "@/lib/types";

/** Sequential ramp, one hue, light to dark: pale straw, amber, deep brown. */
const HEAT = [
  [239, 230, 210],
  [244, 184, 66],
  [176, 100, 0],
  [58, 30, 0],
];

function heat(t: number): string {
  const clamped = Math.min(1, Math.max(0, t));
  const position = clamped * (HEAT.length - 1);
  const index = Math.min(HEAT.length - 2, Math.floor(position));
  const mix = position - index;
  const channel = (i: number) => Math.round(HEAT[index][i] + (HEAT[index + 1][i] - HEAT[index][i]) * mix);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}

const percent = (value: number) => `${Math.round(value * 100)} %`;

/** Heat map: share of the quarters without power, per day and per hour. */
export function HourMatrix({ rows }: { rows: HourMatrixRow[] }) {
  const values = rows.flatMap((row) => row.hours).filter((value): value is number => value !== null);
  const max = Math.max(0.1, Math.ceil(Math.max(0, ...values) * 20) / 20);

  return (
    <figure>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[44rem] table-fixed border-separate border-spacing-[3px]">
          <caption className="sr-only">
            Part des quartiers sans courant, par jour et par heure, sur les {rows.length} derniers jours.
          </caption>
          <thead>
            <tr>
              <td className="w-20" />
              {Array.from({ length: 24 }, (_, hour) => (
                <th key={hour} scope="col" className="eyebrow tabular pb-1 text-center font-normal text-muted">
                  <span className={hour % 3 === 0 ? "" : "sr-only"}>{hour} h</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.dayStart}>
                <th scope="row" className="eyebrow w-20 pr-2 text-left font-normal whitespace-nowrap text-muted">
                  {formatWeekday(row.dayStart)} {formatDayMonth(row.dayStart).replace(/\s.*/, "")}
                </th>
                {row.hours.map((value, hour) => (
                  <td
                    key={hour}
                    title={
                      value === null
                        ? undefined
                        : `${formatWeekday(row.dayStart)} ${formatDayMonth(row.dayStart)}, ${hour} h : ${percent(value)} des quartiers sans courant`
                    }
                    className="h-8 rounded-[5px] outline-ink hover:outline-2"
                    style={
                      value === null
                        ? { boxShadow: "inset 0 0 0 1px var(--line)" }
                        : { background: heat(value / max) }
                    }
                  >
                    <span className="sr-only">{value === null ? "à venir" : percent(value)}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="eyebrow mt-4 flex flex-wrap items-center gap-3 text-muted">
        <span>0 %</span>
        <span
          aria-hidden
          className="h-2.5 w-40 rounded-full"
          style={{ background: `linear-gradient(90deg, ${[0, 0.33, 0.66, 1].map(heat).join(", ")})` }}
        />
        <span>{percent(max)} des quartiers sans courant</span>
        <span className="ml-auto">Heure d’Antananarivo</span>
      </figcaption>
    </figure>
  );
}

/** Quarters with the most time without power. */
export function Ranking({ rows, days, limit = 8 }: { rows: RankingRow[]; days: number; limit?: number }) {
  const top = rows.slice(0, limit);
  const max = top[0]?.offMs ?? 1;
  return (
    <div className="min-w-0">
      <h2 className="text-3xl font-semibold tracking-tight">Les plus touchés</h2>
      <p className="mt-2 mb-6 text-muted">Heures sans courant sur les {days} derniers jours.</p>
      {top.length === 0 ? (
        <p className="py-6 text-muted">Aucune coupure enregistrée sur la période.</p>
      ) : (
        <ol className="space-y-3.5">
          {top.map((row, index) => {
            const quarter = findQuarter(row.slug);
            if (!quarter) return null;
            return (
              <li key={row.slug}>
                <Link href={`/q/${row.slug}`} className="group block">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium group-hover:underline">
                      <span className="eyebrow tabular mr-3 text-muted">{String(index + 1).padStart(2, "0")}</span>
                      {quarter.name}
                    </span>
                    <span className="tabular text-sm text-muted">
                      <span className="font-semibold text-ink">{formatHours(row.offMs)}</span> · {row.cuts} coupure
                      {row.cuts > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-paper-2">
                    <div
                      className="h-full rounded-full bg-ink transition-[width] duration-700"
                      style={{ width: `${Math.max(2, (row.offMs / max) * 100)}%` }}
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** One row per day: a 24 hour track with the outages drawn on it. */
export function DayTimeline({ days }: { days: { dayStart: number; segments: { start: number; end: number }[] }[] }) {
  return (
    <div>
      <ol className="space-y-2">
        {days.map((day) => {
          const total = day.segments.reduce((sum, segment) => sum + segment.end - segment.start, 0);
          return (
            <li key={day.dayStart} className="grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] items-center gap-3">
              <span className="eyebrow text-muted">
                {formatWeekday(day.dayStart)} {formatDayMonth(day.dayStart).replace(/\s.*/, "")}
              </span>
              <div className="relative h-7 overflow-hidden rounded-md bg-paper-2">
                {[6, 12, 18].map((hour) => (
                  <span
                    key={hour}
                    aria-hidden
                    className="absolute inset-y-0 w-px bg-line"
                    style={{ left: `${(hour / 24) * 100}%` }}
                  />
                ))}
                {day.segments.map((segment) => (
                  <span
                    key={segment.start}
                    title={`Coupé de ${formatClock(segment.start)} à ${formatClock(segment.end)} (${formatDuration(segment.end - segment.start)})`}
                    className="absolute inset-y-0 min-w-[2px] rounded-[3px] bg-ink hover:bg-amber-ink"
                    style={{
                      left: `${((segment.start - day.dayStart) / DAY) * 100}%`,
                      width: `${((segment.end - segment.start) / DAY) * 100}%`,
                    }}
                  >
                    <span className="sr-only">
                      Coupé de {formatClock(segment.start)} à {formatClock(segment.end)}
                    </span>
                  </span>
                ))}
              </div>
              <span className="tabular text-right text-sm text-muted">{total > 0 ? formatHours(total) : "—"}</span>
            </li>
          );
        })}
      </ol>
      <div className="eyebrow mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)_4rem] gap-3 text-muted" aria-hidden>
        <span />
        <div className="relative h-4">
          {[0, 6, 12, 18, 24].map((hour) => (
            <span
              key={hour}
              className={`absolute whitespace-nowrap ${hour === 0 ? "" : hour === 24 ? "-translate-x-full" : "-translate-x-1/2"}`}
              style={{ left: `${(hour / 24) * 100}%` }}
            >
              {hour} h
            </span>
          ))}
        </div>
        <span />
      </div>
    </div>
  );
}

/** Share of the time without power at each hour of the day. */
export function RiskBars({ risk }: { risk: number[] }) {
  const max = Math.max(0.05, ...risk);
  const window = riskiestWindow(risk, 3);
  const inWindow = (hour: number) => window.mean > 0 && (hour - window.hour + 24) % 24 < 3;
  return (
    <figure>
      <div className="flex h-36 items-end gap-[3px]" role="img" aria-label="Part du temps sans courant selon l’heure de la journée.">
        {risk.map((value, hour) => (
          <div
            key={hour}
            title={`${hour} h – ${hour + 1} h : sans courant ${percent(value)} du temps`}
            className="group flex h-full flex-1 items-end"
          >
            <div
              className={`w-full rounded-t-[4px] group-hover:opacity-80 ${inWindow(hour) ? "bg-ink" : "bg-paper-3"}`}
              style={{ height: `${Math.max(1.5, (value / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="eyebrow mt-2 flex justify-between text-muted" aria-hidden>
        {[0, 6, 12, 18, 23].map((hour) => (
          <span key={hour}>{hour} h</span>
        ))}
      </div>
      <figcaption className="mt-4 text-muted">
        {window.mean > 0 ? (
          <>
            Créneau le plus risqué :{" "}
            <strong className="font-semibold text-ink">
              {window.hour} h – {(window.hour + 3) % 24} h
            </strong>
            , sans courant {percent(window.mean)} du temps en moyenne.
          </>
        ) : (
          "Aucune coupure enregistrée sur la période."
        )}
      </figcaption>
    </figure>
  );
}
