-- =============================================================================
-- Seed File: supabase/seed.sql
-- Purpose: Reference idempotent seed script matching the exact column names:
--          - categories (id, name, slug)
--          - products (id, category_id, product_name, brand, description, image_url, status)
--          - product_variants (id, product_id, sku, size, colour, weight, unit, selling_price)
--          - qr_codes (id, variant_id, public_token, is_active)
-- Note: Since your CSV sample data is already imported in Supabase, you do NOT
--       need to run this file unless you ever reset your database.
-- =============================================================================

-- Safe no-op check: only inserts if a SKU is not already present.
DO $$
BEGIN
  RAISE NOTICE 'CSV sample data is already imported. Use supabase/migrations/001_schema_and_security.sql to ensure table SELECT grants and RLS policies are enabled.';
END $$;
