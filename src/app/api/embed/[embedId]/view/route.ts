import { embedId as embedIdSchema, embeds } from "@/features/embeds";
import { clientIp } from "@/lib/client-ip";
import { withinRateLimit } from "@/lib/rate-limit";

const VIEW_LIMIT = { max: 30, windowMs: 60_000 };
const HOST_MAX = 253;

async function readHost(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const bytes = new Uint8Array(HOST_MAX);
  let size = 0;
  for (;;) {
    const { done: ended, value } = await reader.read();
    if (ended) return new TextDecoder().decode(bytes.subarray(0, size));
    if (size + value.byteLength > HOST_MAX) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size);
    size += value.byteLength;
  }
}

const done = () =>
  new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ embedId: string }> },
) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();

  const parsed = embedIdSchema.safeParse((await params).embedId);
  if (!parsed.success) return done();
  if (!withinRateLimit(`embed-view:${clientIp(request.headers)}`, VIEW_LIMIT))
    return done();

  const host = await readHost(request);
  if (host === null) return done();
  await embeds.recordView(parsed.data, host);
  return done();
}
