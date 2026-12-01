"""
demo_app.py
-----------
RAKSHA AI application server, now running on the real `dataset_v2` bundle
instead of the old hand-written dummy CSVs, with ONE isolated knowledge
graph per case.

It still does NOT contain new pipeline logic itself -- it wires together:
  - case_store.py      (per-case ingestion -> resolution -> graph -> cross-case links)
  - suspect_lookup.py  (UNCHANGED, run against a specific case's graph)
  - ai_assist.py        (Gemini-powered case briefings, with safe fallback)
  - frontend/           (the dashboard, extended with case management + cross-case UI)

Run with:  uvicorn demo_app:app --reload
Then open: http://127.0.0.1:8000
"""

import os

from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Optional

from models import CrimeRecord
from case_store import CaseGraphStore
from suspect_lookup import lookup_suspects_for_new_crime
from ai_assist import generate_case_summary, answer_copilot_question
from knowledge_graph import get_backend_status
from file_ingest import UnsupportedFileType, SUPPORTED_EXTENSIONS
from graph_analytics import compute_case_analytics
from evidence_ledger import ledger, sha256_text, sha256_bytes
from auth_api import router as auth_router

app = FastAPI(title="RAKSHA AI - Case-Isolated Pipeline")

# CORS_ORIGINS: comma-separated list of allowed frontends (e.g. your Vercel URL).
# Left unset, any origin may call the API, which is fine for local dev and
# for this public demo since auth uses bearer tokens, not cookies.
_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["*"],
    allow_origin_regex=os.getenv("CORS_ORIGIN_REGEX") or None,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)


@app.get("/health")
def health():
    return {"status": "ok", "cases": len(store.cases)}

# Build every case's graph ONCE at startup from dataset_v2, so there's
# something to look at immediately when the frontend loads.
store = CaseGraphStore()

if os.getenv("DEMO_SEED_EVIDENCE", "false").lower() in ("1", "true", "yes"):
    from seed_demo import seed
    print(f"[demo] seeded {seed(store)} evidence items onto the integrity ledger")


def _case_or_404(case_id: str):
    case = store.get_case(case_id)
    if not case:
        raise HTTPException(status_code=404, detail=f"Unknown case_id: {case_id}")
    return case


def _case_stats(case_id: str) -> dict:
    kg = store.graphs.get(case_id)
    people = kg.count_person_nodes() if kg else 0
    cases = kg.count_case_nodes() if kg else 0
    return {
        "total_people": people,
        "total_cases": cases,
        "flagged_for_review": len(store.review_queues.get(case_id, [])),
    }


# ---------------------------------------------------------------------
# GLOBAL / OVERVIEW ENDPOINTS
# ---------------------------------------------------------------------

@app.get("/system/backend")
def get_graph_backend_status():
    """
    Which graph backend is actually serving requests right now: real
    Neo4j, or the automatic in-memory fallback (if Neo4j isn't reachable).
    Handy for a demo -- shows the judges you're really talking to Neo4j
    when it's configured, without the app breaking when it isn't.
    """
    return get_backend_status()


@app.get("/stats")
def get_global_stats():
    """Aggregate numbers across every case, for the dashboard header."""
    total_people = sum(_case_stats(cid)["total_people"] for cid in store.cases)
    total_cases_records = sum(_case_stats(cid)["total_cases"] for cid in store.cases)
    total_review = sum(len(rq) for rq in store.review_queues.values())
    return {
        "total_investigations": len(store.cases),
        "total_people": total_people,
        "total_evidence_records": total_cases_records,
        "flagged_for_review": total_review,
        "cross_case_links": len(store.cross_links),
    }


@app.get("/cases")
def list_cases():
    """Every case (dataset_v2 + manually created), each with its own graph."""
    return {"cases": store.list_cases()}


class NewCaseRequest(BaseModel):
    title: str
    description: str = ""
    police_station: str = ""
    incident_type: str = ""
    status: str = "Open"


@app.post("/cases")
def create_case(request: NewCaseRequest):
    """
    'Create New Case': saves the case details and automatically creates
    its own (initially empty) knowledge graph. Evidence can then be added
    with POST /cases/{case_id}/evidence.
    """
    case = store.create_case(
        title=request.title,
        description=request.description,
        police_station=request.police_station,
        incident_type=request.incident_type,
        status=request.status,
    )
    return {"message": "Case created", "case": case.__dict__, "stats": _case_stats(case.case_id)}


