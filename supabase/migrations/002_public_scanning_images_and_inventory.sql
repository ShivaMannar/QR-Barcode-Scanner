-- =============================================================================
-- Migration: 002_public_scanning_images_and_inventory.sql
-- Purpose:
--   1. Restrict direct public/anonymous SELECT access on internal tables
--      (categories, products, product_variants, qr_codes, profiles, inventory)
--      while preserving verified administrator access via RLS.
--   2. Create public.inventory (1-to-1 with product_variants, quantity >= 0)
--      and initialize existing variants with quantity = 0 (no invented stock).
--   3. Create secure public lookup RPCs with fixed empty search_path:
--      - public.get_public_product_by_token(p_token UUID)
--      - public.get_public_qr_by_sku(p_sku TEXT)
--   4. Create/verify Supabase Storage bucket `product-images` (5 MB limit,
--      JPG/JPEG/PNG/WebP, public read, admin-only upload/update/delete).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 1. ADMIN ROLE HELPER & TRIGGER FUNCTION HARDENING
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND LOWER(COALESCE(role, '')) IN ('admin', 'administrator')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'customer'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(EXCLUDED.email, public.profiles.email);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.prevent_self_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF (SELECT auth.uid()) IS NOT NULL THEN
      RAISE EXCEPTION 'Forbidden: Users are not permitted to modify administrator roles.';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_self_role_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_self_role_change ON public.profiles;
CREATE TRIGGER trg_prevent_self_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_role_change();

-- Remove legacy broken function that referenced non-existent products.name
DROP FUNCTION IF EXISTS public.create_product_with_variants(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, JSONB);

