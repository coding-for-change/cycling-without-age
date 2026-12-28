import type { EmbedLayout } from "@/features/embeds/schemas";
import { cn } from "@/lib/utils";

const Block = ({ className }: { className: string }) => (
  <div className={cn("rounded-sm bg-ink/10", className)} />
);

const FRAME = "rounded-lg border border-line bg-paper";

const DAYS = Array.from({ length: 28 }, (_, day) => day);
const DAYS_WITH_RIDES = new Set([3, 9, 12, 18, 23]);

const ListSketch = () => (
  <div className="grid gap-2">
    {["w-2/5", "w-1/2", "w-1/3"].map((title) => (
      <div
        key={title}
        className={cn(FRAME, "flex items-center gap-3 p-2")}
      >
        <Block className="size-9 rounded-md" />
        <div className="grid flex-1 gap-1.5">
          <Block className={cn("h-2.5", title)} />
          <Block className="h-2 w-3/5" />
        </div>
      </div>
    ))}
  </div>
);

const CardsSketch = () => (
  <div className="grid grid-cols-3 gap-2">
    {["w-4/5", "w-3/5", "w-2/3"].map((title) => (
      <div
        key={title}
        className={cn(FRAME, "overflow-hidden")}
      >
        <Block className="aspect-16/9 w-full rounded-none" />
        <div className="grid gap-1.5 p-2">
          <Block className={cn("h-2.5", title)} />
          <Block className="h-2 w-full" />
          <Block className="h-2 w-1/2" />
        </div>
      </div>
    ))}
  </div>
);

const CalendarSketch = () => (
  <div className={cn(FRAME, "grid grid-cols-7 gap-px overflow-hidden bg-line")}>
    {DAYS.map((day) => (
      <div
        key={day}
        className="grid h-9 content-between bg-paper p-1"
      >
        <Block className="size-1.5 rounded-full" />
        {DAYS_WITH_RIDES.has(day) ? <Block className="h-2.5 w-full" /> : null}
      </div>
    ))}
  </div>
);

const SKETCHES = {
  list: ListSketch,
  cards: CardsSketch,
  calendar: CalendarSketch,
} satisfies Record<EmbedLayout, () => React.ReactNode>;

export function LayoutSketch({ layout }: { layout: EmbedLayout }) {
  const Sketch = SKETCHES[layout];
  return (
    <div
      aria-hidden
      className="flex h-52 flex-col justify-center rounded-xl bg-canvas-deep p-3"
    >
      <Sketch />
    </div>
  );
}