@app.get("/cases/{case_id}")
def get_case_detail(case_id: str):
    case = _case_or_404(case_id)
    return {"case": case.__dict__, "stats": _case_stats(case_id), "cross_case_links": len(store.links_for_case(case_id))}


@app.post("/cases/{case_id}/rebuild")
def rebuild_case(case_id: str):
    """Re-runs the full pipeline for just this one case (dataset rows + any added evidence)."""
    _case_or_404(case_id)
    store.rebuild_case(case_id)
    store.recompute_cross_case_links()
    return {"message": f"Case {case_id} rebuilt", "stats": _case_stats(case_id)}


# ---------------------------------------------------------------------
# EVIDENCE
# ---------------------------------------------------------------------

class EvidenceRequest(BaseModel):
    source_type: str = "FIR"          # FIR / CDR / FINANCIAL / SURVEILLANCE / SOCIAL_MEDIA
    text: str = ""
    date: Optional[str] = None
    mentioned_names: List[str] = []
    mentioned_phones: List[str] = []
    mentioned_vehicles: List[str] = []
    caller_number: Optional[str] = None
    receiver_number: Optional[str] = None
    location: Optional[str] = None


@app.post("/cases/{case_id}/evidence")
def add_evidence(case_id: str, request: EvidenceRequest):
    """
    Adds a new file/detail to an EXISTING case. Runs it through the same
    pipeline (PREPROCESSING -> extraction -> entity resolution -> graph
    update), and refreshes cross-case link detection since this new
    evidence might be exactly what connects this case to another one.
    """
    _case_or_404(case_id)
    evidence = store.add_evidence(case_id, request.dict())
    return {
        "message": "Evidence added and pipeline re-run for this case",
        "evidence": evidence,
        "stats": _case_stats(case_id),
        "new_cross_case_links": [l.__dict__ for l in store.links_for_case(case_id)],
    }


@app.post("/cases/{case_id}/evidence/upload")
async def upload_evidence_file(case_id: str, file: UploadFile = File(...), source_type: str = Form("FIR")):
    """
    Uploads an actual FILE (.txt / .pdf / .docx / .csv / .json) as new
    evidence for an existing case -- a scanned FIR, an exported CDR/
    financial CSV, a surveillance note, etc. Goes through the SAME
    pipeline as everything else: file_ingest.py extracts raw content,
    preprocessing.py cleans and normalizes it, then it's auto-extracted,
    entity-resolved, and folded into this case's graph -- identical
    treatment to a hand-typed evidence entry or a dataset_v2 row.
    """
    _case_or_404(case_id)
    content = await file.read()
    try:
        added = store.add_evidence_file(case_id, file.filename, content, source_type=source_type)
    except UnsupportedFileType as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {
        "message": f"{len(added)} evidence item(s) extracted from '{file.filename}' and added",
        "evidence": added,
        "stats": _case_stats(case_id),
        "new_cross_case_links": [l.__dict__ for l in store.links_for_case(case_id)],
    }


@app.get("/system/supported-file-types")
def get_supported_file_types():
    return {"supported_extensions": sorted(SUPPORTED_EXTENSIONS)}


# ---------------------------------------------------------------------
# GRAPH (per case, always isolated)
# ---------------------------------------------------------------------

