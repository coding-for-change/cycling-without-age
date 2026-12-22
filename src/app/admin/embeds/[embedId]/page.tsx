import { Suspense } from "react";
import { AdminPageShell } from "../../_components/admin-page";
import { DetailSkeleton } from "../../_components/detail-skeleton";
import type { AdminSearchParams } from "../../active-scope";
import { EmbedBody } from "./_components/embed-body";
import { EMBED_PANELS, EMBED_SECTIONS } from "./_components/embed-skeleton";

export default function EmbedPage({
  params,
  searchParams,
}: {
  params: Promise<{ embedId: string }>;
  searchParams: Promise<AdminSearchParams>;
}) {
  return (
    <AdminPageShell>
      <Suspense
        fallback={
          <DetailSkeleton
            panels={EMBED_PANELS}
            sections={EMBED_SECTIONS}
          />
        }
      >
        <EmbedBody
          params={params}
          searchParams={searchParams}
        />
      </Suspense>
    </AdminPageShell>
  );
}
