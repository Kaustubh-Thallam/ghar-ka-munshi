CREATE TYPE "public"."capture_source" AS ENUM('voice', 'text');--> statement-breakpoint
CREATE TYPE "public"."capture_status" AS ENUM('pending_confirmation', 'confirmed', 'cancelled', 'expired');--> statement-breakpoint
CREATE TYPE "public"."entry_category" AS ENUM('money', 'bills', 'supplies', 'health', 'documents', 'home_services', 'general');--> statement-breakpoint
CREATE TYPE "public"."entry_status" AS ENUM('pending', 'partial', 'settled', 'due', 'paid', 'info');--> statement-breakpoint
CREATE TYPE "public"."entry_type" AS ENUM('gas_booked', 'gas_delivered', 'money_lent', 'money_borrowed', 'money_repayment', 'bill_due', 'bill_paid', 'health_note', 'document_location', 'service_visit', 'general_note');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('owner', 'admin', 'member', 'viewer');--> statement-breakpoint
CREATE TABLE "captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"source" "capture_source" NOT NULL,
	"transcript" text NOT NULL,
	"language" text NOT NULL,
	"status" "capture_status" DEFAULT 'pending_confirmation' NOT NULL,
	"readback_text" text NOT NULL,
	"clarification_question" text,
	"ack_requested" boolean DEFAULT false NOT NULL,
	"items" jsonb NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '15 minutes' NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"type" "entry_type" NOT NULL,
	"category" "entry_category" NOT NULL,
	"status" "entry_status" NOT NULL,
	"title" text NOT NULL,
	"contact_name" text,
	"contact_key" text,
	"amount_minor" bigint,
	"currency" char(3) DEFAULT 'INR' NOT NULL,
	"outstanding_minor" bigint,
	"event_date" date,
	"due_date" date,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text,
	"related_entry_id" uuid,
	"source_capture_id" uuid,
	"language" text NOT NULL,
	"search_text" text NOT NULL,
	"search_tsv" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', search_text || ' ' || title)) STORED,
	"created_by_member_id" uuid NOT NULL,
	"updated_by_member_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entries_title_len_chk" CHECK (char_length("entries"."title") BETWEEN 1 AND 120),
	CONSTRAINT "entries_amount_minor_chk" CHECK ("entries"."amount_minor" > 0 AND "entries"."amount_minor" <= 1000000000),
	CONSTRAINT "entries_outstanding_minor_chk" CHECK ("entries"."outstanding_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "households" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"invite_code" "citext" NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"gas_cycle_days" smallint DEFAULT 21 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "households_invite_code_unique" UNIQUE("invite_code"),
	CONSTRAINT "households_name_len_chk" CHECK (char_length("households"."name") BETWEEN 1 AND 60),
	CONSTRAINT "households_invite_code_len_chk" CHECK (char_length("households"."invite_code") = 6)
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"role" "member_role" DEFAULT 'member' NOT NULL,
	"pin_hash" text,
	"reply_language" text DEFAULT 'auto' NOT NULL,
	"font_scale" smallint DEFAULT 100 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "members_display_name_len_chk" CHECK (char_length("members"."display_name") BETWEEN 1 AND 30),
	CONSTRAINT "members_font_scale_chk" CHECK ("members"."font_scale" BETWEEN 100 AND 200),
	CONSTRAINT "members_admin_pin_chk" CHECK ("members"."role" NOT IN ('owner', 'admin') OR "members"."pin_hash" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "tts_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"text_hash" char(64) NOT NULL,
	"language" text NOT NULL,
	"model" text NOT NULL,
	"speaker" text NOT NULL,
	"text" text NOT NULL,
	"content_type" text DEFAULT 'audio/wav' NOT NULL,
	"audio_bytes" "bytea",
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tts_assets_cache_uq" UNIQUE("household_id","text_hash","language","model","speaker")
);
--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_created_by_member_id_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_updated_by_member_id_members_id_fk" FOREIGN KEY ("updated_by_member_id") REFERENCES "public"."members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tts_assets" ADD CONSTRAINT "tts_assets_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "captures_hh_member_status_idx" ON "captures" USING btree ("household_id","member_id","status");--> statement-breakpoint
CREATE INDEX "entries_hh_type_date_idx" ON "entries" USING btree ("household_id","type",coalesce("event_date", "due_date") DESC) WHERE "entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_hh_status_idx" ON "entries" USING btree ("household_id","status") WHERE "entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_hh_contact_key_idx" ON "entries" USING btree ("household_id","contact_key") WHERE "entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_search_tsv_gin_idx" ON "entries" USING gin ("search_tsv");--> statement-breakpoint
CREATE INDEX "entries_search_text_trgm_idx" ON "entries" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "members_hh_name_uq" ON "members" USING btree ("household_id",lower("display_name")) WHERE "members"."deleted_at" is null;