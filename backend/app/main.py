import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .seed import init_db
from .routers import auth, events, registrations, organiser, checkin

app = FastAPI(title="FestFlow", on_startup=[init_db])
app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"],
                   allow_origins=[os.getenv("FRONTEND_URL", "http://localhost:5173")])
for module in (auth, events, registrations, organiser, checkin):
    app.include_router(module.router, prefix="/api")
