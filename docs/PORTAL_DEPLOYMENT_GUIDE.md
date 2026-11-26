# GenAlpha OMR — Complete Production Deployment Guide

This guide walks through deploying the **GenAlpha OMR Monorepo Platform** end-to-end on **`omrtech.app`**:

1. **PostgreSQL Database (`packages/db`)** — Supabase PostgreSQL (`omr-system`, project ref `vjcoeyscisvzopecbpqw`, region `eu-north-1`) + Prisma `6.19.3`
2. **Companion Mobile Sync API (`apps/api`)** — Render Web Service (`https://genalpha-omr-api.onrender.com`)
3. **Multi-Tenant Web Portal (`apps/web`)** — Vercel (`https://omrtech.app`, `https://www.omrtech.app` & wildcard `*.omrtech.app`)
4. **Transactional Email Engine (`apps/web/lib/email.ts`)** — Resend (`noreply@omrtech.app`)
5. **Offline-First Unified App (`apps/omr-app`)** — Tauri v2 signed universal Android APK & Windows Desktop Setup (`v0.1.0`)

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────────────┐
│                  Vercel (apps/web — Next.js 16)                │
│   Multi-tenant Subdomain Portal (*.omrtech.app)                │
│   SuperAdmin Control Room • Director • Admin • Examiner Web    │
│   Resend Transactional Emails • 25x25mm Square Candidate QR    │
└───────────────────────────────┬────────────────────────────────┘
                                │ Prisma ORM (Transaction Pooler :6543)
                                ▼
┌────────────────────────────────────────────────────────────────┐
│       Supabase PostgreSQL (omr-system • eu-north-1)            │
│     Schema managed in packages/db/prisma/schema.prisma         │
└───────────────────────────────▲────────────────────────────────┘
                                │ Prisma ORM (Session Pooler :5432)
┌───────────────────────────────┴────────────────────────────────┐
│          Render Web Service (apps/api — Express)               │
│   Mobile Sync API (/api/omr/provision, /auth, /exams,          │
│   /results/ingest, /examiners/:id/history, /health)            │
└───────────────────────────────▲────────────────────────────────┘
                                │ HTTPS + Bearer JWT
