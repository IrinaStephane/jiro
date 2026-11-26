"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { FeedEvent, QuarterState, Snapshot, StreamMessage } from "@/lib/types";

const FEED_SIZE = 40;

interface LiveState {
  states: Record<string, QuarterState>;
  events: FeedEvent[];
  /** Quarters whose status changed while the page was open, with the time of the change. */
  fresh: Record<string, number>;
}

type Action =
  | { type: "message"; message: StreamMessage; receivedAt: number }
  | { type: "state"; state: QuarterState; receivedAt: number };

function withState(live: LiveState, state: QuarterState, receivedAt: number): LiveState {
  const previous = live.states[state.slug];
  const flipped = previous !== undefined && previous.status !== state.status;
  return {
    ...live,
    states: { ...live.states, [state.slug]: state },
    fresh: flipped ? { ...live.fresh, [state.slug]: receivedAt } : live.fresh,
  };
}

/** Newest first. Events are numbered in write order, which can differ slightly from time order. */
export function byTime(a: FeedEvent, b: FeedEvent): number {
  return b.at - a.at || b.id - a.id;
}

function reducer(live: LiveState, action: Action): LiveState {
  if (action.type === "state") return withState(live, action.state, action.receivedAt);
  const { event, state } = action.message;
  const next = withState(live, state, action.receivedAt);
  if (next.events.some((known) => known.id === event.id)) return next;
  const events = [event, ...next.events].sort(byTime).slice(0, FEED_SIZE);
  return { ...next, events };
}

/**
 * Live state of the city: starts from the server snapshot, then follows the
 * Server-Sent Events stream. `now` ticks so that durations stay current.
 */
export function useLive(snapshot: Snapshot, only?: string) {
  const [live, dispatch] = useReducer(reducer, snapshot, (initial): LiveState => ({
    states: Object.fromEntries(initial.quarters.map((state) => [state.slug, state])),
    events: [...initial.events].sort(byTime),
    fresh: {},
  }));
  const [now, setNow] = useState(snapshot.now);
  const [connected, setConnected] = useState(false);
  const lastId = useRef(Math.max(0, ...snapshot.events.map((event) => event.id)));

  useEffect(() => {
    const source = new EventSource(`/api/stream?after=${lastId.current}`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.addEventListener("change", (raw) => {
      const message = JSON.parse((raw as MessageEvent<string>).data) as StreamMessage;
      if (only && message.event.quarter !== only) return;
      lastId.current = Math.max(lastId.current, message.event.id);
      dispatch({ type: "message", message, receivedAt: Date.now() });
      setNow(Date.now());
    });
    return () => source.close();
  }, [only]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const applyState = useCallback((state: QuarterState) => {
    dispatch({ type: "state", state, receivedAt: Date.now() });
    setNow(Date.now());
  }, []);

  return { ...live, now, connected, applyState };
}

/** A pending change stops counting when its reports are too old. */
export function activePending(state: QuarterState, now: number) {
  return state.pending && state.pending.until > now ? state.pending : null;
}
