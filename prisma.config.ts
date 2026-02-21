// prisma.config.ts — Prisma 7 configuration
//
// datasource.url here is used exclusively by the Prisma CLI (prisma migrate deploy, etc.)
// Use DIRECT_URL (Supabase direct connection, port 5432) for migrations so pgBouncer
// does not interfere with migration DDL statements.
//
// At runtime, PrismaClient receives DATABASE_URL (Transaction Pooler, port 6543,
// ?pgbouncer=true) via its constructor. See lib/db/prisma.ts.

import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Direct connection — required for schema migrations (avoids pgBouncer statement limits)
    url: process.env["DIRECT_URL"],
  },
});
