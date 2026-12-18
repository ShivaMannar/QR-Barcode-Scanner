-- =============================================================================
-- Migration: 001_schema_and_security.sql
-- Purpose: Aligns database permissions, RLS policies, and helper RPC functions
--          with the existing CSV-imported tables in Supabase:
--          - categories (id, name, slug)
--          - products (id, category_id, product_name, brand, description, image_url, status)
--          - product_variants (id, product_id, sku, size, colour, weight, unit, selling_price)
--          - qr_codes (id, variant_id, public_token, is_active)
--          - profiles (id, email, full_name, role)
-- Note: Does NOT recreate tables or insert duplicate data.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Ensure Table Grants for Supabase API Roles (anon & authenticated)
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Allow reading categories, products, variants, and qr_codes through the app
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT SELECT ON public.product_variants TO anon, authenticated;
GRANT SELECT ON public.qr_codes TO anon, authenticated;

-- Allow authenticated administrators to insert/update/delete
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.product_variants TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.qr_codes TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Enable Row Level Security (RLS) & Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;

-- Helper function to check admin role (gracefully checks profiles if present)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_admin BOOLEAN := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'profiles'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND LOWER(COALESCE(role::TEXT, '')) IN ('admin', 'administrator')
    ) INTO v_has_admin;
  END IF;

  RETURN v_has_admin;
END;
$$;

-- Clean up any conflicting policies from earlier drafts
DROP POLICY IF EXISTS "Admins can view categories" ON public.categories;
DROP POLICY IF EXISTS "Allow read categories" ON public.categories;
CREATE POLICY "Allow read categories"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can view products" ON public.products;
DROP POLICY IF EXISTS "Allow read products" ON public.products;
CREATE POLICY "Allow read products"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can view product variants" ON public.product_variants;
DROP POLICY IF EXISTS "Allow read product variants" ON public.product_variants;
CREATE POLICY "Allow read product variants"
  ON public.product_variants FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can view qr codes" ON public.qr_codes;
DROP POLICY IF EXISTS "Allow read qr codes" ON public.qr_codes;
CREATE POLICY "Allow read qr codes"
  ON public.qr_codes FOR SELECT
  TO anon, authenticated
  USING (true);

-- Write policies for authenticated users / administrators
DROP POLICY IF EXISTS "Admins can insert categories" ON public.categories;
CREATE POLICY "Admins can insert categories"
  ON public.categories FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can update categories" ON public.categories;
CREATE POLICY "Admins can update categories"
  ON public.categories FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can insert products" ON public.products;
CREATE POLICY "Admins can insert products"
  ON public.products FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can update products" ON public.products;
CREATE POLICY "Admins can update products"
  ON public.products FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can delete products" ON public.products;
CREATE POLICY "Admins can delete products"
  ON public.products FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can insert product variants" ON public.product_variants;
CREATE POLICY "Admins can insert product variants"
  ON public.product_variants FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can update product variants" ON public.product_variants;
CREATE POLICY "Admins can update product variants"
  ON public.product_variants FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can delete product variants" ON public.product_variants;
CREATE POLICY "Admins can delete product variants"
  ON public.product_variants FOR DELETE TO authenticated
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can insert qr codes" ON public.qr_codes;
CREATE POLICY "Admins can insert qr codes"
  ON public.qr_codes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admins can update qr codes" ON public.qr_codes;
CREATE POLICY "Admins can update qr codes"
  ON public.qr_codes FOR UPDATE TO authenticated
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- -----------------------------------------------------------------------------
-- 3. Public Customer QR Token Lookup Function (compatible with UUID or TEXT token)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_product_by_token(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr RECORD;
  v_variant RECORD;
  v_product RECORD;
  v_category_name TEXT;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INVALID_TOKEN',
      'message', 'QR token is missing or invalid.'
    );
  END IF;

  SELECT id, variant_id, public_token::TEXT AS public_token, is_active
  INTO v_qr
  FROM public.qr_codes
  WHERE public_token::TEXT = btrim(p_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_FOUND',
      'message', 'This QR code was not recognized.'
    );
  END IF;

  IF NOT COALESCE(v_qr.is_active, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INACTIVE_QR',
      'message', 'This QR code is currently inactive.'
    );
  END IF;

  SELECT id, product_id, sku, size, colour, weight, unit, selling_price
  INTO v_variant
  FROM public.product_variants
  WHERE id = v_qr.variant_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'VARIANT_NOT_FOUND',
      'message', 'The product variant linked to this QR code could not be found.'
    );
  END IF;

  SELECT id, product_name, brand, category_id, description, image_url, status
  INTO v_product
  FROM public.products
  WHERE id = v_variant.product_id
  LIMIT 1;

  IF NOT FOUND OR LOWER(COALESCE(v_product.status::TEXT, '')) <> 'published' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'UNPUBLISHED',
      'message', 'This product is currently unavailable or unpublished.'
    );
  END IF;

  SELECT name INTO v_category_name
  FROM public.categories
  WHERE id = v_product.category_id;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'public_token', v_qr.public_token,
      'product_name', v_product.product_name,
      'brand', v_product.brand,
      'category', COALESCE(v_category_name, 'General'),
      'description', v_product.description,
      'image_url', v_product.image_url,
      'sku', v_variant.sku,
      'size', v_variant.size,
      'colour', v_variant.colour,
      'weight', v_variant.weight,
      'unit', v_variant.unit,
      'selling_price', v_variant.selling_price
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_product_by_token(TEXT) TO anon, authenticated;
