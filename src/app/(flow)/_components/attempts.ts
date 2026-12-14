/** One request at a time: beginning a new attempt aborts the one before it. */
export function createAttempts() {
  let current: AbortController | null = null;

  return {
    begin(): AbortSignal {
      current?.abort();
      current = new AbortController();
      return current.signal;
    },
    cancel() {
      current?.abort();
      current = null;
    },
  };
}
