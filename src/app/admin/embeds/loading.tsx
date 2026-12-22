import { AdminPageShell } from "../_components/admin-page";
import { PageHeaderSkeleton } from "../_components/admin-skeletons";
import { EmbedRowsSkeleton, NEW_EMBED } from "./_components/embeds-skeleton";

export default function Loading() {
  return (
    <AdminPageShell>
      <PageHeaderSkeleton actions={[NEW_EMBED]} />
      <EmbedRowsSkeleton />
    </AdminPageShell>
  );
}
