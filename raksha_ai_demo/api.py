"""
api.py
------
This is what Person 4 (backend/API owner) builds on top of.
It exposes everything above as an HTTP endpoint, so Person 5 (frontend)
can call it from React without needing to know any Python at all.

Run it with:  uvicorn api:app --reload
Then open:    http://127.0.0.1:8000/docs
              (FastAPI gives you a free interactive test page here —
               use it to try the endpoint before the frontend is ready)
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List

from models import CrimeRecord
from sample_data import build_sample_graph
from suspect_lookup import lookup_suspects_for_new_crime

app = FastAPI(title="RAKSHA AI - Suspect Lookup API")

# CORS = allows your React frontend (running on a different port) to
# actually call this API from the browser. Without this, browsers block
# the request for security reasons. Fine to leave wide open for a demo.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory "database" for the demo — resets every time the server restarts.
# This is exactly the KnowledgeGraph + known_people list from sample_data.py.
# A real version would load/save this from Neo4j instead of rebuilding it
# fresh each time, but the FUNCTIONS below wouldn't need to change at all.
kg, known_people = build_sample_graph()


# ---- Request/response "shapes" for the API (this is the contract
# your frontend person needs — show them this part directly) ----

class NewCrimeRequest(BaseModel):
    case_id: str
    date: str
    description: str            # free-text narrative of the new crime
    suspect_names: List[str]    # the list of suspects entered by the officer


@app.post("/suspect-lookup")
def suspect_lookup(request: NewCrimeRequest):
    """
    THE MAIN ENDPOINT.

    Send a POST request like:
    {
      "case_id": "FIR_099",
      "date": "2026-08-30",
      "description": "New robbery case.",
      "suspect_names": ["Karthik Raja", "Unknown Person X"]
    }

    Returns a list of suspect dossiers, sorted by priority (most
    connected / most concerning suspect first).
    """
    new_case = CrimeRecord(
        record_id=request.case_id,
        source_type="FIR",
        date=request.date,
        raw_text=request.description,
    )

    results = lookup_suspects_for_new_crime(
        suspect_names=request.suspect_names,
        new_case=new_case,
        known_people=known_people,
        kg=kg,
    )
    return {"case_id": request.case_id, "suspects": results}


@app.get("/person/{person_id}")
def get_person_profile(person_id: str):
    """
    A simpler endpoint for the dashboard's "Case View" / "Network View" —
    just returns everything known about ONE existing person by their ID,
    without the "new crime" context. Useful for clicking a node on the
    graph visualization and seeing their profile pop up.
    """
    return {
        "person_id": person_id,
        "prior_cases": kg.get_person_history(person_id),
        "associates": kg.get_direct_associates(person_id),
        "cross_case_links": kg.get_cross_case_links(person_id),
    }


@app.get("/")
def health_check():
    """Simple endpoint to confirm the server is alive — handy for debugging."""
    return {"status": "RAKSHA AI backend running"}
