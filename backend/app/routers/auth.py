from fastapi import APIRouter
from ..db import connect

router = APIRouter()

@router.get("/users")
def users():
    with connect() as conn:
        return conn.execute("SELECT * FROM users ORDER BY id").fetchall()

# Member 1 TODO: GET /me/registrations, DELETE /registrations/{ticket_id}
