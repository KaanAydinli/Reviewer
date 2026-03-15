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
# Run both frontend and backend
./start.sh

# Run only frontend
./start.sh frontend

# Run only backend
./start.sh backend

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

### Service URLs

- 🌐 **Frontend**: http://localhost:3000
- 📡 **Backend API**: http://localhost:8000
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
