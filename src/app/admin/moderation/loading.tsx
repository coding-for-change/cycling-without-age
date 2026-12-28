import { AdminPageShell } from "../_components/admin-page";
import {
  ReportRowsSkeleton,
  ReportsHeaderSkeleton,
} from "./_components/reports-skeleton";

export default function Loading() {
  return (
    <AdminPageShell>
      <ReportsHeaderSkeleton />
      <ReportRowsSkeleton />
    </AdminPageShell>
  );
}
