from fastapi import APIRouter

router = APIRouter()

# Member 3 TODO: GET /events/{event_id}, POST /registrations
# In one transaction: lock the event (SELECT ... FOR UPDATE), then check
# capacity, time clash for every member, team size, valid participants.
