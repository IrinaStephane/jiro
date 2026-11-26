import { cookies } from "next/headers";
import { z } from "zod";
import { isQuarterSlug } from "@/lib/quarters";
import type { ReportResponse } from "@/lib/types";
import { NO_STORE, jsonError } from "@/server/http";
import {
  REPORTER_COOKIE,
  REPORTER_COOKIE_MAX_AGE,
  hashIp,
  hashReporter,
  isSameOrigin,
  newReporterId,
} from "@/server/identity";
import { live } from "@/server/queries";
import { RateLimitError, submitReport } from "@/server/store";

const Body = z.object({
  quarter: z.string().refine(isQuarterSlug),
  kind: z.enum(["cut", "back"]),
});

const LIMIT_MESSAGES: Record<RateLimitError["reason"], string> = {
  "same-report": "Vous avez déjà fait ce signalement pour ce quartier il y a peu.",
  reporter: "Trop de signalements en une heure. Réessayez plus tard.",
  ip: "Trop de signalements depuis ce réseau. Réessayez plus tard.",
};

/** POST /api/reports: report that the power is cut or back in a quarter. */
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return jsonError(403, "cross_origin", "Requête refusée.");
  }

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return jsonError(400, "invalid_body", "Attendu : { quarter: <slug>, kind: \"cut\" | \"back\" }.");
  }

  const jar = await cookies();
  let reporterId = jar.get(REPORTER_COOKIE)?.value;
  if (!reporterId) {
    reporterId = newReporterId();
    jar.set(REPORTER_COOKIE, reporterId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: REPORTER_COOKIE_MAX_AGE,
      path: "/",
    });
  }

  const { db, now } = await live();
  try {
    const result: ReportResponse = await submitReport(db, {
      quarter: body.data.quarter,
      kind: body.data.kind,
      reporter: hashReporter(reporterId),
      ip: hashIp(request.headers),
      source: "user",
      at: now,
    });
    return Response.json(result, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof RateLimitError) {
      return jsonError(429, `rate_limit_${error.reason}`, LIMIT_MESSAGES[error.reason], {
        "Retry-After": String(error.retryAfterSeconds),
      });
    }
    throw error;
  }
}
