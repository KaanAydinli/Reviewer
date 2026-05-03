import os
from dotenv import load_dotenv
load_dotenv(override=True)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.email.email_routes import router as email_router
from app.papers.routes import router as papers_router
from app.papers.calendar_routes import router as calendar_router
from app.notifications.router import router as notification_router
from app.score.router import router as score_router
from app.auth.auth_routes import router as auth_router
from app.overleafai.ai_service import router as ai_router
from app.lab.lab_routes import router as lab_router
from app.paper_analysis.routes import router as paper_analysis_router
from app.admin.admin_routes import router as admin_router
from app.empirical_standards.routes import router as empirical_standards_router
from app.empirical_standards.seeder import seed_if_empty as seed_empirical_standards
from app.papers.reviewer_deadline_reminders import start_background_loop


app = FastAPI()




# Load CORS origins from environment variable and configure CORS middleware.
origins_env = os.environ.get("CORS_ORIGINS", "http://localhost:3000")
origins = [origin.strip() for origin in origins_env.split(",")]

# Configure CORS middleware to allow requests from specified origins.
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(email_router)
app.include_router(papers_router)
app.include_router(calendar_router)
app.include_router(notification_router)
app.include_router(score_router)
app.include_router(lab_router)
app.include_router(auth_router)
app.include_router(ai_router)
app.include_router(paper_analysis_router)
app.include_router(admin_router)
app.include_router(empirical_standards_router)


@app.on_event("startup")
def _seed_empirical_standards_once() -> None:
    seed_empirical_standards()


@app.on_event("startup")
def _start_review_deadline_reminders() -> None:
    start_background_loop()

@app.get("/")
def root():
    return {"message": "Backend running"}


@app.get("/health")
def health():
    return {"status": "ok"}
