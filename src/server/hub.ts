/**
 * Live hub. One loop per process reads the new events from the database and
 * gives them to every open stream, so the cost does not grow with the number
 * of viewers. The loop stops when nobody listens.
 *
 * The database is the source of truth, not process memory: several server
 * instances each run their own loop and all see the same events.
 */

import type { StreamMessage } from "@/lib/types";
import { eventsAfter, lastEventId, live } from "./queries";
import { readStates } from "./store";

const POLL_EVERY = 2_500;

type Listener = (messages: StreamMessage[]) => void;

const listeners = new Set<Listener>();
let cursor: number | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Events after `afterId`, each with the present state of its quarter. */
export async function messagesAfter(afterId: number): Promise<StreamMessage[]> {
  const { db, now } = await live();
  const events = await eventsAfter(db, afterId);
  if (events.length === 0) return [];
  const states = new Map((await readStates(db, now)).map((state) => [state.slug, state]));
  return events.flatMap((event) => {
    const state = states.get(event.quarter);
    return state ? [{ event, state }] : [];
  });
}

async function tick(): Promise<void> {
  try {
    if (cursor === null) {
      const { db } = await live();
      cursor = await lastEventId(db);
    }
    const messages = await messagesAfter(cursor);
    if (messages.length > 0) {
      cursor = messages[messages.length - 1].event.id;
      for (const listener of listeners) listener(messages);
    }
  } catch (error) {
    console.error("[jiro] live hub tick failed", error);
  } finally {
    timer = listeners.size > 0 ? setTimeout(tick, POLL_EVERY) : null;
  }
}

/** Listen to new events. Returns the function that stops listening. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === null) {
    cursor = null;
    timer = setTimeout(tick, 0);
  }
  return () => {
    listeners.delete(listener);
  };
}
