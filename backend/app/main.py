from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.email.email_routes import router as email_router
from app.notifications.router import router as notification_router
from app.score.router import router as score_router
from app.score.service import seed_mock_data



app = FastAPI()

seed_mock_data()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # dev için
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(email_router)
app.include_router(notification_router)
app.include_router(score_router)

@app.get("/")
def root():
    return {"message": "API running"}