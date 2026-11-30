# Ghar Ka Munshi (घर का मुंशी)

> **Your family's voice-first household clerk — speak naturally in any Indian language, hear a warm confirmation read back, and ask questions grounded in your family's real records.**

Indian households track dozens of everyday details in scattered chats, paper slips, and memory: *when the cooking gas was booked*, *how much was lent to a neighbor*, *when the electricity bill is due*, or *where important documents were kept*. **Ghar Ka Munshi** turns natural spoken notes into a shared, searchable household ledger across **11 Indian languages** (Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Odia, and Indian English).

---

## Key Features

- **Multilingual Voice Capture (11 Indian Languages)**
  Speak naturally in Hindi, Hinglish, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, or Indian English via Sarvam `saaras:v4` codemix speech-to-text, with full localized UI across all 11 languages.
- **Spoken Confirmation Before Saving**
  Every voice or typed note is extracted into structured entries (bills, loans/repayments, gas refills, health notes, document locations, service visits) — including multi-item sentences — and spoken back via Sarvam `bulbul:v3` TTS (11 Indian languages + `en-IN`) so any family member can confirm, edit, or cancel.
- **Partial Repayment & Amount Guardrails**
  Statements like *"Suresh returned 400"* automatically deduct from the open receivable balance, numeric checks catch mismatched amounts before saving, large transactions (> ₹50,000) prompt explicit confirmation, and accidental entries can be undone anytime.
- **Grounded Family Q&A (`/ask`)**
  Ask plain-language questions like *"Who owes us money?"* or *"When is the electricity bill due?"* and receive spoken + text answers cited directly from PostgreSQL ledger entries without hallucinated numbers.
- **Morning Briefing**
  One-tap prioritized summary (capped under 60 words) highlighting overdue bills, upcoming dues, open loans/receivables, and supply refills, cached in memory and invalidated automatically on every ledger update.
- **Shared Household Access**
  Families join with a 6-character invite code (`owner`, `admin`, `member`, `viewer` roles), with `scrypt`-hashed 4-digit PIN protection for household owners and admins.

---

## Architecture

```mermaid
flowchart LR
  Web["React 18 + Vite App (frontend)"] -->|"/api/v1 (HTTPS + HttpOnly JWT)"| API["Fastify 5 REST API (backend/apps/api)"]
  API -->|"saaras:v4 STT & bulbul:v3 TTS"| Sarvam["Sarvam AI"]
  API -->|"Strict JSON Extraction & Q&A"| Groq["Groq LLM (gpt-oss-120b)"]
  API -->|"Drizzle ORM + tsvector / pg_trgm"| DB["Neon PostgreSQL 16"]
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS, Zustand, TanStack Query, React Router, Radix UI, Lucide |
| **Backend** | Node.js 22 LTS (ESM), Fastify 5, Zod (`fastify-type-provider-zod`), JWT (`HttpOnly` session cookies), `scrypt` PIN auth, rate limiting |
| **Database** | PostgreSQL 16 (Neon) with Drizzle ORM, `pg_trgm`, full-text `search_tsv` GIN indexes, Postgres `bytea` TTS audio cache |
| **Speech & AI** | Sarvam AI (`saaras:v4` STT, `bulbul:v3` TTS with HMAC-signed streaming URLs), Groq (`openai/gpt-oss-120b` + `llama-3.3-70b-versatile` fallback) |
| **Monorepo** | Separate `frontend/` (Vite app) and `backend/` (`pnpm` workspace: `@gkm/shared` + `@gkm/api`) |

---

## Repository Structure

```text
.
├── frontend/               # React + Vite web application
├── backend/                # Fastify API, Drizzle schema/migrations, shared contracts
│   ├── apps/api/           # HTTP server, voice/ask/briefings/entries modules, tests, Dockerfile
│   ├── packages/shared/    # Shared DTOs, Zod schemas, enums, 23-language metadata
│   └── render.yaml         # Render web service blueprint
├── .env.example            # Environment variable template
├── docker-compose.yml      # One-command full-stack container setup (port 3000)
└── README.md
```

---

## Getting Started

### Option 1: Docker Compose (One Command, Zero Keys Required)

```bash
docker compose up --build
```

- Opens the full web app + API on **`http://localhost:3000`**.
- Automatically boots PostgreSQL 16, applies SQL migrations, and seeds the sample household (`GHAR26`, owner `Amma`, PIN `4829`).
- **No `.env` file or secret keys required to start** — browsing the ledger, adding/editing/settling items, and viewing briefings all work immediately; voice transcription and AI Q&A clearly prompt if `SARVAM_API_KEY` or `GROQ_API_KEY` are not set.

