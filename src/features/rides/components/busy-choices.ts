export function withBusy<T extends { id: string; hint?: string }>(
  choices: T[],
  busy: ReadonlySet<string>,
  hint: string,
  chosen: readonly string[] = [],
): (T & { disabled?: boolean })[] {
  const marked = choices.map((choice) =>
    busy.has(choice.id)
      ? { ...choice, hint, disabled: !chosen.includes(choice.id) }
      : choice,
  );
  return [
    ...marked.filter((choice) => !busy.has(choice.id)),
    ...marked.filter((choice) => busy.has(choice.id)),
  ];
}
