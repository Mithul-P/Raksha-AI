# RAKSHA AI — Full Stack (React UI + FastAPI backend)

This bundle has TWO projects that work together:

```
raksha_ai_demo/     <- the REAL backend: Python/FastAPI, dataset_v2 pipeline,
                        per-case Neo4j (or in-memory fallback) knowledge graphs,
                        preprocessing, entity resolution, cross-case links,
                        graph analytics (networkx), Gemini-backed AI features.

frontend/            <- the React/TypeScript UI (originally an AI-Studio-
                        generated prototype with its own Express mock server),
                        now rewired to call the real backend above for every
                        data page. Its Express server (server.ts) is kept
                        ONLY for login/signup/profile, since the FastAPI
                        backend intentionally has no auth of its own.
```

## How they talk to each other

The browser calls the FastAPI backend **directly** for all case/graph/
evidence/analytics data (FastAPI already has CORS wide open) — there is
no proxy layer duplicating that traffic through the Express server. The
Express server on port 3000 only serves the page bundle and handles
`/api/auth/*` and `/api/profile/*`.

```
Browser
  ├── /api/auth/*, /api/profile/*  →  Express (server.ts, :3000)
  └── everything else (/cases, /cases/{id}/graph, /cases/{id}/analytics,
      /cases/{id}/copilot, /cases/{id}/evidence/upload, ...)
                                    →  FastAPI (demo_app.py, :8000)
```

## How to run both

**1. Start the real backend** (from `raksha_ai_demo/`):
```bash
pip install -r requirements.txt
uvicorn demo_app:app --reload
```
This serves on `http://localhost:8000` by default and loads all 150
dataset_v2 cases automatically on startup.

**2. Start the React UI** (from `frontend/`, in a separate terminal):
```bash
npm install
cp .env.example .env.local   # then edit VITE_API_BASE if your backend isn't on :8000
npm run dev
```
This serves on `http://localhost:3000`.

**3. Open `http://localhost:3000`** and log in with the demo account:
- Investigator ID: `demo@example.com`
- Password: `demosecure@123`

(Other demo accounts and their passwords are in `frontend/server.ts`'s
mock user list — this login system is unchanged from the original
prototype, since building real investigator authentication was out of
scope for this integration pass.)

## What's real vs. what's still a demo

| Page | Status |
|---|---|
| Dashboard | Real — global stats + real per-case centrality from the backend |
| Cases | Real — real case list, real "Create New Case", real file upload (.txt/.pdf/.docx/.csv/.json) through the full preprocessing → extraction → entity resolution pipeline |
| Network Analysis | Real — real per-case graph (Neo4j or in-memory fallback), real click-through person profiles, real computed graph metrics |
| Entities | Real — real entities resolved into the selected case's graph |
| Evidence | Real — real evidence records folded into the case |
| Patterns | Real — genuine networkx degree/betweenness centrality hub detection + real cross-case links. The original prototype's fabricated GCN node-classification/link-prediction section and invented event timeline were removed rather than faked. |
| Investigation Copilot | Real — answers grounded in the selected case's actual graph, review queue, and cross-case links (Gemini-backed, with a deterministic rule-based fallback) |
| Report Generator | Real — assembled entirely from the endpoints above; GCN and timeline sections removed for the same reason as Patterns |
| Emergency Alerts | **Still mock data**, with a visible on-screen banner saying so. Missing-persons/emergency triage is a genuinely different data domain (no FIR/CDR/financial equivalent in dataset_v2) — flagged honestly rather than fabricated. |
| Profile / Security & Audit | Unchanged — these are investigator-account features on the Express mock auth system, intentionally out of scope for the case-intelligence backend integration. |

## The case-selector

The original UI had no concept of "which case am I looking at" — it
assumed one global graph. The real backend is deliberately the opposite:
one isolated graph per case. A case selector was added to the top bar
(`frontend/src/contexts/CaseContext.tsx` + the dropdown in
`MainLayout.tsx`) so every data page is scoped to whichever case is
currently selected, persisted across reloads via `localStorage`.

## Evidence integrity ledger (blockchain-style hash chain)

Per the SIH blockchain implementation guide, every piece of evidence
added through `/cases/{id}/evidence` or `/cases/{id}/evidence/upload`
now gets SHA-256 fingerprinted and registered on an append-only hash
chain (`raksha_ai_demo/evidence_ledger.py`). Each block's own hash is
computed from its fields plus the previous block's hash — the same
property that makes a real blockchain tamper-evident — so this is a
genuine local prototype of that mechanism, not just a hash calculator.

- `POST /cases/{id}/evidence/{evidence_id}/verify` — re-hashes what's
  currently stored and compares to what was registered
- `POST /evidence/{id}/verify-file` — re-upload a file to check it still
  matches its registered hash
- `GET /ledger/verify-chain` — proves the whole ledger hasn't been
  tampered with (not just one piece of evidence)
- Any file type can now be uploaded as evidence — recognized formats
  (.txt/.pdf/.docx/.csv/.json/.xlsx) get full text/entity extraction;
  anything else is still hashed and registered for chain-of-custody,
  never rejected outright
- Scoping note: this ledger covers evidence added *through* the system
  (typed entries + uploads) — the bundled dataset_v2 records represent
  already-existing case files that predate the system's own custody
  chain, so they intentionally aren't retroactively hashed

Honest framing (matches the guide's own design rules): this in-process
hash chain is a prototype stand-in for a permissioned blockchain (e.g.
Hyperledger Fabric) — swapping in a real one would only touch this one
file, the same pattern used for the Neo4j graph backend.

## Adding real graph analytics

`raksha_ai_demo/graph_analytics.py` is new in this integration pass: it
computes degree centrality, betweenness centrality, and community
detection (networkx's greedy-modularity algorithm) directly from a
case's real graph data, and flags high-connectivity "hub" entities with
an explainable observation (e.g. "3.0x the case average"). This backs
the Patterns page and the Dashboard's "High Centrality Nodes" panel. It
deliberately does NOT use a GCN or any opaque deep-learning model —
every number is traceable to a specific, inspectable computation.
