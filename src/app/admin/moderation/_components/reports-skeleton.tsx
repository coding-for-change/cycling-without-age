import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeaderSkeleton,
  TABLE_FRAME,
  TABLE_HEAD,
} from "../../_components/admin-skeletons";

const ROWS = ["w-32", "w-40", "w-28", "w-36"];

const ALERTS_BUTTON = "h-9 w-36 rounded-md";

export function ReportsHeaderSkeleton() {
  return <PageHeaderSkeleton actions={[ALERTS_BUTTON]} />;
}

export function ReportAlertsSkeleton() {
  return <Skeleton className={ALERTS_BUTTON} />;
}

export function ReportRowsSkeleton() {
  return (
    <section className="flex flex-col gap-3">
      <Skeleton className="h-8 w-40 rounded-lg" />
      <div className={TABLE_FRAME}>
        <div className={TABLE_HEAD} />
        {ROWS.map((width) => (
          <div
            key={width}
            className="flex items-center gap-3 border-t border-line px-4 py-3"
          >
            <Skeleton className={`h-8 ${width}`} />
            <Skeleton className="hidden h-4 w-40 md:block" />
            <Skeleton className="ml-auto h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}
