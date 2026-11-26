/**
 * Time helpers. Antananarivo is on East Africa Time: UTC+3 all year, no
 * daylight saving, so a fixed offset is exact.
 */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const CITY_TIME_ZONE = "Indian/Antananarivo";
const CITY_OFFSET = 3 * HOUR;

/** Start (epoch ms) of the local day that contains `t`. */
export function localDayStart(t: number): number {
  return Math.floor((t + CITY_OFFSET) / DAY) * DAY - CITY_OFFSET;
}

/** Local hour of the day, 0 to 23. */
export function localHour(t: number): number {
  return Math.floor((((t + CITY_OFFSET) % DAY) + DAY) % DAY / HOUR);
}

/** "45 min", "2 h 05", "3 j 4 h". */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  if (minutes < 1) return "moins d’1 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${String(minutes % 60).padStart(2, "0")}`;
  const days = Math.floor(hours / 24);
  return `${days} j ${hours % 24} h`;
}

/** "à l’instant", "il y a 4 min", "il y a 2 h". */
export function formatAgo(at: number, now: number): string {
  const delta = now - at;
  if (delta < 45_000) return "à l’instant";
  if (delta < HOUR) return `il y a ${Math.max(1, Math.round(delta / MINUTE))} min`;
  if (delta < DAY) return `il y a ${Math.round(delta / HOUR)} h`;
  return `il y a ${Math.round(delta / DAY)} j`;
}

/** Hours with one decimal, French decimal comma: "12,5 h". */
export function formatHours(ms: number): string {
  const hours = ms / HOUR;
  const text = hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1).replace(".", ",");
  return `${text} h`;
}

const clock = new Intl.DateTimeFormat("fr-FR", {
  timeZone: CITY_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const weekday = new Intl.DateTimeFormat("fr-FR", { timeZone: CITY_TIME_ZONE, weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("fr-FR", {
  timeZone: CITY_TIME_ZONE,
  day: "numeric",
  month: "short",
});

/** Local clock time, "18:42". */
export function formatClock(t: number): string {
  return clock.format(t);
}

/** "lun." */
export function formatWeekday(t: number): string {
  return weekday.format(t);
}

/** "23 nov." */
export function formatDayMonth(t: number): string {
  return dayMonth.format(t);
}
