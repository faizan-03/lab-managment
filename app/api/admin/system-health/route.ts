import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db/prisma";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const startTime = Date.now();

    // Database health check
    const dbStart = Date.now();
    await db.$queryRaw`SELECT 1`;
    const dbLatency = Date.now() - dbStart;

    // Get active users (logged in within last 24 hours)
    const oneDayAgo = new Date();
    oneDayAgo.setDate(oneDayAgo.getDate() - 1);
    const activeUsers = await db.user.count({
      where: {
        last_login_at: { gte: oneDayAgo },
      },
    });

    // Get storage usage estimate (count of files)
    const tasksWithPdf = await db.task.count({
      where: { pdf_storage_path: { not: null } },
    });
    const usersWithAvatar = await db.user.count({
      where: { profile_picture_path: { not: null } },
    });
    const storageUsagePercent = Math.min(
      ((tasksWithPdf + usersWithAvatar) / 1000) * 100,
      100,
    );

    // API response time
    const apiLatency = Date.now() - startTime;

    return NextResponse.json({
      database: {
        status:
          dbLatency < 100
            ? "healthy"
            : dbLatency < 500
              ? "degraded"
              : "critical",
        latency: dbLatency,
      },
      storage: {
        status:
          storageUsagePercent < 70
            ? "healthy"
            : storageUsagePercent < 90
              ? "warning"
              : "critical",
        usagePercent: Math.round(storageUsagePercent),
      },
      api: {
        status:
          apiLatency < 200
            ? "healthy"
            : apiLatency < 1000
              ? "degraded"
              : "critical",
        latency: apiLatency,
      },
      activeUsers: {
        count: activeUsers,
        status: "healthy",
      },
    });
  } catch (error) {
    console.error("System health check error:", error);
    return NextResponse.json(
      {
        database: { status: "critical", latency: 0 },
        storage: { status: "unknown", usagePercent: 0 },
        api: { status: "critical", latency: 0 },
        activeUsers: { count: 0, status: "unknown" },
      },
      { status: 500 },
    );
  }
}
