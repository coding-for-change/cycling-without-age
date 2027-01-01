"use client";

import {
  createContext,
  use,
  useOptimistic,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { isPlainClick } from "@/lib/plain-click";
import { cn } from "@/lib/utils";
import { listHref, type EmbedQuery } from "../_lib/query";

type Navigation = {
  embedId: string;
  query: EmbedQuery;
  pending: boolean;
  navigate: (patch: Partial<EmbedQuery>) => void;
};

const NavigationContext = createContext<Navigation | null>(null);

export function useEmbedNavigation() {
  const navigation = use(NavigationContext);
  if (!navigation) throw new Error("EmbedNavigation is missing");
  return navigation;
}

export function EmbedNavigation({
  embedId,
  query,
  children,
}: {
  embedId: string;
  query: EmbedQuery;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(query);

  const navigate = (patch: Partial<EmbedQuery>) => {
    const next = { ...shown, ...patch };
    startTransition(() => {
      setShown(next);
      router.replace(listHref(embedId, next), { scroll: false });
    });
  };

  return (
    <NavigationContext value={{ embedId, query: shown, pending, navigate }}>
      {children}
    </NavigationContext>
  );
}

export function QueryLink({
  patch,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick"> & {
  patch: Partial<EmbedQuery>;
}) {
  const { embedId, query, navigate } = useEmbedNavigation();
  return (
    <a
      {...props}
      href={listHref(embedId, { ...query, ...patch })}
      onClick={(event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        navigate(patch);
      }}
    />
  );
}

export function Results({ children }: { children: ReactNode }) {
  const { pending } = useEmbedNavigation();
  return (
    <div
      aria-busy={pending}
      className={cn(
        "flex flex-col gap-5 transition-opacity motion-reduce:transition-none",
        pending && "opacity-60",
      )}
    >
      {children}
    </div>
  );
}
