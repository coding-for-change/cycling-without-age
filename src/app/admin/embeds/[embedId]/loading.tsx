import { AdminPageShell } from "../../_components/admin-page";
import { DetailSkeleton } from "../../_components/detail-skeleton";
import { EMBED_PANELS, EMBED_SECTIONS } from "./_components/embed-skeleton";

export default function Loading() {
  return (
    <AdminPageShell>
      <DetailSkeleton
        panels={EMBED_PANELS}
        sections={EMBED_SECTIONS}
      />
    </AdminPageShell>
  );
}
