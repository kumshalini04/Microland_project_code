from fastapi import APIRouter, Depends
from ..rules import require_role

router = APIRouter(prefix="/organiser", dependencies=[Depends(require_role("organiser"))])

# Member 4 TODO:
# POST /events, PUT /events/{id}
# GET /stats (registrations vs capacity), GET /export.csv
# POST /ai-writer (call the LLM here with LLM_API_KEY)
