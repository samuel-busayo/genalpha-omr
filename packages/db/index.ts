import { PrismaClient } from "./prisma/client/index.js";

const globalForPrisma = globalThis as unknown as {
  prismaOmrV2: ReturnType<typeof createPrismaClient> | undefined;
};

function createPrismaClient() {
  let dbUrl = process.env.DATABASE_URL || "";

  if (dbUrl && !dbUrl.includes("connection_limit=")) {
    const separator = dbUrl.includes("?") ? "&" : "?";
    dbUrl = `${dbUrl}${separator}connection_limit=10&pool_timeout=20&connect_timeout=15`;
  }

  return new PrismaClient({
    datasources: dbUrl ? { db: { url: dbUrl } } : undefined,
    log: ["error", "warn"],
    transactionOptions: {
      maxWait: 15000,
      timeout: 30000,
    },
  });
}

export const prisma = globalForPrisma.prismaOmrV2 ?? createPrismaClient();
globalForPrisma.prismaOmrV2 = prisma;

export {
  PrismaClient,
  Prisma,
  Role,
  SchoolStatus,
   $Enums,
} from "./prisma/client/index.js";
