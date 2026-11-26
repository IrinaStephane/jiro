"use client";

import Link from "next/link";
import { useState } from "react";
import type { Quarter } from "@/lib/quarters";
import { formatDuration } from "@/lib/time";
import type { QuarterState, ReportKind, ReportResponse } from "@/lib/types";
import { activePending } from "./use-live";

type Notice = { tone: "ok" | "error"; text: string };

function noticeFor(response: ReportResponse, demo: boolean): Notice {
  if (response.outcome === "flipped") {
    return { tone: "ok", text: "Confirmé par un autre habitant : le quartier bascule." };
  }
  if (response.outcome === "agrees") return { tone: "ok", text: "Merci, c’est noté." };
  const missing = (response.state.pending?.needed ?? 2) - (response.state.pending?.count ?? 1);
  const wait = `Merci. Il manque ${missing} confirmation${missing > 1 ? "s" : ""} d’un autre habitant.`;
  return {
    tone: "ok",
    text: demo ? `${wait} En démo, un voisin simulé confirme dans quelques secondes.` : wait,
  };
}

export function statusLine(state: QuarterState, now: number): string {
  if (state.status === "off") {
    return `Coupé depuis ${formatDuration(now - (state.since ?? now))}`;
  }
  return state.since === null
    ? "Courant présent, aucune coupure enregistrée"
    : `Courant présent depuis ${formatDuration(now - state.since)}`;
}

/** Status of one quarter and the two buttons to report. */
export function ReportCard({
  quarter,
  state,
  now,
  demo,
  onState,
  detailLink = true,
  title,
}: {
  quarter: Quarter;
  state: QuarterState;
  now: number;
  demo: boolean;
  onState: (state: QuarterState) => void;
  detailLink?: boolean;
  /** Heading of the card. Default: the name of the quarter. */
  title?: string;
}) {
  const [busy, setBusy] = useState<ReportKind | null>(null);
  const [notice, setNotice] = useState<(Notice & { slug: string }) | null>(null);
  const pending = activePending(state, now);
  const off = state.status === "off";

  async function report(kind: ReportKind) {
    setBusy(kind);
    setNotice(null);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quarter: quarter.slug, kind }),
      });
      const body = await response.json();
      if (!response.ok) {
        setNotice({ slug: quarter.slug, tone: "error", text: body?.error?.message ?? "Le signalement a échoué." });
        return;
      }
      const result = body as ReportResponse;
      onState(result.state);
      setNotice({ slug: quarter.slug, ...noticeFor(result, demo) });
    } catch {
      setNotice({ slug: quarter.slug, tone: "error", text: "Pas de connexion. Réessayez." });
    } finally {
      setBusy(null);
    }
  }

  const change: ReportKind = off ? "back" : "cut";
  const same: ReportKind = off ? "cut" : "back";

  return (
    <div className="rounded-[1.75rem] bg-paper-2 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow text-muted">{quarter.zone}</p>
          <h2 className="mt-1 truncate text-3xl font-semibold tracking-tight">{title ?? quarter.name}</h2>
        </div>
        <span
          className={`eyebrow mt-1 shrink-0 rounded-full px-3 py-1.5 ${
            off ? "bg-ink text-paper" : "bg-amber text-ink"
          }`}
        >
          {off ? "Tapaka · coupé" : "Courant"}
        </span>
      </div>

      <p className="tabular mt-3 text-muted" aria-live="polite">
        {statusLine(state, now)}
      </p>

      {pending && (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium">
          <span aria-hidden className="size-2 animate-pulse rounded-full bg-amber-ink" />
          {pending.count} signalement{pending.count > 1 ? "s" : ""} sur {pending.needed} —{" "}
          {pending.kind === "cut" ? "coupure" : "retour du courant"} à confirmer
        </p>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => report(change)}
          disabled={busy !== null}
          className={`rounded-full px-5 py-3.5 text-left text-[0.95rem] font-semibold transition-transform duration-200 active:scale-[0.98] disabled:opacity-60 ${
            off ? "bg-amber text-ink hover:bg-[#ffc048]" : "bg-ink text-paper hover:bg-[#2b241b]"
          }`}
        >
          {busy === change ? "Envoi…" : off ? "Tonga — le courant est revenu" : "Tapaka — c’est coupé"}
        </button>
        <button
          type="button"
          onClick={() => report(same)}
          disabled={busy !== null}
          className="rounded-full border border-line px-5 py-3.5 text-left text-[0.95rem] font-medium text-ink transition-colors duration-200 hover:bg-paper-3 disabled:opacity-60"
        >
          {busy === same ? "Envoi…" : off ? "Toujours coupé" : "Le courant est bien là"}
        </button>
      </div>

      <div className="mt-4 flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p role="status" className={notice?.tone === "error" ? "font-medium text-[#a12a12]" : "text-muted"}>
          {notice && notice.slug === quarter.slug ? notice.text : ""}
        </p>
        {detailLink && (
          <Link
            href={`/q/${quarter.slug}`}
            className="font-medium underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink"
          >
            Historique du quartier →
          </Link>
        )}
      </div>
    </div>
  );
}
