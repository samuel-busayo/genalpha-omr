# GenAlpha OMR

> **Cloud-based & Offline-first OMR Examination Management Platform**  
> *Engineered by GenAlpha EdTech Solution Ltd.*

---

## 🌟 Overview

**GenAlpha OMR** is a multi-tenant, enterprise-grade SaaS platform designed for schools, universities, and examination boards to create, distribute, scan, and grade Optical Mark Recognition (OMR) bubble sheets with zero friction.

### Key Capabilities
- 🏫 **Multi-Tenant Workspaces**: Isolated subdomains (`https://{school-slug}-omr.genalphaedtech.com`) and unified Super Admin management.
- 📄 **Dynamic OMR Sheet Generation**: High-precision vector PDF generation with cryptographically verifiable QR codes and corner alignment markers.
- 📱 **Offline-First Mobile Examiner App**: Real-time camera viewfinder OMR detection, instant perspective correction, offline bubble grading (<150ms), and automated delta sync with the cloud.
- 📊 **Exam Management & Analytics**: Real-time batch progress tracking, multi-section grading, item analysis, CSV/PDF score exports, and examiner roster assignments.
- 🔒 **Enterprise Security**: Argon2id password hashing, Ed25519 cryptographic signatures for offline exam packages, JWT RBAC, and full audit logging.

---

## 📁 Repository Structure

```
genalpha_omr/
├── backend/          # Rust + Axum high-performance API server (CQRS, SQLx, Workers)
├── frontend/         # React 19 + Vite + TypeScript web dashboard (TailwindCSS, TanStack Query)
├── mobile/           # Expo 53 + React Native 0.79 offline-first mobile scanner (Hermes, SQLite)
├── packages/         # Shared TypeScript DTOs, schemas, and Zod validation
├── docs/             # OpenAPI 3.1 specifications, architecture ADRs, and guides
│   ├── openapi.yaml
│   └── architecture/
└── docker/           # Development and production docker-compose definitions
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
|:---|:---|
| **Backend API** | Rust 1.85+, Axum 0.8, SQLx 0.8, PostgreSQL (Supabase), Argon2id, JWT, OpenTelemetry |
| **Web Dashboard** | React 19, Vite, TypeScript, TailwindCSS, Radix UI, TanStack Query v5, Lucide |
| **Mobile App** | Expo 53, React Native 0.79, Expo Router v4, Hermes, SQLite / WatermelonDB, Camera Vision |
| **Infrastructure** | Docker, PostgreSQL 16, Redis / In-memory queue, Resend Email API |

---

## 🚀 Getting Started

### Prerequisites
- **Rust**: 1.80+ (`rustup default stable`)
- **Node.js**: 20+ (npm 10+)
- **PostgreSQL**: 15+ (or Supabase instance)
- **Android SDK / JDK 21**: For native Android APK assembly

---

### 1. Backend Service (Rust + Axum)

```bash
cd backend
cp .env.example .env
# Configure DATABASE_URL and JWT secrets in .env
cargo run
```
*The API server starts on `http://127.0.0.1:8080/api/v1`.*

---

### 2. Frontend Web Dashboard (React + Vite)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
*Web dashboard launches on `http://localhost:5173`.*

---

### 3. Mobile Examiner App (Expo + React Native)

```bash
cd mobile
npm install

# Start Metro Bundler
npx expo start

# Run on Android Device / Emulator
npx expo run:android

# Assemble Standalone Release APK
cd android
./gradlew app:assembleRelease
```

---

## 📖 Documentation & API Specs

- **API Specification**: [`docs/openapi.yaml`](./docs/openapi.yaml)
- **Physical Device Testing**: [`mobile/docs/M14_PHYSICAL_DEVICE_TESTING.md`](./mobile/docs/M14_PHYSICAL_DEVICE_TESTING.md)
- **Architecture Decisions**: [`docs/architecture/`](./docs/architecture/)

---

## 🧪 Quality & Verification

All contributions must pass the verification pipeline:
```bash
# Backend checks
cd backend
cargo clippy -- -D warnings
cargo fmt --check
cargo test

# Frontend & Mobile checks
cd frontend && npm run type-check && npm run lint
cd ../mobile && npm run type-check && npm run test
```

---

## 📄 License

Proprietary © 2025–2026 GenAlpha EdTech Solution Ltd. All rights reserved.
