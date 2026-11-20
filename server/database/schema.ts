import {
  pgTable,
  text,
  timestamp,
  uuid,
  bigint,
  unique,
  integer,
  foreignKey,
  check,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const authEvents = pgTable(
  "auth_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull(),
    action: text("action", {
      enum: ["sign_up", "sign_in", "sign_out"],
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "auth_events_valid_action",
      sql`${table.action} in ('sign_up', 'sign_in', 'sign_out')`,
    ),
    index("auth_events_user_time_idx").on(table.userId, table.createdAt),
  ],
);

export const drives = pgTable(
  "drives",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    name: text("name").notNull(),

    capacity: bigint("capacity", { mode: "number" })
      .notNull()
      .default(104_857_600),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique("drives_owner_name_unique").on(table.ownerId, table.name)],
);

export const files = pgTable(
  "files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    driveId: uuid("drive_id")
      .notNull()
      .references(() => drives.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id"),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["file", "directory"] }).notNull(),
    size: bigint("size", { mode: "number" }).notNull().default(0),
    blobId: uuid("blob_id"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("files_sibling_name_unique")
      .on(table.driveId, table.parentId, table.name)
      .nullsNotDistinct(),
    unique("files_drive_id_unique").on(table.driveId, table.id),
    foreignKey({
      columns: [table.driveId, table.parentId],
      foreignColumns: [table.driveId, table.id],
      name: "files_parent_same_drive_fk",
    }).onDelete("cascade"),
    check("files_valid_kind", sql`${table.kind} in ('file', 'directory')`),
    check(
      "files_valid_content",
      sql`(${table.kind} = 'directory' and ${table.size} = 0 and ${table.blobId} is null) or (${table.kind} = 'file' and ${table.size} between 0 and 10485760 and ${table.blobId} is not null)`,
    ),
    check("files_valid_version", sql`${table.version} > 0`),
    index("files_blob_id_idx").on(table.blobId),
  ],
);

// Deliberately no cascading foreign keys: resource deletion must preserve audit.
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull(),
    driveId: uuid("drive_id").notNull(),
    driveName: text("drive_name").notNull(),
    fileId: uuid("file_id"),
    fileName: text("file_name"),
    action: text("action").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_events_drive_time_idx").on(table.driveId, table.createdAt),
  ],
);