-- =============================================================================
-- 2. INVENTORY TABLE & INITIALIZATION (QUANTITY = 0 FOR EXISTING VARIANTS)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID NOT NULL UNIQUE REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Initialize missing inventory rows for existing product_variants with quantity = 0
INSERT INTO public.inventory (variant_id, quantity, updated_at)
SELECT pv.id, 0, now()
FROM public.product_variants pv
WHERE NOT EXISTS (
  SELECT 1 FROM public.inventory i WHERE i.variant_id = pv.id
)
ON CONFLICT (variant_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_product_variant_inventory()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.inventory (variant_id, quantity, updated_at)
  VALUES (NEW.id, 0, now())
  ON CONFLICT (variant_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_product_variant_inventory() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_create_variant_inventory ON public.product_variants;
CREATE TRIGGER trg_create_variant_inventory
  AFTER INSERT ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_product_variant_inventory();

-- =============================================================================
-- 3. INDEX OPTIMIZATION (FOREIGN KEY INDEXES & DUPLICATE INDEX CLEANUP)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants(product_id);

DROP INDEX IF EXISTS public.idx_product_variants_sku;
DROP INDEX IF EXISTS public.idx_qr_codes_public_token;
DROP INDEX IF EXISTS public.idx_qr_codes_variant_id;

-- =============================================================================
-- 4. STRICT TABLE PRIVILEGES & ROW LEVEL SECURITY (ADMIN-ONLY DIRECT ACCESS)
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Do NOT make internal tables publicly readable by anon
REVOKE ALL ON public.categories FROM anon;
REVOKE ALL ON public.products FROM anon;
REVOKE ALL ON public.product_variants FROM anon;
REVOKE ALL ON public.qr_codes FROM anon;
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.inventory FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_variants TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qr_codes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

-- Profiles RLS
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Users can update own non-role profile details" ON public.profiles;
CREATE POLICY "Users can update own non-role profile details"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- Categories RLS (Admin only)
DROP POLICY IF EXISTS "Allow read categories" ON public.categories;
DROP POLICY IF EXISTS "Admins can view categories" ON public.categories;
CREATE POLICY "Admins can view categories"
  ON public.categories FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert categories" ON public.categories;
CREATE POLICY "Admins can insert categories"
  ON public.categories FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update categories" ON public.categories;
CREATE POLICY "Admins can update categories"
  ON public.categories FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete categories" ON public.categories;
CREATE POLICY "Admins can delete categories"
  ON public.categories FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Products RLS (Admin only)
DROP POLICY IF EXISTS "Allow read products" ON public.products;
DROP POLICY IF EXISTS "Admins can view products" ON public.products;
CREATE POLICY "Admins can view products"
  ON public.products FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert products" ON public.products;
CREATE POLICY "Admins can insert products"
  ON public.products FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update products" ON public.products;
CREATE POLICY "Admins can update products"
  ON public.products FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete products" ON public.products;
CREATE POLICY "Admins can delete products"
  ON public.products FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Product Variants RLS (Admin only)
DROP POLICY IF EXISTS "Allow read product variants" ON public.product_variants;
DROP POLICY IF EXISTS "Admins can view product variants" ON public.product_variants;
CREATE POLICY "Admins can view product variants"
  ON public.product_variants FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert product variants" ON public.product_variants;
CREATE POLICY "Admins can insert product variants"
  ON public.product_variants FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update product variants" ON public.product_variants;
CREATE POLICY "Admins can update product variants"
  ON public.product_variants FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete product variants" ON public.product_variants;
CREATE POLICY "Admins can delete product variants"
  ON public.product_variants FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- QR Codes RLS (Admin only)
DROP POLICY IF EXISTS "Allow read qr codes" ON public.qr_codes;
DROP POLICY IF EXISTS "Admins can view qr codes" ON public.qr_codes;
CREATE POLICY "Admins can view qr codes"
  ON public.qr_codes FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert qr codes" ON public.qr_codes;
CREATE POLICY "Admins can insert qr codes"
  ON public.qr_codes FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update qr codes" ON public.qr_codes;
CREATE POLICY "Admins can update qr codes"
  ON public.qr_codes FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete qr codes" ON public.qr_codes;
CREATE POLICY "Admins can delete qr codes"
  ON public.qr_codes FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Inventory RLS (Admin only)
DROP POLICY IF EXISTS "Admins can view inventory" ON public.inventory;
CREATE POLICY "Admins can view inventory"
  ON public.inventory FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can insert inventory" ON public.inventory;
CREATE POLICY "Admins can insert inventory"
  ON public.inventory FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update inventory" ON public.inventory;
CREATE POLICY "Admins can update inventory"
  ON public.inventory FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete inventory" ON public.inventory;
CREATE POLICY "Admins can delete inventory"
  ON public.inventory FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- =============================================================================
-- 5. SECURE PUBLIC QR LOOKUP: get_public_product_by_token(p_token UUID)
-- =============================================================================

-- Rename legacy TEXT overload (if present) to avoid PostgREST PGRST203 overload ambiguity
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'get_public_product_by_token'
      AND pg_get_function_identity_arguments(p.oid) = 'p_token text'
  ) THEN
    ALTER FUNCTION public.get_public_product_by_token(TEXT)
      RENAME TO _legacy_get_public_product_by_token_text;
    REVOKE ALL ON FUNCTION public._legacy_get_public_product_by_token_text(TEXT)
      FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.get_public_product_by_token(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qr RECORD;
  v_variant RECORD;
  v_product RECORD;
  v_stock_qty INTEGER := 0;
  v_available_qty INTEGER := 0;
  v_in_stock BOOLEAN := false;
BEGIN
  IF p_token IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_FOUND',
      'message', 'Product not found. Please check the QR code.'
    );
  END IF;

  SELECT id, variant_id, public_token, is_active
  INTO v_qr
  FROM public.qr_codes
  WHERE public_token = p_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_FOUND',
      'message', 'Product not found. Please check the QR code.'
    );
  END IF;

  IF NOT COALESCE(v_qr.is_active, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INACTIVE_QR',
      'message', 'This product code is currently unavailable.'
    );
  END IF;

  SELECT id, product_id, sku, size, colour, weight, unit, selling_price, is_available
  INTO v_variant
  FROM public.product_variants
  WHERE id = v_qr.variant_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'NOT_FOUND',
      'message', 'Product not found. Please check the QR code.'
    );
  END IF;

  SELECT id, product_name, brand, description, image_url, status
  INTO v_product
  FROM public.products
  WHERE id = v_variant.product_id
  LIMIT 1;

  IF NOT FOUND OR LOWER(COALESCE(v_product.status, '')) <> 'published' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'UNPUBLISHED',
      'message', 'This product is currently unavailable.'
    );
  END IF;

  SELECT COALESCE(quantity, 0)
  INTO v_stock_qty
  FROM public.inventory
  WHERE variant_id = v_variant.id
  LIMIT 1;

  v_available_qty := GREATEST(COALESCE(v_stock_qty, 0), 0);
  v_in_stock := (v_available_qty > 0) AND COALESCE(v_variant.is_available, true);

  -- Return ONLY the 12 public product fields (never expose internal IDs or admin data)
  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'product_name', v_product.product_name,
      'brand', v_product.brand,
      'description', v_product.description,
      'image_url', v_product.image_url,
      'sku', v_variant.sku,
      'size', v_variant.size,
      'colour', v_variant.colour,
      'weight', v_variant.weight,
      'unit', v_variant.unit,
      'selling_price', v_variant.selling_price,
      'available_quantity', v_available_qty,
      'product_availability', CASE WHEN v_in_stock THEN 'In Stock' ELSE 'Out of Stock' END
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_product_by_token(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_product_by_token(UUID) TO anon, authenticated;

-- =============================================================================
-- 6. SECURE BARCODE SKU LOOKUP: get_public_qr_by_sku(p_sku TEXT)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_public_qr_by_sku(p_sku TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean_sku TEXT;
  v_variant RECORD;
  v_product RECORD;
  v_qr RECORD;
BEGIN
  v_clean_sku := btrim(COALESCE(p_sku, ''));
  IF v_clean_sku = '' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'SKU_NOT_FOUND',
      'message', 'Please scan or enter a valid barcode SKU.'
    );
  END IF;

  SELECT id, product_id, sku
  INTO v_variant
  FROM public.product_variants
  WHERE UPPER(sku) = UPPER(v_clean_sku)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'SKU_NOT_FOUND',
      'message', 'Product variant not found for SKU "' || v_clean_sku || '". Please check the barcode.'
    );
  END IF;

  SELECT id, status
  INTO v_product
  FROM public.products
  WHERE id = v_variant.product_id
  LIMIT 1;

  IF NOT FOUND OR LOWER(COALESCE(v_product.status, '')) <> 'published' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'UNPUBLISHED',
      'message', 'This product is currently unavailable.'
    );
  END IF;

  SELECT public_token, is_active
  INTO v_qr
  FROM public.qr_codes
  WHERE variant_id = v_variant.id
  LIMIT 1;

  IF NOT FOUND OR NOT COALESCE(v_qr.is_active, false) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error_code', 'INACTIVE_QR',
      'message', 'This product code is currently unavailable.'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'sku', v_variant.sku,
      'public_token', v_qr.public_token::TEXT
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_qr_by_sku(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_qr_by_sku(TEXT) TO anon, authenticated;

-- =============================================================================
-- 7. SUPABASE STORAGE BUCKET (`product-images`) & ADMIN-ONLY UPLOAD RLS
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public users can view product images" ON storage.objects;
CREATE POLICY "Public users can view product images"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Admins can upload product images" ON storage.objects;
CREATE POLICY "Admins can upload product images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update product images" ON storage.objects;
CREATE POLICY "Admins can update product images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.is_admin()))
  WITH CHECK (bucket_id = 'product-images' AND (SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete product images" ON storage.objects;
CREATE POLICY "Admins can delete product images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.is_admin()));
