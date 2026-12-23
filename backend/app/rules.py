"""Shared rules. Everyone imports these; nobody rewrites them."""
from fastapi import Header, HTTPException
from .db import connect

def seats_left(conn, event_id):
    # Counts 1 seat per ticket. If the README says per person, count registration_members.
    row = conn.execute(
        "SELECT e.capacity - COUNT(r.ticket_id) AS n FROM events e "
        "LEFT JOIN registrations r ON r.event_id = e.id "
        "WHERE e.id = %s GROUP BY e.id", (event_id,)).fetchone()
    return row["n"] if row else 0

def require_role(role):
    # Demo-level role check: there are no passwords in this project
    def check(x_user_id: str = Header()):
        with connect() as conn:
            user = conn.execute("SELECT * FROM users WHERE id = %s", (x_user_id,)).fetchone()
        if not user or user["role"] != role:
            raise HTTPException(403, "Not allowed for your role")
        return user
    return check
