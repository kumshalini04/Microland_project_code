from fastapi import APIRouter
from ..db import connect
from ..rules import seats_left

router = APIRouter()

@router.get("/events")
def list_events():
    with connect() as conn:
        events = conn.execute("SELECT * FROM events ORDER BY date, start_time").fetchall()
        return [{**e, "seats_left": seats_left(conn, e["id"])} for e in events]

# Member 2 TODO: filters (day, category, seats available)
