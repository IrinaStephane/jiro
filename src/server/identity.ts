/**
 * Anonymous reporters. Jiro has no accounts: a reporter is a random cookie.
 * Only keyed hashes of the cookie and of the IP address are stored, so the
 * database holds no identifier that can be linked back to a person.
 */

import { createHmac, randomUUID } from "node:crypto";
import { config } from "./config";

export const REPORTER_COOKIE = "jiro_id";
export const REPORTER_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function hash(scope: string, value: string): string {
  return createHmac("sha256", config.secret).update(`${scope}:${value}`).digest("hex").slice(0, 32);
}

export function newReporterId(): string {
  return randomUUID();
}

export function hashReporter(cookieValue: string): string {
  return hash("reporter", cookieValue);
}

/** Hash of the client address taken from the proxy headers, when present. */
export function hashIp(headers: Headers): string | undefined {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || headers.get("x-real-ip") || undefined;
  return address ? hash("ip", address) : undefined;
}

/**
 * Refuse cross-site form posts: a browser always sends Origin on a
 * cross-origin POST, and it must be our own host.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) return true; // Not a browser (curl, server to server).
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
