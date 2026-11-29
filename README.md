# Ghar Ka Munshi (घर का मुंशी)

> Voice-first shared household ledger for Indian families: speak naturally in any Indian language, hear a warm human voice read-back, confirm with one word, and ask later with grounded database citations.

## Repository Structure

```text
.
├── .env              # Gitignored runtime secrets (NEVER commit)
├── .env.example      # Committed environment template
├── README.md
├── frontend/         # React 18 + Vite 6 + Tailwind + Zustand/TanStack UI
└── backend/          # pnpm workspace (@gkm/shared + @gkm/api, Drizzle, Neon PG16, Sarvam, Groq)
```

## Architecture & Stack (`[MVP — Nov 30]`)

- **Backend (`backend/apps/api`)**: Node.js 22 LTS (ESM), Fastify 5, `fastify-type-provider-zod`, `@fastify/cookie`, `@fastify/cors`, `@fastify/helmet`, `@fastify/multipart`, `@fastify/rate-limit` (`/auth/login`: 5/15m per `memberId`, 20/15m per IP), `@fastify/static` (serves `frontend/dist` on same origin).
- **Database**: PostgreSQL 16 (Neon) with `pgcrypto`, `citext`, `pg_trgm`, Drizzle ORM (`postgres.js` `{ prepare: false }` for `-pooler`), 5 tables (`households`, `members`, `captures`, `entries`, `tts_assets`), generated `search_tsv` + GIN trigram indexes, partial unique index `members_hh_name_uq`.
- **AI Providers**:
  - **STT**: Sarvam `saaras:v4` (`codemix`, `language_code: 'unknown'` or hint) — 22 scheduled Indian languages + `en-IN`.
  - **LLM**: Groq `openai/gpt-oss-120b` (`strict: true` JSON Schema, `llama-3.3-70b-versatile` fallback) with deterministic numeric/Indic/citation guardrails.
  - **TTS**: Sarvam `bulbul:v3` across 11 Indian languages + `en-IN` (`tts: null` text-only for remaining 12 languages), cached as `bytea` WAV in `tts_assets` and streamed via HMAC-signed `/api/v1/tts/:ttsId/audio`.
- **Auth**: 7-day HS256 JWT in `gkm_session` `HttpOnly; SameSite=Lax` cookie (+ `Bearer` fallback), `scrypt` 4-digit non-trivial PIN required for `owner`/`admin`.

## Quick Start

1. Copy `.env.example` to `.env` at the repository root and populate `DATABASE_URL`, `JWT_SECRET` (64+ chars), `TTS_URL_SIGNING_SECRET` (32+ chars), `SARVAM_API_KEY`, and `GROQ_API_KEY`.
2. Install & build **frontend**:
   ```bash
   cd frontend
   pnpm install
   pnpm build
   ```
3. Install, migrate, seed, & build **backend**:
   ```bash
   cd backend
   pnpm install
   pnpm build
   pnpm db:migrate
   pnpm db:seed
   ```
   Demo household seeded: invite code `GHAR26`, owner `Amma` (PIN `4829`).
4. Run locally:
   - Development: `cd backend && pnpm dev` (port `8080`) + `cd frontend && pnpm dev` (port `5173`, proxies `/api`)
   - Production (single same-origin server serving API + `frontend/dist`):
     ```bash
     node backend/apps/api/dist/server.js
     ```

## Verification

- Backend unit & integration tests (`USE_FAKE_PROVIDERS=true`): `cd backend && pnpm test`
- Backend typecheck: `cd backend && pnpm typecheck`
- Frontend typecheck & build: `cd frontend && pnpm typecheck && pnpm build`
- Live end-to-end smoke check (Neon + Sarvam + Groq): `cd backend && pnpm smoke:live`

## Render Deployment

Reference blueprint: `backend/render.yaml`
- **Build command**: `corepack enable && cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ../backend && pnpm install --frozen-lockfile && pnpm -r build`
- **Start command**: `node backend/apps/api/dist/server.js`
- **Health check path**: `/api/v1/healthz`
- Set secrets in Render dashboard: `PUBLIC_API_URL`, `WEB_ORIGIN`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `TTS_URL_SIGNING_SECRET`, `SARVAM_API_KEY`, `GROQ_API_KEY`.
