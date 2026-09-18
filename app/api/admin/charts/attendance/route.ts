import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { resolveScope, sectionWhere, offeringWhere } from "@/lib/auth/scope";
import { db } from "@/lib/db/prisma";

export async function GET() {
  const session = await getSession();
  if (!session || (session.role !== "ADMIN" && session.role !== "LAB_ATTENDANT")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const scope = await resolveScope(session);

  try {
    const sections = await db.section.findMany({
      where: sectionWhere(scope),
      select: {
        id: true,
        name: true,
      },
    });

    const attendanceData = await Promise.all(
      sections.map(async (section) => {
        const sessions = await db.labSession.findMany({
          where: { section_id: section.id, ...offeringWhere(scope) },
          include: {
            attendance_records: {
              select: { status: true },
            },
          },
        });

        let present = 0;
        let late = 0;
        let absent = 0;

        sessions.forEach((session) => {
          session.attendance_records.forEach((record) => {
            if (record.status === "PRESENT") present++;
            else if (record.status === "LATE") late++;
            else absent++;
          });
        });

        return {
          sectionName: section.name,
          present,
          late,
          absent,
          total: present + late + absent,
          percentage:
            present + late + absent > 0
              ? Math.round((present / (present + late + absent)) * 100)
              : 0,
        };
      }),
    );

    return NextResponse.json(attendanceData);
  } catch (error) {
    console.error("Attendance chart error:", error);
    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 },
    );
  }
}
