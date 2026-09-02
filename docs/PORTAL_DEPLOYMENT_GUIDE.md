# GenAlpha OMR — Production Portal & Backend Deployment Guide

This guide walks you through deploying the complete **GenAlpha OMR Platform** using:
1. **Supabase** (Managed PostgreSQL Database)
2. **Render / Fly.io / Railway** (Rust Axum Backend API)
3. **Vercel** (React + Vite Web Portal Dashboard)
4. **Mobile Android APK** (Examiner Scanner App)

---

## Architecture Overview

```
 ┌─────────────────────────────────────────────────────────────┐
 │                      Vercel Deployment                      │
 │     React + Vite Web Portal Dashboard (Admin / Examiners)   │
 │             https://your-portal.vercel.app                  │
 └──────────────────────────────┬──────────────────────────────┘
                                │ HTTPS API Requests
                                ▼
 ┌─────────────────────────────────────────────────────────────┐
 │              Render / Cloud Backend API Service             │
 │                Rust Axum High-Performance API               │
 │               https://your-api.onrender.com                 │
 └──────────────────────────────┬──────────────────────────────┘
                                │ Connection Pooler (SSL)
                                ▼
 ┌─────────────────────────────────────────────────────────────┐
 │                 Supabase PostgreSQL 16                      │
 │     Automated SQLx Migrations (10 Versioned Tables)         │
 └─────────────────────────────────────────────────────────────┘
```

---

## Step 1: Create Supabase PostgreSQL Database

