/**
 * Runtime configuration. Every value comes from the environment
 * (see .env.example). Nothing here is a secret by itself.
 */

import { randomBytes } from "node:crypto";

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return value === "1" || value.toLowerCase() === "true";
}

let devSecret: string | undefined;

export const config = {
  /** PostgreSQL connection string. When empty, an embedded PGlite database is used. */
  get databaseUrl(): string | undefined {
    return process.env.DATABASE_URL || undefined;
  },

  /** Folder of the embedded database (only used without DATABASE_URL). */
  get dataDir(): string {
    return process.env.JIRO_DATA_DIR || ".data/pglite";
  },

  /** Demo mode: a simulator produces outages and reports. On by default. */
  get demo(): boolean {
    return flag(process.env.JIRO_DEMO, true);
  },

  /**
   * Key used to hash reporter identifiers and IP addresses.
   * Required in production. In development a random key is made for the
   * lifetime of the process.
   */
  get secret(): string {
    const secret = process.env.JIRO_SECRET;
    if (secret) return secret;
    if (process.env.NODE_ENV === "production") {
      throw new Error("JIRO_SECRET is required in production (see .env.example).");
    }
    devSecret ??= randomBytes(32).toString("hex");
    return devSecret;
  },
};
