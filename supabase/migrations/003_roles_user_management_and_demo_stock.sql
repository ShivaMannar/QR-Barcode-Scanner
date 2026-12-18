-- =============================================================================
-- Migration: 003_roles_user_management_and_demo_stock.sql
-- Purpose:
--   1. Support `admin` and `requester` roles in `public.profiles` (default: `requester`).
--   2. Create `public.preassigned_roles` seeded with default admin
--      `venkatavasukrotha@gmail.com` -> `admin`, allowing administrators to
--      pre-assign roles before a user's first login.
--   3. Update `public.handle_new_user()` so `venkatavasukrotha@gmail.com` (or
--      any pre-assigned admin, or the very first registered user if no admin
--      exists yet) automatically receives `role = 'admin'`, while other new
--      accounts receive `role = 'requester'`.
--   4. Update `public.prevent_self_role_change()` and `public.profiles` RLS so
--      verified administrators can change other users' roles between `admin`
--      and `requester` while preventing lockout of the last remaining admin.
--   5. Populate the 8 demonstration stock quantities in `public.inventory`.
-- =============================================================================

-- 1. Allow 'admin' and 'requester' roles (with 'customer' retained for legacy rows)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (LOWER(role) IN ('admin', 'requester', 'customer'));
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'requester';

-- 2. Pre-assigned email roles table (seeded with default admin account)
CREATE TABLE IF NOT EXISTS public.preassigned_roles (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'requester' CHECK (LOWER(role) IN ('admin', 'requester')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON public.preassigned_roles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.preassigned_roles TO authenticated;
ALTER TABLE public.preassigned_roles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'preassigned_roles' AND policyname = 'Admins manage preassigned roles'
  ) THEN
    CREATE POLICY "Admins manage preassigned roles"
      ON public.preassigned_roles
      FOR ALL
      TO authenticated
      USING ((SELECT public.is_admin()))
      WITH CHECK ((SELECT public.is_admin()));
  END IF;
END $$;

INSERT INTO public.preassigned_roles (email, role, updated_at)
VALUES ('venkatavasukrotha@gmail.com', 'admin', now())
ON CONFLICT (email) DO UPDATE
  SET role = 'admin',
      updated_at = now();

-- Promote existing profile row if venkatavasukrotha@gmail.com already exists
UPDATE public.profiles
SET role = 'admin',
    updated_at = now()
WHERE LOWER(btrim(COALESCE(email, ''))) = 'venkatavasukrotha@gmail.com';

-- Convert any legacy 'customer' profiles to 'requester'
UPDATE public.profiles
SET role = 'requester',
    updated_at = now()
WHERE LOWER(btrim(COALESCE(role, ''))) = 'customer';

-- 3. Automatically assign 'admin' to pre-assigned admin emails (or first user if no admin exists), otherwise 'requester'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean_email TEXT;
  v_preassigned_role TEXT;
  v_has_any_admin BOOLEAN;
  v_target_role TEXT := 'requester';
BEGIN
  v_clean_email := LOWER(btrim(COALESCE(NEW.email, '')));

  SELECT LOWER(role)
  INTO v_preassigned_role
  FROM public.preassigned_roles
  WHERE LOWER(btrim(email)) = v_clean_email
  LIMIT 1;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE LOWER(role) = 'admin'
  ) INTO v_has_any_admin;

  IF v_preassigned_role = 'admin'
     OR v_clean_email = 'venkatavasukrotha@gmail.com'
     OR NOT COALESCE(v_has_any_admin, false) THEN
    v_target_role := 'admin';
  ELSIF v_preassigned_role = 'requester' THEN
    v_target_role := 'requester';
  ELSE
    v_target_role := 'requester';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    v_target_role,
    now()
  )
  ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(EXCLUDED.email, public.profiles.email),
        role = CASE
          WHEN LOWER(public.profiles.role) = 'admin' THEN 'admin'
          ELSE EXCLUDED.role
        END,
        updated_at = now();

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 4. Allow verified Admins to update user roles ('admin' <-> 'requester'), block non-admins, and prevent demoting the last admin
CREATE OR REPLACE FUNCTION public.prevent_self_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_other_admins INTEGER := 0;
BEGIN
  NEW.role := LOWER(btrim(COALESCE(NEW.role, 'requester')));

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    -- Only SQL superuser (auth.uid() IS NULL) or a verified Admin can modify roles
    IF (SELECT auth.uid()) IS NOT NULL AND NOT (SELECT public.is_admin()) THEN
      RAISE EXCEPTION 'Forbidden: Only administrators can change user roles.';
    END IF;

    -- Prevent removing admin privileges if this user is the last remaining admin
    IF LOWER(COALESCE(OLD.role, '')) = 'admin' AND NEW.role <> 'admin' THEN
      SELECT count(*)
      INTO v_other_admins
      FROM public.profiles
      WHERE LOWER(role) = 'admin'
        AND id <> OLD.id;

      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'Cannot change role: At least one administrator account must remain active.';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_self_role_change() FROM PUBLIC, anon, authenticated;

-- Allow Admins to update any profile row (including role), while non-admins can only update their own non-role details
ALTER POLICY "Users can update own non-role profile details" ON public.profiles
  TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()))
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- 5. Set sample demonstration stock quantities for the 8 existing variants
UPDATE public.inventory AS inv
SET quantity = demo.qty,
    updated_at = now()
FROM public.product_variants AS pv
JOIN (
  VALUES
    ('TSH001-M-BLK', 20),
    ('TSH001-L-BLK', 15),
    ('TSH001-XL-WHT', 10),
    ('TSH002-M-BLU', 12),
    ('TSH002-L-BLU', 8),
    ('RICE001-1KG', 50),
    ('RICE001-5KG', 25),
    ('FLOUR001-1KG', 40)
) AS demo(sku, qty) ON UPPER(pv.sku) = demo.sku
WHERE inv.variant_id = pv.id;

NOTIFY pgrst, 'reload schema';
