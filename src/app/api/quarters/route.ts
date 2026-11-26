import { QUARTERS } from "@/lib/quarters";
import { NO_STORE } from "@/server/http";
import { getSnapshot, live } from "@/server/queries";

/** GET /api/quarters: current state of every quarter and the latest events. */
export async function GET() {
  const { db, now } = await live();
  const snapshot = await getSnapshot(db, now);
  const names = new Map(QUARTERS.map((quarter) => [quarter.slug, quarter]));
  return Response.json(
    {
      ...snapshot,
      quarters: snapshot.quarters.map((state) => ({
        ...state,
        name: names.get(state.slug)!.name,
        zone: names.get(state.slug)!.zone,
      })),
    },
    { headers: NO_STORE },
  );
}
