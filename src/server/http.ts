/** Small helpers for the JSON API. */

export function jsonError(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** Live data: never cached by browsers or CDNs. */
export const NO_STORE = { "Cache-Control": "no-store" };
