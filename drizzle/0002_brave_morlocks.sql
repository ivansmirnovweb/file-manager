CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"drive_id" uuid NOT NULL,
	"drive_name" text NOT NULL,
	"file_id" uuid,
	"file_name" text,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"drive_id" uuid NOT NULL,
	"parent_id" uuid,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"size" bigint DEFAULT 0 NOT NULL,
	"blob_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_sibling_name_unique" UNIQUE NULLS NOT DISTINCT("drive_id","parent_id","name"),
	CONSTRAINT "files_drive_id_unique" UNIQUE("drive_id","id"),
	CONSTRAINT "files_valid_kind" CHECK ("files"."kind" in ('file', 'directory')),
	CONSTRAINT "files_valid_content" CHECK (("files"."kind" = 'directory' and "files"."size" = 0 and "files"."blob_id" is null) or ("files"."kind" = 'file' and "files"."size" between 0 and 10485760 and "files"."blob_id" is not null)),
	CONSTRAINT "files_valid_version" CHECK ("files"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_drive_id_drives_id_fk" FOREIGN KEY ("drive_id") REFERENCES "public"."drives"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_parent_same_drive_fk" FOREIGN KEY ("drive_id","parent_id") REFERENCES "public"."files"("drive_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_drive_time_idx" ON "audit_events" USING btree ("drive_id","created_at");--> statement-breakpoint
CREATE INDEX "files_blob_id_idx" ON "files" USING btree ("blob_id");