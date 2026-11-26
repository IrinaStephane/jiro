import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DayTimeline, RiskBars } from "@/components/charts";
import { Footer, Header } from "@/components/chrome";
import { QuarterLive } from "@/components/quarter-live";
import { QUARTERS, findQuarter } from "@/lib/quarters";
import type { Quarter } from "@/lib/quarters";
import { formatDuration, formatHours } from "@/lib/time";
import { config } from "@/server/config";
import { getQuarterDetail, live } from "@/server/queries";

export function generateStaticParams() {
  return QUARTERS.map((quarter) => ({ slug: quarter.slug }));
}

export async function generateMetadata({ params }: PageProps<"/q/[slug]">): Promise<Metadata> {
  const quarter = findQuarter((await params).slug);
  return quarter
    ? { title: quarter.name, description: `Coupures de courant à ${quarter.name}, Antananarivo : état en direct et historique.` }
    : {};
}

async function Detail({ quarter }: { quarter: Quarter }) {
  await connection();
  const { db, now } = await live();
  const detail = await getQuarterDetail(db, quarter.slug, now);

  const tiles = [
    { label: `Sans courant · ${detail.windowDays} j`, value: formatHours(detail.offMs) },
    { label: "Coupures", value: String(detail.cuts) },
    { label: "Durée moyenne", value: detail.meanCutMs === null ? "—" : formatDuration(detail.meanCutMs) },
    { label: "La plus longue", value: detail.longestCutMs === null ? "—" : formatDuration(detail.longestCutMs) },
  ];

  return (
    <>
      <QuarterLive quarter={quarter} state={detail.state} events={detail.events} now={now} demo={config.demo} />

      <dl className="mt-14 grid grid-cols-2 gap-x-6 gap-y-8 border-y border-line py-8 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label}>
            <dt className="eyebrow text-muted">{tile.label}</dt>
            <dd className="tabular mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">{tile.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-14 grid gap-x-10 gap-y-14 lg:grid-cols-2">
        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Les 7 derniers jours</h2>
          <p className="mt-1 mb-6 text-muted">Chaque bande sombre est une coupure.</p>
          <DayTimeline days={detail.days} />
        </section>
        <section>
          <h2 className="text-2xl font-semibold tracking-tight">Les heures à risque</h2>
          <p className="mt-1 mb-6 text-muted">
            Part du temps sans courant selon l’heure, sur {detail.windowDays} jours.
          </p>
          <RiskBars risk={detail.hourlyRisk} />
        </section>
      </div>
    </>
  );
}

async function Quarter({ params }: Pick<PageProps<"/q/[slug]">, "params">) {
  const quarter = findQuarter((await params).slug);
  if (!quarter) notFound();

  return (
    <>
        <p className="eyebrow mt-10 text-muted">Antananarivo · zone {quarter.zone.toLowerCase()}</p>
        <h1 className="mt-3 mb-10 text-[clamp(3rem,9vw,7rem)] leading-[0.92] font-semibold tracking-[-0.045em]">
          {quarter.name}
        </h1>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-[1.75rem] bg-paper-2" aria-busy />}>
          <Detail quarter={quarter} />
        </Suspense>
    </>
  );
}

export default function QuarterPage({ params }: PageProps<"/q/[slug]">) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-[88rem] px-5 pt-6 sm:px-8 lg:pt-10">
        <Link href="/" className="eyebrow text-muted hover:text-ink">
          ← Toute la ville
        </Link>
        <Suspense fallback={<div className="mt-10 h-96 animate-pulse rounded-[1.75rem] bg-paper-2" aria-busy />}>
          <Quarter params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
