ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "change_log" jsonb DEFAULT '[]'::jsonb NOT NULL;
