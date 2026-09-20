/**
 * lib/db/sections.ts
 *
 * Typed data-access queries for the Section model.
 */

import { db } from "@/lib/db/prisma";
import { sectionWhere, type OfferingScope } from "@/lib/auth/scope";

export type SectionRecord = {
  id:         string;
  name:       string;
  batch:      string;
  created_at: Date;
  updated_at: Date;
};

/**
 * Sections the caller may see. `scope` is required rather than optional: an
 * omitted filter here would list every class in the university, and making it
 * mandatory turns that mistake into a compile error.
 */
export async function getAllSections(scope: OfferingScope): Promise<SectionRecord[]> {
  return db.section.findMany({
    where: sectionWhere(scope),
    orderBy: { name: "asc" },
  });
}

export async function getSectionById(id: string): Promise<SectionRecord | null> {
  return db.section.findUnique({ where: { id } });
}

export async function createSection(
  data: { name: string; batch: string },
): Promise<SectionRecord> {
  return db.section.create({ data });
}

export async function deleteSection(id: string): Promise<void> {
  await db.section.delete({ where: { id } });
}

export async function updateSection(
  id: string,
  data: { name?: string; batch?: string },
): Promise<SectionRecord> {
  return db.section.update({ where: { id }, data });
}
