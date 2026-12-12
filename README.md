# Reviewer

Paper review platform for research labs. A lab host adds a paper as an Overleaf project. Reviewer assigns reviewers, runs format and reference checks on the LaTeX source, and posts AI review comments straight into the Overleaf document.

![Reviewer landing page](docs/landing.png)

## Features

- **Labs**: hosts create a lab, and members join with an invite code.
- **Reviewer assignment**: reviewers are matched by workload, with deadlines and reminders.
- **Review rounds**: every paper moves through creation → review → rating → checks → ready.
- **Format & reference checks**: the LaTeX source is parsed and checked against a venue's format spec and citation rules.
- **AI review**: an agent opens the Overleaf project in a headless browser and leaves comments on specific lines.
- **Also included**: a venue/template converter, a quality checklist, a calendar, notifications and email, reviewer scores, and an admin panel.

## Stack

| Service     | Stack                                     | Port   |
| ----------- | ----------------------------------------- | ------ |
| `frontend/` | Next.js, React, TypeScript, Tailwind      | `3000` |
| `backend/`  | FastAPI (Python), Supabase/Postgres       | `8000` |
| `ai/`       | TypeScript, Playwright, Anthropic SDK     | `2500` |
| `monitor/`  | Node.js uptime monitor                    | `4000` |

## Quick start

```bash
cp backend/.env.example backend/.env
cp ai/.env.example ai/.env
touch frontend/.env        # optional: NEXT_PUBLIC_GOOGLE_CLIENT_ID for Google sign-in
docker-compose up --build
```

Frontend: http://localhost:3000. API docs: http://localhost:8000/docs.

## Running services manually

```bash
# backend
cd backend && python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload

# frontend
cd frontend && npm install && npm run dev

# ai
cd ai && npm install && npm run build && npm start
```

## Configuration

- **Database**: set `SUPABASE_URL`, `SUPABASE_KEY` and `SUPABASE_DB_URL` in `backend/.env`, then apply the migrations with `python backend/scripts/migrate_supabase.py`.
- **AI review**: set `ANTHROPIC_API_KEY` in `ai/.env`.
- **Overleaf access**: the AI service needs a logged-in Overleaf browser session. Run `npm run save-session` in `ai/` and log in once (the session goes to `ai/sessions/`, which is gitignored), or pass the session JSON in `OVERLEAF_SESSION_JSON`.
- **Frontend**: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.

## Tests

```bash
cd backend && pytest
cd frontend && npm run ci:check
cd ai && npm run typecheck
```
