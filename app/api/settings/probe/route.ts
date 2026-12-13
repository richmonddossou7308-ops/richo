import { toPublicError } from "@/lib/ai/errors";
import { probeXingchi } from "@/lib/ai/xingchi";
import { saveProbe } from "@/lib/db/repo";
import { logServerError } from "@/lib/log";
import { rateLimit } from "@/lib/rate-limit";
import { apiUser } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST() {
  const user = await apiUser();
  if (!user) return Response.json({ error: "Connexion requise." }, { status: 401 });
  if (!rateLimit(`probe:${user.id}`, 4, 10 * 60_000)) {
    return Response.json({ error: "Sonde déjà lancée récemment. Patientez quelques minutes." }, { status: 429 });
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        for await (const update of probeXingchi()) {
          if (update.type === "report") await saveProbe(update.report);
          send(update);
        }
      } catch (error) {
        logServerError("probe", error);
        send({ type: "error", message: toPublicError(error) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
