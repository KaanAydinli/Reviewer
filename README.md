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

## Docker Compose

Run all three services together using Docker Compose:

```bash
# Build and start all services
docker-compose up --build

# Start in detached mode
docker-compose up --build -d

# View logs
docker-compose logs -f

# Stop all services
docker-compose down
```

Each service loads secrets from its own `.env` file (via `env_file` in `docker-compose.yml`).
Docker-specific overrides (service URLs, ports) are set inline in `docker-compose.yml`.

Services:
- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- AI health: http://localhost:2500/health
- API docs: http://localhost:8000/docs

### Environment Configuration

Each service has an `.env.example` file. Copy it to `.env` and configure the required variables before running:

```bash
cp frontend/.env.example frontend/.env
cp backend/.env.example backend/.env
cp ai/.env.example ai/.env
```

### Platform Compatibility

The startup scripts work on both **Linux** and **macOS**. Requirements:

**For Backend:**
- Python 3.8 or higher
- pip package manager

**For Frontend:**
- Node.js 16 or higher
- npm package manager

**For Docker:**
- Docker and docker-compose
