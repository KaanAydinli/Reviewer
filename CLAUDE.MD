# Team13 AI Agent Guide

Welcome to the Team13 workspace. This document is the canonical guide for AI agents operating in this repository. It describes the project stack, service boundaries, and conventions to keep contributions consistent.

> **Note:** `CLAUDE.MD` and `AGENTS.MD` are kept in sync — edit one, mirror to the other.

## 1. Project Overview & Structure

Team13 is a paper-review and lab-collaboration platform. It is built as four cooperating services:

- **`frontend/`** — Next.js 16 (App Router, React 19, TypeScript, Tailwind 4). Primary user surface. Default port `3000`.
- **`backend/`** — FastAPI (Python) core API. Hosts auth, papers, paper analysis, labs, admin, notifications, scoring, email, and an Overleaf-AI bridge. Default port `8000`. Health at `/health`, docs at `/docs`.
- **`ai/`** — TypeScript + Playwright + Anthropic SDK. Drives Overleaf via headless Chromium and exposes an HTTP review API. Default port `2500`. Health at `/health`.
- **`monitor/`** — Node.js + better-sqlite3 standalone uptime monitor (`/health` probes for Console/API/AI). Default port `4000`.

Supporting directories: `supabase/` (config + SQL migrations), `docs/`, `Deliverables/`, plus `start*.sh` convenience launchers and `docker-compose.yml`.

The frontend is the primary entry point for users; it talks to the backend, which in turn delegates AI-driven review work to the `ai/` service.

## 2. Frontend Architecture & Routing

The frontend uses **Next.js with the App Router**, file-based under `frontend/src/app/`.

- **App Router paradigm:** every directory under `src/app/` corresponds to a URL segment. `page.tsx` defines the rendered UI for that boundary.
- **Dynamic & nested routes:** bracketed directories (`[id]`) become dynamic params; nesting forms nested URLs.
- **Layouts:** `layout.tsx` wraps child segments with persistent UI without unmounting on navigation.
- **Parallel & intercepted routes:** `dashboard/@modal/` is a parallel slot used to render intercepted paper modals over the dashboard without losing context.
- **Global styling:** resets and design tokens live in `src/app/globals.css`; component-specific tokens in `src/app/components.css`.

Top-level routes today: `auth/`, `dashboard/` (with `admin/`, `lab/`, `papers/`, `settings/`, and `@modal` slot), `onboarding/`, `status/`, `docs/`.

## 3. Source Layout & Conventions

### Frontend working directories

- **`components/`** — Reusable UI. Visual primitives sit under `components/ui/`. Larger feature-scoped components live at the surface (`Header.tsx`, `AuthCard.tsx`) or in topic folders (`papers/`, `lab/`, `dashboard/`, `chat/`, `mail/`, `notifications/`, `onboarding/`, `settings/`, `navigation/`).
- **`hooks/`** — Custom React hooks (state, effects, lifecycle). E.g. `useLabApi`. Anything that depends on `useState`/`useEffect`/etc. belongs here, not in `lib/`.
- **`lib/`** — Pure TypeScript decoupled from React rendering: API clients (`api.ts`, `papers.ts`), domain helpers (`onboarding.ts`), shared types.
- **`context/`** — React context providers (auth, theme, etc.).
- **`proxy.ts`** — Server-side proxy entry for backend traffic.

### Backend working directories

Each feature is a self-contained module under `backend/app/<feature>/` with `*_routes.py`, `*_service.py`, `*_schema.py`, and (where relevant) `*_model.py`. Routers are registered in `app/main.py`. Shared infra: `database.py`, `config.py`, `db/`, `sql/`.

### AI service

`ai/src/` contains the HTTP server (`server.ts`), Playwright/browser control (`browser.ts`, `context.ts`, `saveSession.ts`), Overleaf metadata extractors (`extractAuthors.ts`, `extractTitle.ts`), and the reviewer logic under `aireviewer/`.

### AI Agent Conventions & Directives

- **Component identity:** strict `PascalCase`, file name matches exported component (e.g., `AuthCard.tsx` exports `AuthCard`).
- **Export standards:** named exports for components, except route handlers (`page.tsx`, `layout.tsx`, `error.tsx`, etc.) which require `export default`.
- **Logic segregation:** keep render-free logic in `lib/`, hook-bound logic in `hooks/`. Don't pollute components with API plumbing.
- **Backend modularity:** add new endpoints by creating or extending a feature module under `backend/app/<feature>/` and registering its router in `main.py`. Keep schemas (Pydantic) in `*_schema.py` and DB/business logic in `*_service.py`.
- **Migrations:** schema changes go through `supabase/migrations/` and the workspace `npm run db:migrate*` scripts — don't hand-edit production DB state.
- **UI/UX target:** prioritize a premium, interactive feel. Honor existing design tokens, smooth micro-animations (framer-motion is available), and polished, responsive layouts.
- **Quality gates:** before declaring frontend work done, run `npm run ci:check` in `frontend/`. For backend, run `pytest` and `ruff check .`. For AI, run `npm run typecheck`.

## 4. Running the System

Use the root scripts (`./start.sh`, `./start-frontend.sh`, `./start-backend.sh`, `./start-ai.sh`) or `docker-compose up --build`. See `README.md` for full setup, env-file requirements, and migration commands.
