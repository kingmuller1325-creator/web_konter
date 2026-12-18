# Quick Start Guide for Local Development

## Prerequisites

1. **Node.js 20+** and **pnpm 9+**
2. **PostgreSQL 16** - install locally or use Docker Desktop

## Option A: Using Docker (Recommended)

```bash
# Start PostgreSQL and Redis
docker compose -f infra/docker-compose.yml up -d

# Verify containers are running
docker ps
```

Docker Compose membuat Postgres dengan kredensial: user `postgres`, password `postgres`, database `konteros` (lihat `infra/docker-compose.yml`).

## Option B: Local PostgreSQL Installation

1. Install PostgreSQL 16 from https://www.postgresql.org/download/
2. Create database and user:

```sql
CREATE DATABASE konteros;
CREATE USER postgres WITH ENCRYPTED PASSWORD 'postgres';
GRANT ALL PRIVILEGES ON DATABASE konteros TO postgres;
```

Jika user/password lokal Anda berbeda, sesuaikan `DATABASE_URL` di `apps/api/.env`.

## Environment Setup

```bash
# Copy API env (jangan commit file .env)
cp apps/api/.env.example apps/api/.env
```

Pastikan `DATABASE_URL` di `apps/api/.env` cocok dengan Postgres yang Anda jalankan.
Default untuk Docker Compose proyek ini:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/konteros?schema=public"
```

Frontend dev tidak butuh file `.env`: Vite mem-proxy `/api` ke `http://localhost:3000` (lihat `apps/web/vite.config.ts`).

## Database Initialization

```bash
# Generate Prisma Client
pnpm --filter @konteros/api db:generate

# Run migrations
pnpm --filter @konteros/api db:migrate

# Seed demo data (admin@konteros.com / admin123, kasir@konteros.com / kasir123)
pnpm --filter @konteros/api db:seed
```

## Development

```bash
# Start both frontend and backend
pnpm dev
```

Or separately:

```bash
# Terminal 1 - Backend
pnpm dev:api

# Terminal 2 - Frontend
pnpm dev:web
```

## Access URLs

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000
- **Swagger Docs**: http://localhost:3000/docs
- **Health**: http://localhost:3000/api/v1/health
- **DB Health**: http://localhost:3000/api/v1/health/db

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@konteros.com | admin123 |
| Cashier | kasir@konteros.com | kasir123 |

## Troubleshooting

- **Login menampilkan "Terjadi kesalahan pada server..."**: pastikan backend jalan (`pnpm dev:api`) dan DB sehat (`/api/v1/health/db`). Cek log terminal API; bila gagal konek DB, pastikan `DATABASE_URL` cocok dengan user/password Postgres.
- **Password DB tidak cocok setelah ganti `.env`**: jika Postgres dibuat via Docker dan volume lama memakai password lama, reset volume (menghapus data lokal) dengan konfirmasi dulu: `docker compose -f infra/docker-compose.yml down -v` lalu `up -d`, kemudian jalankan migrate + seed ulang.
- **Proyek di folder OneDrive (Windows)**: sinkronisasi dapat mengunci file (`EBUSY`) dan membuat dev server crash. Pindahkan proyek ke folder lokal non-OneDrive (mis. `C:\dev\web_konter`) atau pause sync.

## Common Commands

```bash
# Reset database (menghapus data lokal)
pnpm --filter @konteros/api exec prisma migrate reset --force
pnpm --filter @konteros/api db:seed

# View database in Prisma Studio
pnpm --filter @konteros/api db:studio

# Build check
pnpm --filter @konteros/api build
pnpm --filter @konteros/web build

# Unit test API (Jest)
pnpm test
```

Unit test API saat ini mencakup alur transaksi: pengurangan stok dan pergerakan OUT, idempotensi `clientTxnId`, validasi shift terbuka, serta void transaksi yang mengembalikan stok dan mencatat pergerakan IN.

## Project Structure

```
web_konter/
  apps/
    api/          # NestJS 10 + Prisma + PostgreSQL
    web/          # React 18 + Vite + Tailwind + PWA
  packages/
    shared-types/ # Shared TypeScript types
  infra/          # Docker, Nginx, scripts
  .github/workflows/
```
