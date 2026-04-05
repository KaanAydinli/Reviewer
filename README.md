# Team13 — CS319 Project

## Project Structure

```
Team13/
├── frontend/          # Next.js (TypeScript) — UI client
├── backend/           # Python — Core API server
│   ├── app/
│   └── tests/
├── ai/                # TypeScript — AI service + Overleaf mock API
│   ├── src/
│   └── tests/
├── docs/              # Documentation, diagrams, notes
├── Deliverables/      # Course deliverables
└── .gitignore
```

## Services

| Service            | Stack                | Default Port |
| ------------------ | -------------------- | ------------ |
| Frontend           | Next.js + TypeScript | `3000`       |
| Backend            | Python               | `8000`       |
| AI + Overleaf Mock | TypeScript           | `2500`       |

## Getting Started

### Quick Start

Use the provided startup scripts to run the services:

```bash
# Run frontend + backend + AI service (default)
./start.sh

# Run only frontend
./start.sh frontend

# Run only backend
./start.sh backend

# Run only AI service
./start.sh ai

# Run frontend and backend only
./start.sh both

# Show help
./start.sh help
```

### Manual Setup

#### Backend (FastAPI)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # Configure your environment
uvicorn app.main:app --reload
```

#### Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.example .env  # Configure your environment
npm run dev
```

#### AI Service (TypeScript + Playwright)
```bash
cd ai
npm install
cp .env.example .env  # Configure your environment
npm run build
npm run start
```

## Docker + Railway Deployment

This repository is structured as a monorepo with 3 deployable services:

- `frontend` (Next.js)
- `backend` (FastAPI)
- `ai` (Node.js + Playwright)

Each folder has its own `Dockerfile`, so in Railway you should create **3 services from the same repository**.

Notes on image size optimization:

- Frontend Docker image uses Next.js `output: "standalone"` to avoid installing full production dependencies in the runtime image.
- Backend Docker image installs from `requirements-prod.txt` (runtime-only dependencies), excluding test/lint packages.

### 1) Railway Setup

Create a Railway project, then create three services:

1. `ai`
2. `backend`
3. `frontend`

For each service:

- Source repo: this repository
- Root Directory:
  - `ai` for AI service
  - `backend` for backend
  - `frontend` for frontend
- Builder: Dockerfile

### 2) Railway Variables

Set variables in each Railway service:

**AI service**
- `HOST=0.0.0.0`
- `PORT=2500` (Railway may override automatically)
- `PLAYWRIGHT_HANDSHAKE_HEADER=X-Playwright-Handshake`
- `PLAYWRIGHT_HANDSHAKE_SECRET=<same-shared-secret-used-by-backend>`
- `GEMINI_API_KEY=<your-key>`
- `GEMINI_MODEL=gemini-2.5-flash`
- `HEADLESS=true`

**Backend service**
- `PORT=8000` (Railway may override automatically)
- `PLAYWRIGHT_BASE_URL=<private-url-of-ai-service>`
- `PLAYWRIGHT_HANDSHAKE_HEADER=X-Playwright-Handshake`
- `PLAYWRIGHT_HANDSHAKE_SECRET=<same-shared-secret-as-ai>`
- `CORS_ORIGINS=<frontend-public-url>`
- `DATABASE_URL=sqlite:///./team13_auth.db` (or your external DB URL)
- `SECRET_KEY=<strong-random-secret>`
- `DEBUG=false`
- `EMAIL_USER=<email-user>`
- `EMAIL_PASS=<email-pass>`

**Frontend service**
- `PORT=3000` (Railway may override automatically)
- `NEXT_PUBLIC_API_URL=<backend-public-url>`

### 3) Deploy Order

Deploy in this order to avoid broken dependencies:

1. `ai`
2. `backend`
3. `frontend`

After deploy:
- Open backend `/` route to verify API is up.
- Open AI `/health` route to verify AI service is up.
- Open frontend and test login + AI review flow.

### 4) Local Docker Validation

You can test the full stack locally before Railway:

```bash
docker compose up --build
```

Services:
- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
- AI health: `http://localhost:2500/health`

### Service URLs

- 🌐 **Frontend**: http://localhost:3000
- 📡 **Backend API**: http://localhost:8000
- 🤖 **AI Service**: http://localhost:2500
- 📚 **API Documentation**: http://localhost:8000/docs

### Environment Configuration

Each service has an `.env.example` file. Copy it to `.env` and configure the required environment variables before running the services.

### Platform Compatibility

These scripts work on both **Linux** and **macOS**. Requirements:

**For Backend:**
- Python 3.8 or higher
- pip package manager

**For Frontend:**
- Node.js 16 or higher
- npm package manager

**macOS Users:** If you encounter Python issues, ensure you have Python 3 installed via Homebrew:
```bash
brew install python3
```
