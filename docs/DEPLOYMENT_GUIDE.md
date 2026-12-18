# Cloudflare Free HTTPS Deployment Guide

This guide walks through deploying the **Smart Product QR & Barcode Application** to **Cloudflare's free HTTPS edge** (`*.pages.dev` or `*.workers.dev`) so that `/login`, `/users`, QR labels (`/p/:token`), and the mobile barcode scanner (`/scanner`) work from any Android or iPhone.

> **Security Rule:** Only configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_PUBLIC_APP_URL` in frontend environment variables. **Never** add your Supabase `service_role` or secret API keys to `.env`, GitHub, or Cloudflare.

---

## Fastest Option (30 Seconds — No Git Required)

### Method A: One-Command Terminal Deploy (Cloudflare Free Tier)
Open PowerShell in `c:\Internal Project\QrScan` and run:
```bash
npm run deploy
```
1. Your browser will open once to sign in to Cloudflare (`venkatavasukrotha@gmail.com`)—click **Allow**.
2. Wrangler uploads the static SPA (`wrangler.jsonc` with `not_found_handling: "single-page-application"`) and prints your live free HTTPS URL (`https://smart-product-qr.<your-subdomain>.workers.dev`).

### Method B: Browser Drag-and-Drop on Cloudflare Pages
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** tab → **Upload assets**.
2. Enter project name `smart-product-qr` and click **Create project**.
3. Drag and drop `c:\Internal Project\QrScan\smart-product-qr-dist.zip` (or the `dist` folder) and click **Deploy site**.
4. Your site is immediately live at `https://smart-product-qr.pages.dev`!

---

## 1. Push the Existing Project to GitHub

1. Confirm `.gitignore` excludes `node_modules`, `dist`, and `*.local` (so `.env.local` is never committed).
2. Open a terminal in `c:\Internal Project\QrScan` (with Git installed, or use **GitHub Desktop**):
   ```bash
   git init
   git add .
   git commit -m "Fix public QR/barcode scanning, Storage images, demo inventory, and Cloudflare SPA routing"
   git branch -M main
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPO_NAME>.git
   git push -u origin main
   ```
   *(If the repository is already initialized and connected to GitHub, run `git add .`, `git commit -m "..."`, and `git push`.)*

---

## 2. Create a Cloudflare Pages Project

1. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. In the left sidebar, go to **Workers & Pages** (or **Compute (Workers) → Pages**).
3. Click **Create**, select the **Pages** tab, and choose either:
   - **Connect to Git** (recommended for continuous deployments via GitHub — continue to Section 3 below), **or**
   - **Upload assets** (fastest one-minute deploy without Git CLI: name your project e.g. `smart-product-qr`, drag-and-drop your built `c:\Internal Project\QrScan\dist` folder, and click **Deploy site** — your deployed app automatically detects its live `.pages.dev` HTTPS origin!).

---

## 3. Connect Your GitHub Repository

1. Authorize Cloudflare to access your GitHub account if prompted.
2. Select your repository (`<YOUR_REPO_NAME>`) and click **Begin setup**.
3. Set **Production branch** to `main`.

---

## 4 & 5. Configure Vite Build Command & Output Directory

Under **Build settings**, enter:

- **Framework preset**: `Vite` (or `None`)
- **Build command**:
  ```bash
  npm run build
  ```
- **Build output directory**:
  ```text
  dist
  ```

> **SPA Routing Note:** This project includes `public/_redirects` (`/* /index.html 200`), which Vite automatically copies into `dist/_redirects`. Cloudflare Pages uses this rule so opening `/p/<PUBLIC_TOKEN>` or `/scanner` directly from a phone—and refreshing the page—always loads the React app cleanly instead of returning a 404.

---

## 6. Configure Environment Variables

Expand **Environment variables (advanced)** and add these three variables for **Production** (and **Preview** if desired):

| Variable Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://efchjrdnbtlrmxcnidpf.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_aIORXBuKbzMT38Aer8I_pQ_w208lMxi` |
| `VITE_PUBLIC_APP_URL` | `https://<your-project-name>.pages.dev` *(use a placeholder on first deploy if you don't know the exact subdomain yet, then update in Step 9)* |

> **Important:** Because Vite embeds `VITE_*` environment variables at **build time**, changing any `VITE_*` variable in Cloudflare Pages requires triggering a **Retry deployment / Redeploy** for the new value to take effect.

---

## 7. Deploy the Application

1. Click **Save and Deploy**.
2. Cloudflare Pages will clone the repository, run `npm install` and `npm run build`, and publish the `dist` directory to Cloudflare's global HTTPS edge network (typically within 60–90 seconds).

---

## 8. Find Your Public HTTPS URL

1. Once the build status shows **Success**, click **Continue to project**.
2. At the top of your Cloudflare Pages project overview, copy your live HTTPS domain, for example:
   ```text
   https://smart-product-qr.pages.dev
   ```
   *(If you attach a custom domain under **Custom domains**, use that HTTPS domain instead, without a trailing slash.)*

---

## 9. Update `VITE_PUBLIC_APP_URL`

If the assigned `.pages.dev` URL differs from what you entered in Step 6:

1. Go to **Cloudflare Pages → Your Project → Settings → Environment variables**.
2. Edit `VITE_PUBLIC_APP_URL` (with **no** trailing slash):
   ```text
   VITE_PUBLIC_APP_URL=https://smart-product-qr.pages.dev
   ```
3. Save the variable.

*(Optional for local label generation)* Also update `.env.local` on your development machine if you generate printable labels locally:
```env
VITE_PUBLIC_APP_URL=https://smart-product-qr.pages.dev
```

---

## 10. Redeploy & Regenerate QR Label Images Using Permanent Tokens

1. In Cloudflare Pages, go to **Deployments**, click the `•••` menu on the latest deployment, and select **Retry deployment** so Vite rebuilds the bundle with the updated `VITE_PUBLIC_APP_URL`.
2. Open your deployed site (`https://smart-product-qr.pages.dev/login`), sign in as an Administrator, and navigate to **`/codes` (QR & Barcode Generator)**.
3. Verify the **Public App Base URL** box shows your `https://....pages.dev` URL (and that the yellow `localhost` warning is gone).
4. **Regenerate and reprint your QR labels**:
   - Any QR code image previously downloaded or printed while `VITE_PUBLIC_APP_URL` was `http://localhost:5173` literally encodes `http://localhost:5173/p/<TOKEN>` inside its black-and-white QR pattern—which points to the phone itself when scanned.
   - Your **8 permanent `public_token` UUIDs in Supabase remain 100% unchanged**.
   - Simply select each variant in `/codes` and click **Download QR Code**, **Download Both / Full Label**, or **Print Label** to export fresh QR images encoding `https://<your-project>.pages.dev/p/<PUBLIC_TOKEN>`.
   - Code 128 barcodes encode only the variant SKU (e.g. `RICE001-1KG`) and do not change across domains; scan them anytime at `https://<your-project>.pages.dev/scanner`.
