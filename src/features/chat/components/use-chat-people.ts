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
const RETRY_MS = [1_000, 5_000, 15_000];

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
  const [retry, setRetry] = useState({ conversationId, attempt: 0 });
  const attempt = retry.conversationId === conversationId ? retry.attempt : 0;

  const people = useMemo(() => {
    const all = new Map(initial.map((person) => [person.userId, person]));
    if (resolved.conversationId === conversationId)
      for (const [userId, person] of resolved.people)
        if (!all.has(userId)) all.set(userId, person);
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
    const keyOf = (userId: string) => `${conversationId}:${userId}`;
    const missing = missingKey
      .split(",")
      .filter((userId) => userId && !requested.current.has(keyOf(userId)));
    if (missing.length === 0) return;

    const timer = setTimeout(() => {
      for (const userId of missing) requested.current.add(keyOf(userId));
      void (async () => {
        for (let start = 0; start < missing.length; start += BATCH) {
          const batch = missing.slice(start, start + BATCH);
          const result = await resolveChatPeopleAction({
            conversationId,
            userIds: batch,
          }).catch(() => null);
          if (!result?.ok) {
            for (const userId of missing.slice(start))
              requested.current.delete(keyOf(userId));
            if (attempt < RETRY_MS.length)
              setTimeout(
                () => setRetry({ conversationId, attempt: attempt + 1 }),
                RETRY_MS[attempt],
              );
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
  }, [conversationId, missingKey, attempt]);

  return people;
}