1. Sign in to [Supabase](https://supabase.com) and click **New Project**.
2. Name your project (e.g. `genalpha-omr`) and choose your preferred region (e.g. `eu-central-1` or `eu-west-1`).
3. Set a strong database password and click **Create new project**.
4. Once provisioned, navigate to **Project Settings** → **Database** → **Connection string**.
5. Select **URI** and choose **Session pooler** (Port `5432`) or **Transaction pooler** (Port `6543`).
6. Copy the connection string. It will look like:
   ```
   postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?sslmode=require
   ```
   *(Note: Remember to replace `[YOUR-PASSWORD]` with the actual database password you created in step 3).*

> [!NOTE]
> All 10 SQLx schema migrations will automatically execute and apply to Supabase the very first time the Backend API starts up!

---

## Step 2: Deploy Backend API (Render / Cloud)

### Option A: Deploy on Render (Recommended)

1. Push your latest code to your GitHub repository:
   ```bash
   https://github.com/samuel-busayo/genalpha-omr
   ```
2. Log in to [Render Dashboard](https://dashboard.render.com).
3. Click **New +** → **Blueprint** and select your `genalpha-omr` GitHub repository (Render will automatically detect [`backend/render.yaml`](file:///c:/Users/sammy_coord/genalpha_omr/backend/render.yaml)).
   *Alternatively, create a **Web Service** manually:*
   - **Root Directory**: `backend`
   - **Environment**: `Rust`
   - **Build Command**: `cargo build --release --bin server`
   - **Start Command**: `./target/release/server`
   - **Health Check Path**: `/api/v1/health`
4. Set the following **Environment Variables** in the Render Dashboard:

| Variable Name | Description / Example Value |
| :--- | :--- |
| `APP_ENV` | `production` |
| `BIND_ADDRESS` | `0.0.0.0:10000` |
| `DATABASE_URL` | Your Supabase PostgreSQL URI (from Step 1) |
| `DATABASE_MAX_CONNECTIONS` | `10` |
| `JWT_SECRET` | Generate a 64-character random string (e.g. `openssl rand -hex 32`) |
| `PACKAGE_SIGNING_SECRET` | Generate a 64-character random string for cryptographic exam signing |
| `RESEND_API_KEY` | Your [Resend.com](https://resend.com) API key for transactional emails |
| `CORS_ALLOWED_ORIGINS` | `https://your-portal.vercel.app,http://localhost:5173` |
| `RUST_LOG` | `genalpha_omr_api=info,tower_http=warn` |

5. Click **Create Web Service**.
6. Render will build the Rust binary and start the API. When the build completes, copy your service URL (e.g., `https://genalpha-omr-api.onrender.com`).

---

## Step 3: Deploy Frontend Portal on Vercel

1. Log in to [Vercel Dashboard](https://vercel.com).
2. Click **Add New…** → **Project** and import your `genalpha-omr` repository.
3. In the project setup screen:
   - **Project Name**: `genalpha-omr-portal`
   - **Framework Preset**: `Vite`
   - **Root Directory**: Click **Edit** and select `frontend`
4. Expand **Environment Variables** and add:

| Key | Value |
| :--- | :--- |
| `VITE_API_URL` | `https://genalpha-omr-api.onrender.com/api/v1` *(replace with your Render backend URL)* |
| `VITE_APP_NAME` | `GenAlpha OMR Portal` |
| `VITE_APP_ENV` | `production` |

5. Click **Deploy**.
6. Vercel will install dependencies, execute `npm run build`, and deploy your SPA portal globally with SSL and CDN caching.
7. Once deployed, note your Vercel URL (e.g., `https://genalpha-omr-portal.vercel.app`) and add it to `CORS_ALLOWED_ORIGINS` in your backend environment variables on Render.

---

## Step 4: Custom Subdomains Configuration (`genalphaedtech.com`)

To expose the complete system under your domain `genalphaedtech.com`, configure the following DNS records in your DNS provider (Cloudflare, Namecheap, GoDaddy, Route 53, etc.):

### 1. DNS Records Table

| Type | Name / Subdomain | Target / Value | Purpose |
| :--- | :--- | :--- | :--- |
| **CNAME** | `omr` | `cname.vercel-dns.com` | **Web Portal Dashboard** (`https://omr.genalphaedtech.com`) |
| **CNAME** | `api.omr` | `[your-app-name].onrender.com` | **Backend API** (`https://api.omr.genalphaedtech.com`) |
| **CNAME** | `admin.omr` | `cname.vercel-dns.com` | **Super Admin Portal** (`https://admin.omr.genalphaedtech.com`) |

---

### 2. Vercel Custom Domain Setup (Web Portal)
1. Go to your **Vercel Project Dashboard** → **Settings** → **Domains**.
2. Add `omr.genalphaedtech.com` and `admin.omr.genalphaedtech.com`.
3. Vercel will automatically verify the DNS CNAME records and issue free automated SSL certificates (Let's Encrypt).

---

### 3. Render Custom Domain Setup (Backend API)
1. Go to your **Render Web Service Dashboard** → **Settings** → **Custom Domains**.
2. Add `api.omr.genalphaedtech.com`.
3. Render will verify the CNAME record and provision an SSL certificate.

---

### 4. Production Environment Alignment
Once your subdomains are active:
- **Backend Environment (`Render`)**:
  ```env
  CORS_ALLOWED_ORIGINS=https://omr.genalphaedtech.com,https://app.omr.genalphaedtech.com,https://admin.omr.genalphaedtech.com,http://localhost:5173
  SUPER_ADMIN_HOST=admin.omr.genalphaedtech.com
  ```
- **Frontend Environment (`Vercel`)**:
  ```env
  VITE_API_URL=https://api.omr.genalphaedtech.com/api/v1
  ```
- **Mobile App (`APK / Expo`)**:
  ```env
  EXPO_PUBLIC_API_BASE_URL=https://api.omr.genalphaedtech.com/api/v1
  ```

---

## Step 5: Testing from Ground Zero

Now that the portal and backend are live with a fresh database and subdomains, you can test every workflow end-to-end:

1. **Register Institution**:
   - Visit `https://omr.genalphaedtech.com/register`
   - Enter your school details (e.g., *Apex International College*) and admin account credentials.
2. **Onboarding Setup Wizard**:
   - Complete the setup wizard: configure academic sessions (e.g., `2024/2025`), terms, classes (e.g., `JSS 1`, `SSS 2`), and subjects.
3. **Add Student Cohorts**:
   - Navigate to **Students** → Add single students or upload a CSV roster.
4. **Create & Print Exam**:
   - Navigate to **Exams** → **Create Exam**.
   - Set question count (e.g., 20 questions), scoring weight, and input the answer key.
   - Click **Download OMR Sheets** to generate the high-precision printable PDF sheets.
5. **Mobile Examiner Scanning**:
   - Open the Android app (`genalpha-omr-v1.0.0.apk`) on your phone.
   - Scan the examiner pairing QR code from the Web Portal (**Examiners** → **Pair Device**).
   - Scan physical student answer sheets with the camera vision scanner.
   - Click **Sync Results** to upload the encrypted exam package back to the backend.
6. **Live Analytics & Statistics**:
   - Return to the Web Portal **Dashboard** and **Results** tab.
   - View real-time pass rates, grade distribution charts, subject breakdown, and item analysis!

---

## Summary Checklist

- [x] Vercel configuration created ([`frontend/vercel.json`](file:///c:/Users/sammy_coord/genalpha_omr/frontend/vercel.json))
- [x] Production environment templates configured ([`frontend/.env.production`](file:///c:/Users/sammy_coord/genalpha_omr/frontend/.env.production))
- [x] Dockerfile & Nginx fallback created ([`frontend/Dockerfile`](file:///c:/Users/sammy_coord/genalpha_omr/frontend/Dockerfile), [`frontend/nginx.conf`](file:///c:/Users/sammy_coord/genalpha_omr/frontend/nginx.conf))
- [x] Backend Render blueprint verified ([`backend/render.yaml`](file:///c:/Users/sammy_coord/genalpha_omr/backend/render.yaml))
- [x] Subdomain topology mapped for `genalphaedtech.com`
- [x] Standalone Android APK ready in [`mobile/builds/`](file:///c:/Users/sammy_coord/genalpha_omr/mobile/builds/genalpha-omr-v1.0.0.apk)

