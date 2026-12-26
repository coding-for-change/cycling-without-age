import { redirectTo } from "@/lib/redirect-response";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  return redirectTo(`/passenger/rides/new?chapter=${encodeURIComponent(slug)}`);
}
