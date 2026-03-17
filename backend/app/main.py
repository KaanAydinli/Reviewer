<<<<<<< HEAD
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.email.email_routes import router as email_router

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # dev için
=======
from dotenv import load_dotenv
load_dotenv()

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.auth.auth_routes import router as auth_router

app = FastAPI()

# Load CORS origins from environment variable and configure CORS middleware.
origins_env = os.environ.get("CORS_ORIGINS", "http://localhost:3000")
origins = [origin.strip() for origin in origins_env.split(",")]

# Configure CORS middleware to allow requests from specified origins.
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
>>>>>>> 00a7049 (Add authentication system with JWT, login, register, and protected routes)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

<<<<<<< HEAD
app.include_router(email_router)

@app.get("/")
def root():
    return {"message": "API running"}
=======
# Include authentication routes in the main application.
app.include_router(auth_router)

@app.get("/")
def root():
    return {"message": "Backend running"}
>>>>>>> 00a7049 (Add authentication system with JWT, login, register, and protected routes)
