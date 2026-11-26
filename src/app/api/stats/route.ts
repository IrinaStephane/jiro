import { NO_STORE } from "@/server/http";
import { getCityStats, live } from "@/server/queries";

/** GET /api/stats: city statistics over the last days. */
export async function GET() {
  const { db, now } = await live();
  return Response.json({ now, ...(await getCityStats(db, now)) }, { headers: NO_STORE });
}
