import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../database";
import { auditEvents, drives, files } from "../../database/schema";

export type FileRecord = typeof files.$inferSelect;
export type NewFileRecord = typeof files.$inferInsert & Pick<FileRecord, "id">;
export type AuditRecord = typeof auditEvents.$inferInsert;
export type FilesSnapshot = {
  drive: typeof drives.$inferSelect | undefined;
  records: FileRecord[];
};
export type FileChange = {
  insert?: NewFileRecord[];
  remove?: string[];
  audit: AuditRecord;
};

export const findFiles = (driveId: string) =>
  db.select().from(files).where(eq(files.driveId, driveId));
export const getMetadataUsedBytes = async (driveId: string) => {
  const [result] = await db
    .select({ size: sql<string>`coalesce(sum(${files.size}), 0)` })
    .from(files)
    .where(eq(files.driveId, driveId));
  return Number(result?.size ?? 0);
};
export const isBlobReferenced = async (blobId: string) => {
  const [file] = await db
    .select({ id: files.id })
    .from(files)
    .where(eq(files.blobId, blobId))
    .limit(1);
  return file !== undefined;
};
export const recordFileAudit = (event: AuditRecord) =>
  db.insert(auditEvents).values(event);

export const commitFileChange = async (
  ownerId: string,
  driveId: string,
  prepareChange: (snapshot: FilesSnapshot) => FileChange,
) =>
  db.transaction(async (tx) => {
    const [drive] = await tx
      .select()
      .from(drives)
      .where(and(eq(drives.id, driveId), eq(drives.ownerId, ownerId)))
      .for("update");
    const records = await tx
      .select()
      .from(files)
      .where(eq(files.driveId, driveId));
    // Only synchronous service validation runs here; no filesystem work in a transaction.
    const change = prepareChange({ drive, records });
    if (change.insert?.length) await tx.insert(files).values(change.insert);
    if (change.remove?.length)
      await tx
        .delete(files)
        .where(
          and(eq(files.driveId, driveId), inArray(files.id, change.remove)),
        );
    await tx.insert(auditEvents).values(change.audit);
  });