@app.get("/cases/{case_id}/graph")
def get_case_graph(case_id: str):
    """
    Returns ONLY this case's isolated graph, in {nodes, edges} shape for
    vis-network. Never includes nodes/edges from any other case.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    data = kg.get_graph_data()
    return {"case_id": case_id, "nodes": data["nodes"], "edges": data["edges"]}


@app.get("/cases/{case_id}/review-queue")
def get_case_review_queue(case_id: str):
    _case_or_404(case_id)
    return {"case_id": case_id, "review_queue": store.review_queues.get(case_id, [])}


# ---------------------------------------------------------------------
# CROSS-CASE LINKS (explicit, never merges graphs)
# ---------------------------------------------------------------------

@app.get("/cross-case-links")
def get_all_cross_case_links():
    return {"cross_case_links": [l.__dict__ for l in store.cross_links]}


@app.get("/cases/{case_id}/cross-case-links")
def get_cross_case_links_for_case(case_id: str):
    _case_or_404(case_id)
    return {"case_id": case_id, "cross_case_links": [l.__dict__ for l in store.links_for_case(case_id)]}


# ---------------------------------------------------------------------
# SUSPECT LOOKUP (scoped to one case's graph)
# ---------------------------------------------------------------------

class NewCrimeRequest(BaseModel):
    case_id: Optional[str] = None
    date: str
    description: str
    suspect_names: List[str]


@app.post("/cases/{case_id}/suspect-lookup")
def suspect_lookup_endpoint(case_id: str, request: NewCrimeRequest):
    """
    Checks a list of suspects against THIS case's people/graph, and folds
    the (sub-)crime described here into this case's graph -- same feature
    as before, now correctly scoped to one case instead of one giant
    global graph.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    known_people = store.known_people[case_id]

    new_case_record = CrimeRecord(
        record_id=request.case_id or f"{case_id}-LOOKUP-{len(known_people)}",
        source_type="FIR",
        date=request.date,
        raw_text=request.description,
    )
    results = lookup_suspects_for_new_crime(
        suspect_names=request.suspect_names,
        new_case=new_case_record,
        known_people=known_people,
        kg=kg,
    )
    store.recompute_cross_case_links()
    return {"case_id": case_id, "suspects": results}


# ---------------------------------------------------------------------
# AI CASE SUMMARY (Gemini, with safe fallback)
# ---------------------------------------------------------------------

@app.get("/cases/{case_id}/ai-summary")
def get_ai_summary(case_id: str):
    case = _case_or_404(case_id)
    stats = _case_stats(case_id)
    review_queue = store.review_queues.get(case_id, [])
    cross_links = store.links_for_case(case_id)
    result = generate_case_summary(case, stats, review_queue, cross_links)
    return {"case_id": case_id, **result}


# ---------------------------------------------------------------------
# ENTITIES / ACTORS / RECORDS (derived from the real per-case graph --
# these back the "Data Info"/Entities, and priority-ranking UI pages)
# ---------------------------------------------------------------------

@app.get("/cases/{case_id}/entities")
def get_case_entities(case_id: str):
    """
    Every person in this case's graph, with a real connection count derived
    from the graph itself (sum of edge weights touching that person) and
    how many distinct evidence records mention them. No mock numbers.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    data = kg.get_graph_data()
    person_nodes = {n["id"]: n for n in data["nodes"] if n["group"] == "person"}
    case_node_ids = {n["id"] for n in data["nodes"] if n["group"] == "case"}

    connections = {pid: 0 for pid in person_nodes}
    record_links = {pid: 0 for pid in person_nodes}
    for e in data["edges"]:
        for pid in (e["from"], e["to"]):
            if pid in connections:
                connections[pid] += e.get("weight", 1)
                other = e["to"] if e["from"] == pid else e["from"]
                if other in case_node_ids:
                    record_links[pid] += 1

    entities = [
        {
            "id": pid,
            "name": node["label"],
            "type": "PERSON",
            "connections": connections[pid],
            "records": record_links[pid],
        }
        for pid, node in person_nodes.items()
    ]
    entities.sort(key=lambda e: e["connections"], reverse=True)
    return {"case_id": case_id, "entities": entities}


@app.get("/cases/{case_id}/actors")
def get_case_actors(case_id: str):
    """
    Every known person in this case ranked by the same explainable priority
    formula suspect_lookup.py already uses (prior records x2 + direct
    associates x1 + intra-case indirect links x3), plus a bonus for
    genuine inter-case cross-links -- real signal, not a placeholder score.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    people = store.known_people.get(case_id, [])
    cross_links = store.links_for_case(case_id)

    actors = []
    for p in people:
        prior_cases = kg.get_person_history(p.person_id)
        associates = kg.get_direct_associates(p.person_id)
        intra_case_links = kg.get_cross_case_links(p.person_id)
        inter_case_links = sum(1 for l in cross_links if p.person_id in l.person_ids)
        priority = len(prior_cases) * 2 + len(associates) * 1 + len(intra_case_links) * 3 + inter_case_links * 4
        actors.append({
            "id": p.person_id,
            "name": p.name,
            "type": "PERSON",
            "priority": priority,
            "connections": len(associates),
            "prior_records": len(prior_cases),
            "cross_case_links": inter_case_links,
        })
    actors.sort(key=lambda a: a["priority"], reverse=True)
    return {"case_id": case_id, "actors": actors}


