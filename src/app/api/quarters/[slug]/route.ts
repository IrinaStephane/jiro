import { findQuarter } from "@/lib/quarters";
import { NO_STORE, jsonError } from "@/server/http";
import { getQuarterDetail, live } from "@/server/queries";

/** GET /api/quarters/:slug: state, statistics and history of one quarter. */
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const quarter = findQuarter(slug);
  if (!quarter) return jsonError(404, "unknown_quarter", "Quartier inconnu.");
  const { db, now } = await live();
  const detail = await getQuarterDetail(db, slug, now);
  return Response.json({ name: quarter.name, zone: quarter.zone, now, ...detail }, { headers: NO_STORE });
}