### Option 2: Local Development Setup

#### Prerequisites

- **Node.js** `22.x` (`>=22.0.0 <25.0.0`)
- **pnpm** `11.x` (`corepack enable`)
- **PostgreSQL 16** database (e.g., [Neon](https://neon.tech))
- API keys for [Sarvam AI](https://www.sarvam.ai/) and [Groq](https://groq.com/)

### 1. Configure Environment

Copy `.env.example` to `.env` at the repository root and fill in your credentials:

```bash
cp .env.example .env
```

Required variables (see [`.env.example`](.env.example)):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL 16 connection string (Neon pooled `-pooler` URL recommended) |
| `DIRECT_URL` | Optional unpooled PostgreSQL URL for `drizzle-kit` migrations |
| `PUBLIC_API_URL` | Public URL of the API server (used for signed TTS audio links) |
| `WEB_ORIGIN` | Allowed CORS frontend origin (e.g. `http://localhost:5173`) |
| `JWT_SECRET` | Random secret (`>= 64` characters) for HS256 session tokens |
| `TTS_URL_SIGNING_SECRET` | Random secret (`>= 32` characters) for HMAC-signed audio URLs |
| `SARVAM_API_KEY` | Sarvam AI key (`saaras:v4` STT + `bulbul:v3` TTS) |
| `GROQ_API_KEY` | Groq API key (`openai/gpt-oss-120b`) |

> Set `USE_FAKE_PROVIDERS=true` in `.env` if you want to run or test offline without live Sarvam/Groq API keys.

### 2. Install Dependencies, Migrate & Seed

```bash
# Frontend
cd frontend
pnpm install

# Backend (from repository root)
cd ../backend
pnpm install
pnpm build
pnpm db:migrate
pnpm db:seed
```

The seed script creates a sample household for quick exploration:
- **Household**: `Sharma Family`
- **Invite Code**: `GHAR26`
- **Owner**: `Amma` (PIN: `4829`)

### 3. Run Locally

**Development (hot reload on both apps):**

```bash
# Terminal 1 — Backend API on http://localhost:8080
cd backend && pnpm dev

# Terminal 2 — Frontend on http://localhost:5173 (proxies /api -> :8080)
cd frontend && pnpm dev
```

**Production preview (single server serving API + built static app):**

```bash
cd frontend && pnpm build
cd ../backend && pnpm build
cd .. && node --env-file=.env backend/apps/api/dist/server.js
```

Open `http://localhost:8080` in your browser.

---

## Testing & Quality Checks

```bash
# Backend unit & integration tests (Vitest)
cd backend && pnpm test

# Backend live end-to-end smoke test (requires real Neon, Sarvam & Groq keys in .env)
cd backend && pnpm smoke:live

# Frontend typecheck & production bundle check
cd frontend && pnpm typecheck && pnpm build
```

---

## Deployment

### Option A: Single-Origin Full Stack on Render
Use [`backend/render.yaml`](backend/render.yaml) or [`backend/apps/api/Dockerfile`](backend/apps/api/Dockerfile) (Docker context `.`, Dockerfile path `backend/apps/api/Dockerfile`). Fastify serves both `/api/v1/*` and `frontend/dist` from the same origin, with health checks at `/api/v1/healthz` and `/api/v1/readyz`.

### Option B: Frontend on Vercel + API on Render
1. Deploy the backend on Render (`node backend/apps/api/dist/server.js`) with `PUBLIC_API_URL` set to your Render URL and `WEB_ORIGIN` set to your Vercel URL.
2. Deploy `frontend/` on Vercel (Root Directory: `frontend`, Output Directory: `dist`) and set `VITE_API_BASE_URL` in Vercel Environment Variables to `https://<your-render-service>.onrender.com/api/v1` (editable anytime without code changes). [`frontend/vercel.json`](frontend/vercel.json) handles React Router SPA rewrites.

---

## Contributors

- **Kaustubh Thallam** — Backend architecture, Neon PostgreSQL schema, Sarvam/Groq voice & Q&A pipelines, briefings, guardrails
- **Karthikeya** — Ledger CRUD/search/repayment endpoints, API performance tuning, cross-origin auth, and Docker setup
- **Deepthi** — React + Vite UI, voice capture overlay, ledger workflows, responsive design
