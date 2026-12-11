-- Migration 001: Wholesale & Bulk Ordering Engine
-- Adds wholesale inquiry storage, order wholesale savings, and order-line tier audit snapshots.

CREATE TABLE IF NOT EXISTS wholesale_inquiries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    company TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    product_interest TEXT,
    estimated_quantity TEXT,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE wholesale_inquiries ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'wholesale_inquiries' AND policyname = 'Allow public insert wholesale_inquiries'
    ) THEN
        CREATE POLICY "Allow public insert wholesale_inquiries"
            ON wholesale_inquiries FOR INSERT WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'wholesale_inquiries' AND policyname = 'Allow admin read wholesale_inquiries'
    ) THEN
        CREATE POLICY "Allow admin read wholesale_inquiries"
            ON wholesale_inquiries FOR SELECT USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'wholesale_inquiries' AND policyname = 'Allow admin update wholesale_inquiries'
    ) THEN
        CREATE POLICY "Allow admin update wholesale_inquiries"
            ON wholesale_inquiries FOR UPDATE USING (true);
    END IF;
END $$;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS wholesale_savings DECIMAL(12,2) DEFAULT 0;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS tier_snapshot JSONB;

-- Rollback:
-- ALTER TABLE order_items DROP COLUMN IF EXISTS tier_snapshot;
-- ALTER TABLE orders DROP COLUMN IF EXISTS wholesale_savings;
-- DROP TABLE IF EXISTS wholesale_inquiries;
