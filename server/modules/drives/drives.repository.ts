import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";

import { db } from "../../database";
import { auditEvents, drives, files } from "../../database/schema";

export const findDrivesByOwner = (ownerId: string) =>
  db
    .select({
      ...getTableColumns(drives),
      usedBytes: sql<number>`coalesce(sum(${files.size}), 0)`.mapWith(Number),
    })
    .from(drives)
    .leftJoin(files, eq(files.driveId, drives.id))
    .where(eq(drives.ownerId, ownerId))
    .groupBy(drives.id)
    .orderBy(desc(drives.createdAt));

export const findDriveById = async (id: string, ownerId: string) => {
  const [drive] = await db
    .select()
    .from(drives)
    .where(and(eq(drives.id, id), eq(drives.ownerId, ownerId)))
    .limit(1);

  return drive;
};

export const createDrive = async (ownerId: string, name: string, id: string) =>
  db.transaction(async (tx) => {
    const [drive] = await tx
      .insert(drives)
      .values({ id, ownerId, name })
      .returning();

    if (!drive) {
      throw new Error("Failed to create drive");
    }

    await tx.insert(auditEvents).values({
      userId: ownerId,
      driveId: drive.id,
      driveName: name,
      action: "drive.create",
    });
    return drive;
  });

export const deleteDrive = async (id: string, ownerId: string) =>
  db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(drives)
      .where(and(eq(drives.id, id), eq(drives.ownerId, ownerId)))
      .for("update");
    if (!current) return;
    const [drive] = await tx
      .delete(drives)
      .where(and(eq(drives.id, id), eq(drives.ownerId, ownerId)))
      .returning();

    await tx.insert(auditEvents).values({
      userId: ownerId,
      driveId: id,
      driveName: current.name,
      action: "drive.delete",
    });
    return drive;
  });