┌───────────────────────────────┴────────────────────────────────┐
│         GenAlpha OMR Mobile (apps/omr-app — Tauri v2)          │
│   SQLite Offline Vault • jsQR + ZXing • Reject/Regrade Queue   │
└────────────────────────────────────────────────────────────────┘
```

---

## Step 1: Supabase Database Setup (`Connect to your project` Modal)

In the Supabase **Connect to your project → Direct Connection string** dialog, Supabase offers three connection methods. You will copy **two** URI strings from that dialog:

### Which Radio Button to Choose in Supabase

| Where You Use It | Supabase Radio Button to Select | Port | Why |
| --- | --- | --- | --- |
| **1. Local Terminal (`prisma db push`) & Render (`apps/api`)** | **Session pooler** *(currently selected in your screenshot)* | `5432` | IPv4-compatible and supports stateful Prisma schema push (`prisma db push`) as well as Render's single persistent Express server. |
| **2. Vercel (`apps/web`) Production Runtime** | **Transaction pooler** | `6543` | IPv4-compatible and multiplexes hundreds of concurrent Vercel serverless function requests without hitting `Max client connections reached`. Append `?pgbouncer=true&connection_limit=3&sslmode=require`. |
| *(Do Not Use)* | *Direct connection* | `5432` | Uses **IPv6-only** (`db.vjcoeyscisvzopecbpqw.supabase.co`) by default, which fails from IPv4 networks (Vercel, Render, and most Windows ISP connections) unless you purchase Supabase's IPv4 add-on. |

### Push the Prisma Schema to Supabase (Run Once From Your PC Terminal)

1. Open PowerShell in the project root (`c:\Users\sammy_coord\genalpha_omr`).
2. Set `DATABASE_URL` to your **Session pooler (`:5432`)** URI and push the schema:
   ```powershell
   $env:DATABASE_URL="postgresql://postgres.vjcoeyscisvzopecbpqw:[YOUR-PASSWORD]@aws-1-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=require"
   npx prisma@6.19.3 db push --schema=packages/db/prisma/schema.prisma
   npx prisma@6.19.3 generate --schema=packages/db/prisma/schema.prisma
   ```
3. Confirm in **Supabase Dashboard → Table Editor** that tables (`School`, `SchoolGroup`, `User`, `OmrExam`, `OmrStudentSheet`, `ResultPackage`, `ResultItem`, etc.) have been created.

---

## Step 2: Resend Email Engine Setup (`apps/web/lib/email.ts`)

The portal's email engine ([`apps/web/lib/email.ts`](file:///c:/Users/sammy_coord/genalpha_omr/apps/web/lib/email.ts)) dispatches transactional emails for:
- Single-campus School Welcome (`sendSchoolWelcomeEmail`)
- Multi-campus Director Welcome (`sendDirectorWelcomeEmail`)
- Campus/School Admin Onboarding (`sendAdminWelcomeEmail`)
- OMR Examiner Onboarding with Examiner Code & Temporary Password (`sendExaminerWelcomeEmail`)
- OMR Script Rejected for Re-Grading Notification (`sendOmrScriptRejectedEmail`)
- Password Reset (`sendPasswordResetEmail`)
- Profile Security Alert (`sendProfileUpdateEmail`)
- School Suspension / Reactivation / Deletion & Bulk Newsletters (`sendSchoolSuspensionEmail`, `sendSchoolUnsuspendEmail`, `sendSchoolDeletionEmail`, `sendNewsletterEmail`)

### Verify `omrtech.app` in Resend
1. Log in to [Resend Dashboard → Domains](https://resend.com/domains) and click **Add Domain**.
2. Enter `omrtech.app` (choose region closest to your users, e.g. `eu-west-1` Ireland).
3. Copy the DNS records shown by Resend (**SPF `TXT`**, **DKIM `TXT`**, and optional **DMARC `TXT`**) into Vercel DNS for `omrtech.app`.
4. Click **Verify DNS Records** in Resend until the status turns **Verified**.
   *(Note: If an email is triggered before DNS verification finishes, `apps/web/lib/email.ts` logs the Resend response and automatically retries via `GenAlpha OMR <onboarding@resend.dev>`.)*

---

## Step 3: Deploy the Companion Sync API on Render (`apps/api`)

Render configuration is pre-wired in [`render.yaml`](file:///c:/Users/sammy_coord/genalpha_omr/render.yaml), [`.render-build.sh`](file:///c:/Users/sammy_coord/genalpha_omr/.render-build.sh), and [`.render-start.sh`](file:///c:/Users/sammy_coord/genalpha_omr/.render-start.sh).

1. Commit and push your repository to GitHub (`main` branch).
2. In [Render Dashboard](https://dashboard.render.com/), click **New + → Web Service** (or **Blueprint**) and connect your GitHub repository.
3. Use these settings:
   - **Name**: `genalpha-omr-api` *(produces `https://genalpha-omr-api.onrender.com`)*
   - **Region**: `Frankfurt (EU Central)` *(closest to Supabase `eu-north-1`)*
   - **Branch**: `main`
   - **Root Directory**: *(leave blank — monorepo root)*
   - **Runtime**: `Node`
   - **Build Command**: `./.render-build.sh`
   - **Start Command**: `./.render-start.sh`
   - **Health Check Path**: `/health`
