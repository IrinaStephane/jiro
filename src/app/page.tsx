import { connection } from "next/server";
import { Suspense } from "react";
import { HourMatrix, Ranking } from "@/components/charts";
import { Footer, Header } from "@/components/chrome";
import { LiveCity } from "@/components/live-city";
import { CONFIRMATIONS_NEEDED, REPORT_WINDOW } from "@/lib/consensus";
import { buildCells } from "@/lib/map";
import { MINUTE } from "@/lib/time";
import { getCityStats, getSnapshot, live } from "@/server/queries";

const cells = buildCells();

async function City() {
  await connection();
  const { db, now } = await live();
  const [snapshot, stats] = await Promise.all([getSnapshot(db, now), getCityStats(db, now)]);

  return (
    <>
      <LiveCity
        snapshot={snapshot}
        cells={cells}
        aside={<Ranking rows={stats.ranking} days={stats.windowDays} />}
      />
      <section className="mx-auto mt-20 max-w-[88rem] px-5 sm:px-8 lg:mt-28">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Quand ça coupe</h2>
            <p className="mt-2 max-w-xl text-muted">
              Part des quartiers sans courant, heure par heure, sur les {stats.windowDays} derniers jours. Plus
              la case est sombre, plus la ville était dans le noir.
            </p>
          </div>
          <dl className="flex gap-10">
            <div>
              <dt className="eyebrow text-muted">Coupures</dt>
              <dd className="tabular mt-1 text-4xl font-semibold tracking-tight">{stats.totalCuts}</dd>
            </div>
            <div>
              <dt className="eyebrow text-muted">Durée moyenne</dt>
              <dd className="tabular mt-1 text-4xl font-semibold tracking-tight">
                {stats.meanCutMs === null ? "—" : `${Math.round(stats.meanCutMs / MINUTE)} min`}
              </dd>
            </div>
          </dl>
        </div>
        <HourMatrix rows={stats.matrix} />
      </section>
    </>
  );
}

function CitySkeleton() {
  return (
    <div className="mx-auto grid max-w-[88rem] gap-10 px-5 pt-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" aria-busy>
      <div className="space-y-5 pt-6">
        <p className="eyebrow text-muted">Antananarivo</p>
        <div className="h-40 max-w-md animate-pulse rounded-3xl bg-paper-2" />
        <p className="text-lg text-muted">Lecture de l’état du réseau…</p>
      </div>
      <div className="aspect-[600/760] max-h-[52rem] animate-pulse rounded-[2rem] bg-plate" />
    </div>
  );
}

const STEPS = [
  {
    title: "Signaler",
    text: "Un geste, sans compte : « tapaka » quand le courant part, « tonga » quand il revient. Aucune donnée personnelle n’est demandée.",
  },
  {
    title: "Confirmer",
    text: `Un signalement seul ne change rien. Le quartier bascule quand ${CONFIRMATIONS_NEEDED} habitants distincts disent la même chose en moins de ${REPORT_WINDOW / MINUTE} minutes.`,
  },
  {
    title: "Suivre",
    text: "La carte se met à jour seule, sans recharger la page. L’historique montre les heures où votre quartier est le plus souvent coupé.",
  },
];

const API_SAMPLE = `# État de tous les quartiers
curl https://<hôte>/api/quarters

# Historique et statistiques d’un quartier
curl https://<hôte>/api/quarters/isotry

# Flux temps réel (Server-Sent Events)
curl -N https://<hôte>/api/stream

# Signaler une coupure
curl -X POST https://<hôte>/api/reports \\
  -H "Content-Type: application/json" \\
  -d '{"quarter": "isotry", "kind": "cut"}'`;

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Suspense fallback={<CitySkeleton />}>
          <City />
        </Suspense>

        <section id="fonctionnement" className="mx-auto mt-24 max-w-[88rem] scroll-mt-8 px-5 sm:px-8 lg:mt-32">
          <h2 className="max-w-3xl text-[clamp(2rem,4vw,3.25rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-balance">
            Une rumeur ne suffit pas à éteindre un quartier.
          </h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-[1.75rem] bg-paper-2 p-6 sm:p-7">
                <span className="eyebrow tabular text-muted">0{index + 1}</span>
                <h3 className="mt-8 text-2xl font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="api" className="mx-auto mt-24 max-w-[88rem] scroll-mt-8 px-5 sm:px-8 lg:mt-32">
          <div className="on-plate grid gap-8 rounded-[2rem] bg-plate p-6 text-plate-text sm:p-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className="min-w-0">
              <p className="eyebrow text-plate-muted">API ouverte</p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight">Les données appartiennent à ceux qui les signalent.</h2>
              <p className="mt-4 leading-relaxed text-plate-muted">
                Tout ce que la carte affiche est lisible en JSON : état des quartiers, historique,
                statistiques et flux temps réel. Les signalements sont limités en fréquence, et seules
                des empreintes anonymes sont conservées.
              </p>
            </div>
            <pre className="min-w-0 overflow-x-auto rounded-2xl border border-plate-line p-5 font-mono text-[0.78rem] leading-relaxed text-plate-text">
              <code>{API_SAMPLE}</code>
            </pre>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
