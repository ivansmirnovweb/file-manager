import { and, desc, eq } from "drizzle-orm";

import { db } from "../../database";
import { drives } from "../../database/schema";

export const findDrivesByOwner = (ownerId: string) =>
  db
    .select()
    .from(drives)
    .where(eq(drives.ownerId, ownerId))
    .orderBy(desc(drives.createdAt));

export const findDriveById = async (id: string, ownerId: string) => {
  const [drive] = await db
    .select()
    .from(drives)
    .where(and(eq(drives.id, id), eq(drives.ownerId, ownerId)))
    .limit(1);

  return drive;
};

export const createDrive = async (ownerId: string, name: string) => {
  const [drive] = await db.insert(drives).values({ ownerId, name }).returning();

  if (!drive) {
    throw new Error("Failed to create drive");
  }

  return drive;
};

export const deleteDrive = async (id: string, ownerId: string) => {
  const [drive] = await db
    .delete(drives)
    .where(and(eq(drives.id, id), eq(drives.ownerId, ownerId)))
    .returning();

  return drive;
};
