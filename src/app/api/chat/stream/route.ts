import { connection } from "next/server";
import { chat } from "@/features/chat";
import { auth } from "@/lib/auth";
import { web } from "@/lib/observability/metrics";
import {
  createChatStream,
  presence,
  SSE_HEADERS,
  subscribe,
} from "@/lib/realtime";
import { watchableContactIds } from "@/use-cases/chat/online-status";

export async function GET(request: Request) {
  await connection();

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });

  if (request.headers.get("last-event-id")) web.sseReconnects.inc();

  const viewerId = session.user.id;
  const requested = new URL(request.url).searchParams.get("focus");
  const focus =
    requested && (await chat.isMember(requested, viewerId)) ? requested : null;

  const stream = createChatStream({
    userId: viewerId,
    focus,
    contactIds: await watchableContactIds(viewerId),
    subscribe,
    presence,
    signal: request.signal,
    refreshContacts: () => watchableContactIds(viewerId),
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
