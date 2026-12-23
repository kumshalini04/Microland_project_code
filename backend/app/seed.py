import csv
from pathlib import Path
from .db import connect

ROOT = Path(__file__).resolve().parents[2]

def rows(name):
    with open(ROOT / "data" / name, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))

def init_db():
    with connect() as conn:
        conn.execute((Path(__file__).parent / "schema.sql").read_text())
        if conn.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            return
        # ASSUMED column names: check them against the CSV headers
        for u in rows("users.csv"):
            conn.execute("INSERT INTO users VALUES (%s,%s,%s)",
                         (u["user_id"], u["name"], u["role"].strip().lower()))
        for e in rows("events.csv"):
            conn.execute(
                "INSERT INTO events (id,name,category,date,start_time,end_time,venue,"
                "capacity,min_team,max_team,fee) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                [e[k] for k in ("event_id", "name", "category", "date", "start_time",
                 "end_time", "venue", "capacity", "min_team", "max_team", "fee")])
        for r in rows("registrations.csv"):
            conn.execute("INSERT INTO registrations (ticket_id,event_id) VALUES (%s,%s)",
                         (r["ticket_id"], r["event_id"]))
            for member in r["members"].split(";"):
                conn.execute("INSERT INTO registration_members VALUES (%s,%s)",
                             (r["ticket_id"], member.strip()))
