ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "offline_name" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "via" text;
