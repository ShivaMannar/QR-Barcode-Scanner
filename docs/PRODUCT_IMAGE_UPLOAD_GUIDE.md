# Product Image Upload & Mapping Guide

This guide explains how product images are stored in **Supabase Storage** (`product-images` bucket) and linked to `public.products.image_url` so published products display real images on mobile phones without requiring customer login.

---

## 1. Verify or Create the `product-images` Bucket

Migration `supabase/migrations/002_public_scanning_images_and_inventory.sql` configures the bucket automatically. To verify it manually in the **Supabase Dashboard**:

1. Open your Supabase project (`efchjrdnbtlrmxcnidpf`) and navigate to **Storage → Buckets**.
2. Confirm a bucket named **`product-images`** exists with:
   - **Public bucket**: Enabled (`true`) — allows customers scanning a QR code to view published product images via public HTTPS URLs without signing in.
   - **File size limit**: `5 MB` (`5,242,880` bytes).
   - **Allowed MIME types**: `image/jpeg`, `image/jpg`, `image/png`, `image/webp`.
3. Under **Storage → Policies** (`storage.objects`), confirm:
   - `Public users can view product images` (`SELECT` for `anon, authenticated` where `bucket_id = 'product-images'`).
   - `Admins can upload product images`, `Admins can update product images`, and `Admins can delete product images` (`INSERT`, `UPDATE`, `DELETE` restricted to `authenticated` administrators via `(SELECT public.is_admin())`).
   - Anonymous visitors **cannot** upload, replace, or delete files.

---

## 2. Upload Images from the Administrator Dashboard (Recommended)

This is the fastest way to attach images to the four existing sample products without creating duplicate records:

1. Sign in at `/login` using an administrator account (`public.profiles.role = 'admin'`).
2. Open **`/dashboard`** (**Administrator Dashboard**) and scroll to **Product Image Management**.
3. Locate each of the four existing products:
   - **Premium Cotton T-Shirt — Fashion Hub** (`TSH001-M-BLK`, `TSH001-L-BLK`, `TSH001-XL-WHT`)
   - **Classic Round Neck T-Shirt — Urban Wear** (`TSH002-M-BLU`, `TSH002-L-BLU`)
   - **Premium Basmati Rice — Royal Foods** (`RICE001-1KG`, `RICE001-5KG`)
   - **Whole Wheat Flour — Daily Fresh** (`FLOUR001-1KG`)
4. Click **Upload Image** (or **Replace Image** if an image already exists) and choose a `JPG`, `JPEG`, `PNG`, or `WebP` file up to `5 MB` from your computer or mobile phone.
5. The application automatically:
   - Uploads the file to `product-images/products/<timestamp>-<uuid>-<slug>.<ext>` (preventing filename collisions).
   - Retrieves its public HTTPS URL.
   - Updates `public.products.image_url` for that product.
   - Shows **Upload Confirmed** and a live preview link.

You can also upload or replace images when creating or editing a product at **`/products/add`** or **`/products/:id/edit`**.

---

## 3. Upload Images Manually Using Supabase Storage

If you prefer uploading image files directly in the Supabase Dashboard:

1. Go to **Supabase Dashboard → Storage → `product-images`**.
2. Open (or create) the `products` folder.
3. Click **Upload files** and select your product images (e.g., `cotton-tshirt.jpg`, `round-neck-tshirt.jpg`, `basmati-rice.jpg`, `whole-wheat-flour.jpg`).
4. Click the uploaded file and click **Get URL** to copy its public URL, which follows this format:
   ```text
   https://efchjrdnbtlrmxcnidpf.supabase.co/storage/v1/object/public/product-images/products/cotton-tshirt.jpg
   ```

> **Important:** Simply naming a file in a CSV or uploading a file into Storage does **not** automatically link it to a product row. You must associate the uploaded URL (or storage path) with `public.products.image_url` as shown in Section 4.

---

## 4. Associate Each Image With the Correct Product

After uploading manually (or when using `product_image_mapping_template.csv` as a planning worksheet):

### Option A — Via Edit Product UI
1. Open **`/products`**, click the **Edit** icon next to the product.
2. Paste the public Storage URL into the **Public Image URL (`products.image_url`)** input.
3. Click **Save Product & Variant Changes**.

### Option B — Via Supabase SQL Editor
Run an `UPDATE` matching the existing product name (this updates `image_url` in-place without changing IDs, SKUs, or permanent QR tokens):

```sql
UPDATE public.products
SET image_url = 'https://efchjrdnbtlrmxcnidpf.supabase.co/storage/v1/object/public/product-images/products/cotton-tshirt.jpg',
    updated_at = now()
WHERE product_name = 'Premium Cotton T-Shirt' AND brand = 'Fashion Hub';
```

### Using `product_image_mapping_template.csv`
The root file `product_image_mapping_template.csv` provides a reference worksheet with `product_name`, `sku`, `image_filename`, and `image_url`:
1. Upload each local `image_filename` to the `product-images` bucket first.
2. Copy the resulting public URL into the `image_url` column of your worksheet.
3. Paste each `image_url` into the matching product via **Edit Product** or an `UPDATE` statement.

---

## 5. Verify the Image URL

1. Copy the value stored in `products.image_url` (or click **Preview Public Page** in the Dashboard Image Management card).
2. Open an **Incognito / Private browser window** (or a separate mobile phone not signed into the admin console).
3. Open both:
   - The raw image URL (`https://efchjrdnbtlrmxcnidpf.supabase.co/storage/v1/object/public/product-images/...`) — confirm the image renders directly with HTTP `200`.
   - The product QR URL (`/p/<PUBLIC_TOKEN>`) — confirm the image appears at the top of the public product card.

---

## 6. Troubleshoot Broken Images

| Symptom | Cause | Fix |
| --- | --- | --- |
| `"Product Image Not Uploaded Yet"` placeholder appears | `products.image_url` is `NULL` or empty | Upload an image in **Dashboard → Product Image Management** |
| Image URL returns `400` / `404 Bucket not found` | `product-images` bucket missing or typo in path | Verify bucket name is `product-images` and file path matches Storage |
| Image works for Admin but fails in Incognito / mobile | Bucket is set to Private or missing `SELECT` policy | Ensure `product-images` is **Public** and `"Public users can view product images"` policy exists on `storage.objects` |
| Upload fails with `Row-level security policy` error | Logged-in user is not marked `admin` in `public.profiles` | Set `role = 'admin'` for your user ID in `public.profiles` via Supabase SQL Editor |
| Upload rejected before network call | File > 5 MB or unsupported format (e.g. `.bmp`, `.svg`, `.heic`) | Export/compress image as `.jpg`, `.jpeg`, `.png`, or `.webp` under `5 MB` |