@app.get("/cases/{case_id}/records")
def get_case_records(case_id: str):
    """Every evidence record (FIR/CDR/financial/surveillance/social) folded
    into this case's graph, with its real raw text -- backs the Evidence
    repository list view."""
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    return {"case_id": case_id, "records": kg.get_case_records()}


@app.get("/cases/{case_id}/persons/{person_id}")
def get_case_person_detail(case_id: str, person_id: str):
    """
    Real detail for ONE person within this case's graph -- backs the
    network graph's node click-through panel. `person_id` is the LOCAL
    id (e.g. "P0003" or "C0001-P009"), not the graph's compound node key;
    the frontend extracts it from a clicked node's id by splitting on
    "PERSON_", which works identically for the Neo4j and in-memory backends.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    person = next((p for p in store.known_people.get(case_id, []) if p.person_id == person_id), None)
    if not person:
        raise HTTPException(status_code=404, detail=f"Unknown person_id in case {case_id}: {person_id}")

    inter_case_links = [l.__dict__ for l in store.links_for_case(case_id) if person_id in l.person_ids]
    return {
        "case_id": case_id,
        "person_id": person_id,
        "name": person.name,
        "aliases": person.aliases,
        "phone_numbers": person.phone_numbers,
        "vehicle_plates": person.vehicle_plates,
        "prior_records": kg.get_person_history(person_id),
        "direct_associates": kg.get_direct_associates(person_id),
        "intra_case_indirect_links": kg.get_cross_case_links(person_id),
        "cross_case_links": inter_case_links,
    }


@app.get("/cases/{case_id}/analytics")
def get_case_analytics(case_id: str):
    """
    Real graph analytics for this case: degree/betweenness centrality,
    community detection (networkx greedy modularity), and explainable
    "pattern" flags (e.g. high-connectivity hubs) -- all computed live
    from this case's actual graph via graph_analytics.py. Backs the
    Patterns page and the dashboard's "High Centrality Nodes" panel.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    graph_data = kg.get_graph_data()
    analytics = compute_case_analytics(graph_data)
    return {"case_id": case_id, **analytics}


@app.get("/cases/{case_id}/patterns")
def get_case_patterns(case_id: str):
    """
    Patterns worth an investigator's attention for this case: real
    high-connectivity hubs (from graph_analytics.py) PLUS this case's
    real cross-case links, in one combined list -- both are genuine
    "suspicious pattern" categories, computed from actual data.
    """
    _case_or_404(case_id)
    kg = store.graphs[case_id]
    graph_data = kg.get_graph_data()
    analytics = compute_case_analytics(graph_data)
    cross_links = store.links_for_case(case_id)

    patterns = list(analytics["patterns"])
    for n, link in enumerate(cross_links, start=1):
        other_case = link.case_b if link.case_a == case_id else link.case_a
        patterns.append({
            # Two cases can share several people/phones of the same type, so
            # the running number keeps each pattern id unique.
            "id": f"PATTERN-CROSSCASE-{link.case_a}-{link.case_b}-{link.link_type}-{n}",
            "type": "Cross-case entity connection",
            "severity": "high" if link.confidence >= 0.9 else "medium",
            "entities": [link.shared_value],
            "related_cases": [case_id, other_case],
            "observation": (
                f"This case shares a {link.link_type.replace('_', ' ').lower()} "
                f"({link.shared_value}) with case {other_case}."
            ),
            "confidence": round(link.confidence * 100),
        })
    patterns.sort(key=lambda p: p["confidence"], reverse=True)
    return {"case_id": case_id, "patterns": patterns}


# ---------------------------------------------------------------------
# EVIDENCE INTEGRITY LEDGER (blockchain-style hash chain)
# ---------------------------------------------------------------------
# Every evidence item added through /evidence or /evidence/upload gets a
# SHA-256 fingerprint registered here at creation time (see
# case_store.add_evidence). These endpoints implement the guide's
# verification/dashboard steps 8 and 10 on top of that.

