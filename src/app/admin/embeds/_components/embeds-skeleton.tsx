import { Skeleton } from "@/components/ui/skeleton";
import { TABLE_FRAME, TABLE_HEAD } from "../../_components/admin-skeletons";

const ROWS = ["w-40", "w-32", "w-44", "w-28"];

export const NEW_EMBED = "h-11 w-36 rounded-full";

export function EmbedRowsSkeleton() {
  return (
    <div className="grid gap-3">
      <div className="flex gap-2">
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="ml-auto h-9 w-24" />
      </div>
      <div className={TABLE_FRAME}>
        <div className={TABLE_HEAD} />
        {ROWS.map((width, index) => (
          <div
            key={index}
            className="flex items-center gap-3 border-t border-line px-4 py-3"
          >
            <Skeleton className={`h-4 ${width}`} />
            <Skeleton className="hidden h-4 w-24 md:block" />
            <Skeleton className="ml-auto hidden h-4 w-16 md:block" />
            <Skeleton className="hidden h-4 w-12 md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
