export type Ban = { banned: boolean | null; banExpires: Date | null };

export const isBanned = ({ banned, banExpires }: Ban, now: Date) =>
  Boolean(banned) && (!banExpires || banExpires > now);
