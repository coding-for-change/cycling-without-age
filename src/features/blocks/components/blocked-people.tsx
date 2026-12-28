"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

const BlockedPeople = createContext<ReadonlySet<string>>(new Set());

/** Tells the chat list and the open chat whose messages to fold away. */
export function BlockedPeopleProvider({
  userIds,
  children,
}: {
  userIds: string[];
  children: ReactNode;
}) {
  const blocked = useMemo(() => new Set(userIds), [userIds]);
  return <BlockedPeople value={blocked}>{children}</BlockedPeople>;
}

export const useBlockedPeople = () => useContext(BlockedPeople);