4. Add **Environment Variables** in Render (see [`apps/api/.env.example`](file:///c:/Users/sammy_coord/genalpha_omr/apps/api/.env.example)):
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = **Supabase Session Pooler (`:5432`)**:
     `postgresql://postgres.vjcoeyscisvzopecbpqw:[YOUR-PASSWORD]@aws-1-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=require`
   - `PORTAL_BASE_URL` = `https://www.omrtech.app`
   - `CORS_ALLOWED_ORIGINS` = `https://omrtech.app,https://www.omrtech.app,https://omr.omrtech.app,https://genalphaedtech.com,https://www.genalphaedtech.com`
   - `OMR_APP_VERSION` = `0.0.8`
   - `NEXTAUTH_SECRET` = *(64-char hex secret — must match Vercel)*
   - `OMR_APP_AUTH_SECRET` = *(64-char hex secret — must match Vercel)*
   - `OMR_PACKAGE_SIGNING_KEY` = *(64-char hex secret — must match Vercel)*
   - `INTERNAL_API_SECRET` = *(64-char hex secret — must match Vercel)*
5. Click **Deploy Web Service** and verify `GET https://genalpha-omr-api.onrender.com/health` returns `{"status":"ok","database":"connected",...}`.

---

## Step 4: Deploy the Multi-Tenant Web Portal on Vercel (`apps/web`)

1. In [Vercel Dashboard](https://vercel.com/new), import your GitHub repository.
2. Configure **Build & Project Settings**:
   - **Framework Preset**: `Next.js`
   - **Root Directory**: `apps/web`
   - *(Vercel automatically reads [`apps/web/vercel.json`](file:///c:/Users/sammy_coord/genalpha_omr/apps/web/vercel.json), which runs `npm install` at monorepo root and builds `@repo/omr-core` before `apps/web`.)*
3. Configure **Environment Variables** in Vercel (see [`apps/web/.env.example`](file:///c:/Users/sammy_coord/genalpha_omr/apps/web/.env.example)):
   - `DATABASE_URL` = **Supabase Transaction Pooler (`:6543`)**:
     `postgresql://postgres.vjcoeyscisvzopecbpqw:[YOUR-PASSWORD]@aws-1-eu-north-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=3&sslmode=require`
   - `NEXTAUTH_URL` = `https://www.omrtech.app`
   - `NEXT_PUBLIC_ROOT_DOMAIN` = `omrtech.app`
   - `NEXT_PUBLIC_PORTAL_URL` = `https://www.omrtech.app`
   - `NEXTAUTH_SECRET` = *(exact same value as Render)*
   - `OMR_APP_AUTH_SECRET` = *(exact same value as Render)*
   - `OMR_PACKAGE_SIGNING_KEY` = *(exact same value as Render)*
   - `INTERNAL_API_SECRET` = *(exact same value as Render)*
   - `PASSWORD_VAULT_SECRET` = *(64-char hex secret for encrypted staff password vault)*
   - `CRON_SECRET` = *(64-char hex secret for `/api/cron/backup`)*
   - `RESEND_API_KEY` = *(your Resend API key `re_...`)*
   - `EMAIL_FROM` = `GenAlpha OMR <noreply@omrtech.app>`
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://vjcoeyscisvzopecbpqw.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = *(your `sb_publishable_...` key)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(your `sb_secret_...` key)*
   - `OMR_APP_VERSION` = `0.0.8`
   - `OMR_INSTALLER_ANDROID_URL` = `https://www.omrtech.app/downloads/omrtech-android-0.0.8.apk` *(optional override when not bundled)*
   - `OMR_INSTALLER_WINDOWS_EXE_URL` = `https://www.omrtech.app/downloads/omrtech-windows-0.0.8-x64-setup.exe` *(optional override when not bundled)*
   - `OMR_INSTALLER_WINDOWS_MSI_URL` = `https://www.omrtech.app/downloads/omrtech-windows-0.0.8-x64.msi` *(optional override when not bundled)*
4. Attach **Custom Domains** in **Vercel → Project → Settings → Domains**:
   - Add `omrtech.app`, `www.omrtech.app`, and `*.omrtech.app` (since Vercel is your domain provider, Vercel configures apex/www/wildcard DNS automatically once added to the project).
5. Verify health after deployment:
   - `GET https://www.omrtech.app/api/health` → HTTP `200` (`{"status":"ok","database":"connected"}`)

---

## Step 5: Mobile & Windows Desktop Releases (`apps/omr-app`)

The signed Android APK and Windows Desktop `.exe` (NSIS) + `.msi` (WiX) installers are built from [`apps/omr-app/.env.production`](file:///c:/Users/sammy_coord/genalpha_omr/apps/omr-app/.env.production) (`VITE_PORTAL_BASE_URL=https://www.omrtech.app`, `VITE_API_BASE_URL=https://www.omrtech.app`, `IS_DEV_BUILD=false`):

- Current installers tracked in [`apps/web/public/downloads/`](file:///c:/Users/sammy_coord/genalpha_omr/apps/web/public/downloads):
  - `omrtech-android-0.0.8.apk` (Android universal APK)
  - `omrtech-windows-0.0.8-x64-setup.exe` (Windows Desktop NSIS Setup installer)
  - `omrtech-windows-0.0.8-x64.msi` (Windows Desktop WiX MSI installer)
- Served directly from Vercel's static Edge CDN at `https://www.omrtech.app/downloads/<file>` (with `/api/omr/download/android`, `/api/omr/download/windows-exe`, and `/api/omr/download/windows-msi` redirecting cleanly).
