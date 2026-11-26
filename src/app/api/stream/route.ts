import type { StreamMessage } from "@/lib/types";
import { messagesAfter, subscribe } from "@/server/hub";
import { lastEventId, live } from "@/server/queries";

const HEARTBEAT_EVERY = 15_000;
/** The stream ends itself; the browser's EventSource reconnects and resumes. */
const MAX_AGE = 4 * 60_000;

/**
 * GET /api/stream: Server-Sent Events. One "change" message per new event,
 * with the new state of its quarter. Resumes after the Last-Event-ID header
 * (or the ?after= parameter).
 */
export async function GET(request: Request) {
  const asked = request.headers.get("last-event-id") ?? new URL(request.url).searchParams.get("after");
  const resumeFrom = asked !== null && /^\d+$/.test(asked) ? Number(asked) : null;

  const encoder = new TextEncoder();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = 0;
      let ready = false;
      let closed = false;
      const waiting: StreamMessage[] = [];

      const write = (text: string) => {
        if (!closed) controller.enqueue(encoder.encode(text));
      };
      const send = (messages: StreamMessage[]) => {
        for (const message of messages) {
          if (message.event.id <= sent) continue;
          sent = message.event.id;
          write(`id: ${sent}\nevent: change\ndata: ${JSON.stringify(message)}\n\n`);
        }
      };

      const unsubscribe = subscribe((messages) => {
        if (ready) send(messages);
        else waiting.push(...messages);
      });
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_EVERY);
      const end = setTimeout(() => stop(), MAX_AGE);

      stop = () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(heartbeat);
        clearTimeout(end);
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      request.signal.addEventListener("abort", stop);

      try {
        write("retry: 2000\n\n");
        if (resumeFrom === null) {
          const { db } = await live();
          sent = await lastEventId(db);
        } else {
          sent = resumeFrom;
          send(await messagesAfter(resumeFrom));
        }
        ready = true;
        send(waiting);
      } catch (error) {
        console.error("[jiro] stream start failed", error);
        stop();
      }
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
