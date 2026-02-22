/**
 * lib/db/prisma.ts
 *
 * Prisma client singleton with a soft-delete extension for the User model.
 *
 * Soft delete behaviour:
 *   - findMany / findFirst / findFirstOrThrow / findUnique / findUniqueOrThrow / count on `user` automatically
 *     append `where: { is_active: true }` unless the caller explicitly includes
 *     an `is_active` key in their where clause.
 *   - Admin bypass: pass `is_active: false` (deleted only) or
 *     `is_active: undefined` (all users) in the where clause.
 *     e.g.  db.user.findMany({ where: { is_active: undefined } })
 *
 * Connection:
 *   Prisma 5 reads DATABASE_URL from the environment automatically via the
 *   datasource block in prisma/schema.prisma.
 *   - DATABASE_URL → Transaction Pooler (runtime, pgBouncer, port 6543)
 *   - DIRECT_URL   → Direct connection (CLI migrations only, port 5432)
 */

import { Prisma, PrismaClient } from "@prisma/client";

// ── Soft delete helper ────────────────────────────────────────────────────────

/**
 * Returns true when the caller has NOT explicitly set an is_active constraint,
 * meaning we should inject the default `is_active: true` filter.
 */
function shouldApplyFilter(where: Record<string, unknown> | undefined): boolean {
  return (
    where === undefined ||
    !Object.prototype.hasOwnProperty.call(where, "is_active")
  );
}

// ── Factory ───────────────────────────────────────────────────────────────────

function createPrismaClient() {
  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? [{ level: "query", emit: "event" }]
        : [],
  }).$extends({
    query: {
      user: {
        async findMany({
          args,
          query,
        }: {
          args: Prisma.UserFindManyArgs;
          query: (a: Prisma.UserFindManyArgs) => Promise<unknown>;
        }) {
          if (shouldApplyFilter(args.where as Record<string, unknown>)) {
            args.where = { ...args.where, is_active: true };
          }
          return query(args);
        },

        async findFirst({
          args,
          query,
        }: {
          args: Prisma.UserFindFirstArgs;
          query: (a: Prisma.UserFindFirstArgs) => Promise<unknown>;
        }) {
          if (shouldApplyFilter(args.where as Record<string, unknown>)) {
            args.where = { ...args.where, is_active: true };
          }
          return query(args);
        },

        async findFirstOrThrow({
          args,
          query,
        }: {
          args: Prisma.UserFindFirstOrThrowArgs;
          query: (a: Prisma.UserFindFirstOrThrowArgs) => Promise<unknown>;
        }) {
          if (shouldApplyFilter(args.where as Record<string, unknown>)) {
            args.where = { ...args.where, is_active: true };
          }
          return query(args);
        },

        async findUnique({
          args,
          query,
        }: {
          args: Prisma.UserFindUniqueArgs;
          query: (a: Prisma.UserFindUniqueArgs) => Promise<unknown>;
        }) {
          // findUnique requires unique-field-only where clauses; is_active is not unique.
          // Apply soft-delete as a post-fetch check instead of injecting into where.
          if (!shouldApplyFilter(args.where as Record<string, unknown>)) {
            return query(args);
          }
          // Ensure is_active is selected so we can post-filter
          const hadExplicitSelect = !!args.select;
          const originalSelect = args.select;
          if (hadExplicitSelect) {
            args.select = { ...(args.select as Record<string, unknown>), is_active: true } as Prisma.UserFindUniqueArgs["select"];
          }
          const result = await query(args) as Record<string, unknown> | null;
          if (!result || result.is_active === false) return null;
          // Strip the injected is_active field if the caller did not request it
          if (hadExplicitSelect && originalSelect && !("is_active" in (originalSelect as Record<string, unknown>))) {
            delete result.is_active;
          }
          return result;
        },

        async findUniqueOrThrow({
          args,
          query,
        }: {
          args: Prisma.UserFindUniqueOrThrowArgs;
          query: (a: Prisma.UserFindUniqueOrThrowArgs) => Promise<unknown>;
        }) {
          // Same post-filter approach as findUnique to avoid adding non-unique fields to where
          if (!shouldApplyFilter(args.where as Record<string, unknown>)) {
            return query(args);
          }
          const hadExplicitSelect = !!args.select;
          const originalSelect = args.select;
          if (hadExplicitSelect) {
            args.select = { ...(args.select as Record<string, unknown>), is_active: true } as Prisma.UserFindUniqueOrThrowArgs["select"];
          }
          const result = await query(args) as Record<string, unknown>;
          if (result.is_active === false) {
            throw new Prisma.PrismaClientKnownRequestError("Record not found", {
              code: "P2025",
              clientVersion: Prisma.prismaVersion.client,
            });
          }
          if (hadExplicitSelect && originalSelect && !("is_active" in (originalSelect as Record<string, unknown>))) {
            delete result.is_active;
          }
          return result;
        },

        async count({
          args,
          query,
        }: {
          args: Prisma.UserCountArgs;
          query: (a: Prisma.UserCountArgs) => Promise<unknown>;
        }) {
          if (shouldApplyFilter(args.where as Record<string, unknown>)) {
            args.where = { ...args.where, is_active: true };
          }
          return query(args);
        },
      },
    },
  });
}

// ── Singleton ─────────────────────────────────────────────────────────────────

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

/**
 * The shared Prisma client instance with soft-delete extension.
 *
 * Import as: `import { db } from "@/lib/db/prisma"`
 *
 * In development, the instance is stored on `globalThis` so that Next.js
 * hot-reloads do not exhaust the Supabase connection pool.
 */
export const db: ExtendedPrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
