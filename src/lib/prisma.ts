import { io } from "next/cache";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { poolConfigFromDatabaseUrl } from "./prisma-pool-config";

const DRIVER_ENTRY_POINTS = [
  "queryRaw",
  "executeRaw",
  "startTransaction",
] as const;

class RequestTimeMariaDb extends PrismaMariaDb {
  async connect() {
    await io();
    const adapter = await super.connect();
    for (const entryPoint of DRIVER_ENTRY_POINTS) {
      const run = adapter[entryPoint].bind(adapter) as (
        ...args: unknown[]
      ) => Promise<unknown>;
      Object.assign(adapter, {
        [entryPoint]: async (...args: unknown[]) => {
          await io();
          return run(...args);
        },
      });
    }
    return adapter;
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const createClient = (): PrismaClient => {
  const databaseUrl = process.env.DATABASE_URL;
  return new PrismaClient({
    adapter: new RequestTimeMariaDb(
      databaseUrl ? poolConfigFromDatabaseUrl(databaseUrl) : "",
    ),
  }).$extends({
    query: {
      async $allOperations({ args, query }) {
        await io();
        return query(args);
      },
    },
  }) as unknown as PrismaClient;
};

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
