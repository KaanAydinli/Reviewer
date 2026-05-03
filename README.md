# Team13 — CS319 Project

A multi-service paper-review and lab-collaboration platform.

## Project Structure

```
Team13/
├── frontend/          # Next.js 16 (App Router, TS, Tailwind 4) — UI client
│   ├── src/
│   │   ├── app/          # Routes (App Router)
│   │   ├── components/   # Reusable UI
│   │   ├── hooks/        # Custom React hooks
│   │   ├── lib/          # Pure TS (API clients, utils, types)
│   │   └── context/      # React contexts
│   └── __tests__/        # Vitest tests
├── backend/           # FastAPI (Python) — Core API
│   ├── app/
│   │   ├── auth/         # Auth (JWT, bcrypt)
│   │   ├── papers/       # Paper CRUD
│   │   ├── paper_analysis/
│   │   ├── lab/          # Lab / membership
│   │   ├── admin/
│   │   ├── notifications/
│   │   ├── score/
│   │   ├── email/
│   │   ├── overleafai/   # Bridge to AI service
│   │   ├── db/ + sql/    # DB layer
│   │   └── main.py
│   ├── scripts/          # e.g. migrate_supabase.py
│   └── tests/
├── ai/                # TypeScript + Playwright + Anthropic SDK
│   └── src/              # Overleaf-driving AI reviewer + HTTP server
├── monitor/           # Node.js uptime monitor (better-sqlite3)
├── supabase/          # config.toml + SQL migrations
├── docs/              # Documentation, diagrams, notes
├── Deliverables/      # Course deliverables
├── docker-compose.yml
└── start*.sh          # Convenience launchers
```

## Services

| Service     | Stack                                    | Default Port |
| ----------- | ---------------------------------------- | ------------ |
| Frontend    | Next.js 16 + React 19 + Tailwind 4       | `3000`       |
| Backend API | FastAPI + SQLAlchemy + Supabase          | `8000`       |
| AI Service  | TypeScript + Playwright + Anthropic SDK  | `2500`       |
| Monitor     | Node.js + better-sqlite3                 | `4000`       |

Backend exposes interactive docs at `/docs` and a `/health` probe; the AI and Monitor services also expose `/health`.

## Getting Started

### Quick Start

```bash
# Run frontend + backend + AI (default)
./start.sh

# Subsets
./start.sh frontend
./start.sh backend
./start.sh ai
./start.sh both       # frontend + backend
./start.sh help
```

### Manual Setup

#### Backend (FastAPI)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

#### Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

#### AI Service (TypeScript + Playwright)
```bash
cd ai
npm install            # postinstall pulls Chromium
npm run save-session # saves the overleaf session for AI
cp .env.example .env
npm run build
npm run start
```

## Database & Migrations

Supabase migrations live under `supabase/migrations/`. Helper scripts are exposed at the workspace root:

```bash
npm run db:status      # Check migration state
npm run db:migrate:dry # Preview pending migrations
npm run db:migrate     # Apply migrations
```

## Docker Compose

```bash
docker-compose up --build           # Build + start
docker-compose up --build -d        # Detached
docker-compose logs -f              # Follow logs
docker-compose down                 # Stop
```

Each service loads secrets from its own `.env` file (via `env_file` in `docker-compose.yml`); URLs/ports are set inline.

Endpoints:
- Frontend:     http://localhost:3000
- Backend API:  http://localhost:8000
- API Docs:     http://localhost:8000/docs
- AI health:    http://localhost:2500/health

### Environment Configuration

Copy each `.env.example` and fill in the required values:

```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example  backend/.env
cp ai/.env.example       ai/.env
```

## Testing & Quality Gates

```bash
# Frontend
cd frontend && npm run ci:check     # clean + lint + type-check + vitest

# Backend
cd backend && pytest
cd backend && ruff check .

# AI
cd ai && npm run typecheck
```

## Platform Compatibility

The startup scripts work on **Linux** and **macOS**.

- **Backend:** Python 3.10+ and pip
- **Frontend:** Node.js 18+ and npm
- **AI:** Node.js 18+ (Playwright installs Chromium on first install)
- **Docker:** Docker and docker-compose
