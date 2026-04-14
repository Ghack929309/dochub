import { PrismaClient } from "../../prisma/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

// Keep the pool as a global so it survives HMR reloads and is never GC'd.
// Passing an external pg.Pool to PrismaPg (instead of a config object) prevents
// the adapter from creating a new pool on every createPrismaClient() call,
// which was causing the "DbHandler exited" error in development.
declare global {
  var __pgPool: pg.Pool | undefined;
  var __prisma: PrismaClient | undefined;
}

function getPool(): pg.Pool {
  if (!global.__pgPool) {
    global.__pgPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });
    global.__pgPool.on("error", (err) => {
      console.error("[db] pg pool error", err);
    });
  }
  return global.__pgPool;
}

function createPrismaClient() {
  const adapter = new PrismaPg(getPool());
  return new PrismaClient({ adapter });
}

let prisma: PrismaClient;

if (process.env.NODE_ENV === "production") {
  prisma = createPrismaClient();
} else {
  if (!global.__prisma) {
    global.__prisma = createPrismaClient();
  }
  prisma = global.__prisma;
}

export { prisma };
