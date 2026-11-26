/**
 * Database access. One small interface, two drivers:
 *  - PostgreSQL (postgres.js) when DATABASE_URL is set;
 *  - PGlite, a real PostgreSQL compiled to WebAssembly and stored in a local
 *    folder, when it is not. Same SQL in both cases.
 */

import { mkdir } from "node:fs/promises";
import { config } from "./config";

export type Row = Record<string, unknown>;

export interface Db {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run several statements without parameters (schema setup). */
  exec(sql: string): Promise<void>;
  /** Run `fn` in one transaction. Inside a transaction it only calls `fn`. */
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Key of the advisory lock that serialises every change of state. */
export const STATE_LOCK = 7411;

const SCHEMA = `
create table if not exists reports (
  id integer generated always as identity primary key,
  quarter text not null,
  kind text not null check (kind in ('cut', 'back')),
  reporter text not null,
  ip text,
  source text not null default 'user' check (source in ('user', 'sim')),
  created_at timestamptz not null
);
create index if not exists reports_time on reports (created_at desc);
create index if not exists reports_reporter_time on reports (reporter, created_at desc);
create index if not exists reports_ip_time on reports (ip, created_at desc);

create table if not exists outages (
  id integer generated always as identity primary key,
  quarter text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  check (ended_at is null or ended_at > started_at)
);
-- A quarter has at most one open outage.
create unique index if not exists outages_one_open on outages (quarter) where ended_at is null;
create index if not exists outages_quarter_start on outages (quarter, started_at desc);
create index if not exists outages_end on outages (ended_at);

create table if not exists events (
  id integer generated always as identity primary key,
  type text not null check (type in ('report', 'flip')),
  quarter text not null,
  kind text not null check (kind in ('cut', 'back')),
  source text not null check (source in ('user', 'sim')),
  at timestamptz not null
);

create table if not exists meta (
  key text primary key,
  value text not null
);
`;

interface PgliteLike {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
  exec(sql: string): Promise<unknown>;
}

function wrapPglite(
  handle: PgliteLike,
  transaction: Db["tx"] | null,
  close: () => Promise<void>,
): Db {
  const db: Db = {
    async query<T extends Row>(sql: string, params: unknown[] = []) {
      const result = await handle.query(sql, params);
      return result.rows as T[];
    },
    async exec(sql) {
      await handle.exec(sql);
    },
    tx: (fn) => (transaction ? transaction(fn) : fn(db)),
    close,
  };
  return db;
}

async function openPglite(dataDir: string | undefined): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const pg = await PGlite.create(dataDir);
  return wrapPglite(
    pg,
    (fn) => pg.transaction((tx) => fn(wrapPglite(tx, null, async () => {}))) as Promise<never>,
    () => pg.close(),
  );
}

async function openPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { max: 5, onnotice: () => {} });

  type Runner = { unsafe: (text: string, params?: never[]) => Promise<unknown> };
  const wrap = (runner: Runner, inTransaction: boolean): Db => {
    const db: Db = {
      async query<T extends Row>(text: string, params: unknown[] = []) {
        return (await runner.unsafe(text, params as never[])) as T[];
      },
      async exec(text) {
        await runner.unsafe(text);
      },
      tx: (fn) =>
        inTransaction
          ? fn(db)
          : (sql.begin((tx) => fn(wrap(tx as unknown as Runner, true))) as Promise<never>),
      close: () => sql.end(),
    };
    return db;
  };
  return wrap(sql as unknown as Runner, false);
}

async function migrate(db: Db): Promise<void> {
  await db.tx(async (tx) => {
    await tx.query("select pg_advisory_xact_lock($1)", [STATE_LOCK]);
    await tx.exec(SCHEMA);
  });
}

/** Open a database and create the schema. `dataDir` undefined = in memory. */
export async function openDb(options: { url?: string; dataDir?: string }): Promise<Db> {
  const db = options.url ? await openPostgres(options.url) : await openPglite(options.dataDir);
  await migrate(db);
  return db;
}

// One connection per process, also across hot reloads in development.
const holder = globalThis as typeof globalThis & { __jiroDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  holder.__jiroDb ??= openDb({ url: config.databaseUrl, dataDir: config.dataDir }).catch(
    (error) => {
      holder.__jiroDb = undefined;
      throw error;
    },
  );
  return holder.__jiroDb;
}

/** Convert a timestamp returned by a driver to epoch milliseconds. */
export function toMs(value: unknown): number {
  return value instanceof Date ? value.getTime() : new Date(value as string).getTime();
}

/** Convert epoch milliseconds to a parameter for a timestamptz column. */
export function toParam(ms: number): string {
  return new Date(ms).toISOString();
}
