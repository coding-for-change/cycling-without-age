"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { resolveChatPeopleAction } from "../actions";

export type ChatFace = {
  userId: string;
  name: string;
  avatarSvg: string | null;
  photoUrl: string | null;
};

const BATCH = 100;
const SETTLE_MS = 50;

export function useChatPeople(
  conversationId: string,
  initial: ChatFace[],
  wanted: (string | null | undefined)[],
): Map<string, ChatFace> {
  const [resolved, setResolved] = useState<{
    conversationId: string;
    people: Map<string, ChatFace>;
  }>({ conversationId, people: new Map() });
  const requested = useRef(new Set<string>());

  const people = useMemo(() => {
    const all = new Map(initial.map((person) => [person.userId, person]));
    if (resolved.conversationId === conversationId)
      for (const [userId, person] of resolved.people) all.set(userId, person);
    return all;
  }, [initial, resolved, conversationId]);

  const missingKey = [
    ...new Set(
      wanted.filter(
        (userId): userId is string => Boolean(userId) && !people.has(userId!),
      ),
    ),
  ]
    .sort()
    .join(",");

  useEffect(() => {
    const missing = missingKey
      .split(",")
      .filter(
        (userId) =>
          userId && !requested.current.has(`${conversationId}:${userId}`),
      );
    if (missing.length === 0) return;

    const timer = setTimeout(() => {
      for (const userId of missing)
        requested.current.add(`${conversationId}:${userId}`);
      void (async () => {
        for (let start = 0; start < missing.length; start += BATCH) {
          const result = await resolveChatPeopleAction({
            conversationId,
            userIds: missing.slice(start, start + BATCH),
          });
          if (!result.ok) {
            for (const userId of missing.slice(start, start + BATCH))
              requested.current.delete(`${conversationId}:${userId}`);
            return;
          }
          if (result.people.length === 0) continue;
          setResolved((current) => {
            const next = new Map(
              current.conversationId === conversationId
                ? current.people
                : undefined,
            );
            for (const person of result.people) next.set(person.userId, person);
            return { conversationId, people: next };
          });
        }
      })();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [conversationId, missingKey]);

  return people;
}
