# Smart Product QR & Barcode Application

A React + Vite + Tailwind CSS + Supabase application for managing products, SKU variants, permanent QR tokens (`qrcode.react`), Code 128 barcodes (`jsbarcode`), product images in Supabase Storage (`product-images`), demonstration stock quantities (`inventory`), mobile optical scanning (`/scanner`), and public customer product pages (`/p/:token`).

## Environment Variables

Copy `.env.example` to `.env.local` for local development (or configure in Cloudflare Pages for production):

```env
VITE_SUPABASE_URL=https://efchjrdnbtlrmxcnidpf.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_aIORXBuKbzMT38Aer8I_pQ_w208lMxi
VITE_PUBLIC_APP_URL=https://your-project.pages.dev
```

> Never expose Supabase `service_role` or secret keys in frontend environment variables.

## Key Routes

- **`/p/:token`** — Public mobile-responsive product page opened when scanning a product QR code (no login required; never reduces stock).
- **`/scanner`** — Public mobile camera & manual SKU scanner (`html5-qrcode`) for Code 128 barcodes (`SKU`) and QR codes.
- **`/login`** — Administrator authentication.
- **`/dashboard`** — Administrator overview + **Product Image Management** for uploading/replacing images in Supabase Storage.
- **`/inventory`** — Administrator **Demonstration Stock** management (`public.inventory`).
- **`/codes`** — Printable QR Code & Code 128 Barcode label generator using `VITE_PUBLIC_APP_URL` and permanent `public_token` UUIDs.

## Documentation

- [Product Image Upload & Mapping Guide](./docs/PRODUCT_IMAGE_UPLOAD_GUIDE.md)
- [Cloudflare Pages Deployment Guide](./docs/DEPLOYMENT_GUIDE.md)
- [Supabase Migration 002](./supabase/migrations/002_public_scanning_images_and_inventory.sql)

## Commands

```bash
npm run dev      # Start Vite dev server
npm run lint     # Run ESLint checks
npm run build    # Build production bundle into dist/ (includes dist/_redirects)
```
