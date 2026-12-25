import { PrismaClient } from "@prisma/client";

export type ExtendedPrismaClient = PrismaClient & {
  [key: string]: any;
};

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

const createPrismaClient = () =>
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  }) as ExtendedPrismaClient;

const existing = globalForPrisma.prisma;
// In development, replace stale cached PrismaClient if new schema delegates (e.g. glAccount) are missing
const shouldRecreate =
  !existing ||
  (process.env.NODE_ENV !== "production" && typeof existing.glAccount === "undefined");

export const prisma: ExtendedPrismaClient = shouldRecreate ? createPrismaClient() : existing;

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