@app.post("/cases/{case_id}/evidence/{evidence_id}/verify")
def verify_stored_evidence(case_id: str, evidence_id: str):
    """
    Verifies a piece of TYPED evidence by re-hashing what's currently
    stored for it and comparing to the hash registered when it was
    added -- proves the stored record hasn't been altered since.
    """
    _case_or_404(case_id)
    return store.verify_stored_evidence(case_id, evidence_id)


@app.post("/evidence/{evidence_id}/verify-file")
async def verify_evidence_file(evidence_id: str, file: UploadFile = File(...)):
    """Re-uploads a file to verify it still matches its registered hash --
    e.g. re-checking a document against what was originally submitted."""
    content = await file.read()
    current_hash = sha256_bytes(content)
    return ledger.verify_evidence(evidence_id, current_hash)


@app.get("/evidence/{evidence_id}/custody")
def get_evidence_custody_history(evidence_id: str):
    """Full chain-of-custody event history for one evidence item
    (UPLOADED, VERIFIED, MISMATCH_DETECTED, ...)."""
    history = ledger.get_evidence_history(evidence_id)
    if not history:
        raise HTTPException(status_code=404, detail=f"No ledger history for evidence_id: {evidence_id}")
    return {"evidence_id": evidence_id, "history": history}


@app.get("/cases/{case_id}/ledger")
def get_case_ledger(case_id: str):
    """Every ledger block belonging to this case -- backs an
    'Integrity Verified' panel in the UI."""
    _case_or_404(case_id)
    return {"case_id": case_id, "blocks": ledger.get_case_chain(case_id)}


@app.get("/ledger/verify-chain")
def verify_full_chain():
    """
    Verifies the ENTIRE hash chain's integrity -- proves the ledger
    itself hasn't been tampered with (not just one piece of evidence).
    Any past block being altered would break every hash computed after
    it, exactly like a blockchain.
    """
    return ledger.verify_chain_integrity()


@app.get("/ledger")
def get_full_ledger():
    """The complete, system-wide hash chain -- every evidence item ever
    registered, in order, each block referencing the previous block's
    hash."""
    return {"blocks": ledger.get_full_chain(), "total_blocks": len(ledger.get_full_chain())}


@app.get("/cases/{case_id}/report")
def get_case_report(case_id: str):
    """
    A single combined report for this case, assembled entirely from real
    data (case detail, stats, review queue, cross-case links, entities,
    ranked actors, evidence records, AI summary, and any unusually
    high-frequency repeated connections). Does not fabricate centrality/
    community-detection/GCN sections that aren't actually computed.
    """
    case = _case_or_404(case_id)
    stats = _case_stats(case_id)
    review_queue = store.review_queues.get(case_id, [])
    cross_links = store.links_for_case(case_id)
    kg = store.graphs[case_id]
    graph_data = kg.get_graph_data()
    entities = get_case_entities(case_id)["entities"]
    actors = get_case_actors(case_id)["actors"][:10]
    records = kg.get_case_records()
    summary = generate_case_summary(case, stats, review_queue, cross_links)
    frequent_links = sorted(
        [e for e in graph_data["edges"] if e.get("weight", 1) >= 3],
        key=lambda e: e["weight"], reverse=True,
    )

    return {
        "case": case.__dict__,
        "stats": stats,
        "review_queue": review_queue,
        "cross_case_links": [l.__dict__ for l in cross_links],
        "entities": entities,
        "top_actors": actors,
        "records": records,
        "ai_summary": summary,
        "frequent_connections": frequent_links,
    }


# ---------------------------------------------------------------------
# INVESTIGATION COPILOT (natural-language Q&A, scoped to one case)
# ---------------------------------------------------------------------

class CopilotRequest(BaseModel):
    question: str


@app.post("/cases/{case_id}/copilot")
def copilot_query(case_id: str, request: CopilotRequest):
    """
    Free-text question about ONE case. Same Gemini-with-safe-fallback
    pattern as /ai-summary -- grounded entirely in this case's real stats,
    review queue, and cross-case links; never invents facts.
    """
    case = _case_or_404(case_id)
    stats = _case_stats(case_id)
    review_queue = store.review_queues.get(case_id, [])
    cross_links = store.links_for_case(case_id)
    result = answer_copilot_question(request.question, case, stats, review_queue, cross_links)
    return {"case_id": case_id, "question": request.question, **result}


# Serve the frontend (index.html + its JS) at the root URL.
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
