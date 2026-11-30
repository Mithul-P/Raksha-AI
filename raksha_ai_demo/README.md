# RAKSHA AI — Case-Isolated Pipeline (dataset_v2)

This is the same pipeline as before (ingestion → extraction → entity
resolution → knowledge graph → AI), now running on the real `dataset_v2`
bundle (150 FIRs, 760 CDRs, 502 transactions, surveillance, social media,
criminal history, vehicles, locations), with **one isolated knowledge
graph per case** instead of one giant shared graph.

## What's real vs. what's new in this update

| Unchanged (still exactly as before) | New / updated for dataset_v2 + per-case graphs |
|---|---|
| `models.py` (extended, not rewritten — added `Case` / `CrossCaseLink`) | `dataset_v2_loader.py` — reads the real dataset_v2 CSVs, groups everything by `Case_ID` |
| `entity_resolution.py` (100% untouched) | `case_store.py` — owns one `KnowledgeGraph` per case, runs the pipeline per case, detects cross-case links |
| `knowledge_graph.py` (100% untouched) | `demo_app.py` — rewritten with case-scoped endpoints (`/cases/{id}/...`) |
| `suspect_lookup.py` (100% untouched, now called per-case) | `ai_assist.py` — Gemini-powered case briefings, with an automatic rule-based fallback |
| `data_loader.py`, `sample_data.py`, `api.py` — still here, untouched, still runnable standalone exactly as before | `frontend/index.html` — extended with a case sidebar, "Create New Case", "Add Evidence", and a "Cross-Case Links" tab |
| — | `knowledge_graph.py` — now backed by **real Neo4j** (matches the pitch deck's business-model line item), with an automatic in-memory fallback so the app never breaks without a DB running |
| — | `preprocessing.py` (new) — a formal PREPROCESSING stage (cleaning, normalization) that runs between ingestion and extraction, for every source |
| — | `file_ingest.py` (new) — turns an uploaded `.txt` / `.pdf` / `.docx` / `.csv` / `.json` file into text/rows, feeding the same preprocessing + extraction pipeline |

## Preprocessing — a real pipeline stage, not scattered regex calls

The pipeline is now, explicitly:

```
ingestion -> PREPROCESSING (clean + normalize) -> extraction -> entity resolution -> graph -> AI
```

`preprocessing.py` is the one place this happens, and **every** ingestion
path runs through it before any name/phone/vehicle extraction:

- the bulk `dataset_v2` CSV load at startup (`dataset_v2_loader.py`)
- a hand-typed "Add Evidence" submission (`case_store.add_evidence`)
- an uploaded file of any supported type (`case_store.add_evidence_file`)

What it does:
- **Text cleaning** — Unicode normalization (NFKC), strips control
  characters, normalizes `\r\n`/smart-quote/dash variants, collapses
  repeated whitespace and blank lines.
- **Name normalization** — trims stray punctuation, title-cases while
  preserving initials ("J. Sharma" stays "J. Sharma", not "J. sharma").
- **Phone normalization** — strips spaces/dashes/country-code prefixes,
  validates to a real 10-digit Indian mobile number, drops anything that
  isn't one instead of passing garbage downstream.
- **Vehicle plate normalization** — canonicalizes to `TN-01-AB-1234`
  regardless of spacing/case in the source, drops anything that doesn't
  match even after cleanup.
- **De-duplication** — order-preserving, so "Selvi Reddy" typed twice
  doesn't become two separate mentions.

The "Add Evidence" tab shows a short **preprocessing report** after each
submission (e.g. "dropped 1 invalid phone number") so an officer can see
what was cleaned, not have it happen invisibly.

## Uploading files (not just typed text)

The "Add Evidence" tab has an upload box for **.txt, .pdf, .docx, .csv,
and .json** — the same formats `dataset_v2` itself ships FIR/surveillance
records in, so a new scanned FIR or CDR export goes through the exact
same path as the bundled dataset:

```
upload -> file_ingest.py (extract text/rows) -> preprocessing.py (clean)
       -> extraction (name/phone/vehicle patterns) -> entity resolution -> graph
```

- `.txt` / `.pdf` / `.docx` → extracted as one free-text evidence item
  (PDF/DOCX text extraction, not OCR — a purely scanned image with no
  text layer isn't supported).
- `.csv` / `.json` → each row becomes its own evidence item (bulk
  upload), with flexible column-name matching (`text`, `description`,
  `Observation`, `content_text`, etc.) so you don't have to rename
  columns to match exactly.

Endpoint: `POST /cases/{id}/evidence/upload` (multipart form: `file` +
`source_type`). `GET /system/supported-file-types` lists what's accepted.

## How to run it

```bash
pip install -r requirements.txt
uvicorn demo_app:app --reload
```

Then open your browser to **http://127.0.0.1:8000**.

### Connecting to Neo4j (no Docker needed)

By default the app looks for Neo4j at `bolt://localhost:7687`. Pick
whichever of these fits your setup:

**Option A — Neo4j Aura Free (easiest, nothing to install)**
1. Go to [console.neo4j.io](https://console.neo4j.io), sign up free, create an "AuraDB Free" instance.
2. It gives you a connection URI (`neo4j+s://xxxxxxxx.databases.neo4j.io`), a username (`neo4j`), and a generated password — copy them when shown, Aura only shows the password once.
3. Set them as environment variables before starting the server:
   ```bash
   export NEO4J_URI="neo4j+s://xxxxxxxx.databases.neo4j.io"
   export NEO4J_USER="neo4j"
   export NEO4J_PASSWORD="<the generated password>"
   ```

**Option B — Neo4j Desktop (local GUI app, no Docker)**
1. Download from [neo4j.com/download](https://neo4j.com/download/) and install it like any other desktop app.
2. Create a new local database (it'll ask you to set a password) and click "Start".
3. It runs on `bolt://localhost:7687` by default, so you likely don't need to set any environment variables — just make sure `NEO4J_PASSWORD` matches what you set in step 2:
   ```bash
   export NEO4J_PASSWORD="<the password you set in Neo4j Desktop>"
   ```

**Option C — Neo4j Community Server tarball (no GUI, no Docker)**
1. Download the "Community Server" zip/tar for your OS from [neo4j.com/download-center](https://neo4j.com/download-center/#community) (needs Java 17+, already common on most dev machines).
2. Unzip it, then from inside that folder: `./bin/neo4j console` (Linux/Mac) or `bin\neo4j.bat console` (Windows).
3. First login is `neo4j`/`neo4j` at `http://localhost:7474`, where it'll make you set a new password — use that for `NEO4J_PASSWORD`.

**You don't have to have Neo4j running at all to try the app.** If it
can't connect (wrong credentials, DB not started, offline demo), the app
automatically falls back to an in-memory graph with the exact same
behavior — check `GET /system/backend` (or the small backend indicator
in the UI header) to see which one is actually serving requests at any
moment.

Optional: set `GEMINI_API_KEY` in your environment before starting the
server to get real Gemini-generated case summaries in the "AI Summary"
tab. Without it, that tab still works — it just falls back to a clear,
deterministic summary built from the same graph data.

## The case model

`dataset_v2` doesn't ship a separate "cases" table — each `FIR` row *is*
one case (`Case_ID`), and every CDR / financial / surveillance / social
media / vehicle row that shares that `Case_ID` belongs to it. At startup,
the app builds all 150 of these cases, each with its **own**
`KnowledgeGraph` object — never one shared graph.

You can also create brand-new cases from the UI ("+ Create New Case"),
which start with an empty graph, and add evidence to any case (dataset
or manually created) through the "Add Evidence" tab — that evidence is
run through the same extraction → entity resolution → graph-update
pipeline and only ever touches that one case's graph.

## Entity resolution: ground truth IDs vs. genuine fuzzy matching

Unlike the old dummy demo (where every name had to be fuzzy-matched from
scratch), `dataset_v2` already carries real `Person_ID` values on most
structured fields (`Accused_ID`, `Sender_Person_ID`, `Subject_ID`, ...).
So this integration:

- **Links those directly** (no guessing needed — the ID already is the
  resolved identity), for FIR / financial / surveillance mentions.
- **Still runs the original `entity_resolution.py` fuzzy matching
  UNCHANGED** for the one source that genuinely has no ID attached:
  social media usernames/display names (e.g. `selvi_reddy` vs.
  `Selvi Reddy`) — this is exactly the same "human-in-the-loop,
  don't silently auto-merge on a shaky guess" story as the original demo.
- Manually typed evidence (via "Add Evidence") also goes through the
  same fuzzy path, so you can watch a genuinely ambiguous match land in
  the Review Queue.

## Cross-case links — never merged graphs

After every pipeline run (startup, "Re-run pipeline", or "Add Evidence"),
`case_store.recompute_cross_case_links()` scans every case's resolved
people for identifiers that show up in **more than one case**:

- the same dataset `Person_ID` (strongest signal, confidence 1.0)
- the same phone number (confidence 0.95)
- the same vehicle plate (confidence 0.9)
- the same name under two *different* underlying IDs (weaker signal,
  confidence 0.5 — two different real people can share a name)

Each hit becomes a `CrossCaseLink` object — case A, case B, what's
shared, how confident. These are shown in the "Cross-Case Links" tab and
via `GET /cross-case-links`. **The two cases' graphs are never merged**
— this is a separate index layered on top, exactly as required.

You can see this live: the bundled `dataset_v2` has a planted "bridge
person" (`P0009`) connecting two otherwise-separate criminal networks
(see `dataset_v2/ground_truth.json`) — the app finds this automatically
on startup, purely from the CSV data, with no hardcoding.

## API summary

- `GET /cases` — list every case + basic stats
- `POST /cases` — create a new case (empty graph, auto-created)
- `GET /cases/{id}` — case detail
- `POST /cases/{id}/rebuild` — re-run the pipeline for just this case
- `POST /cases/{id}/evidence` — add a new file/detail to an existing case
- `GET /cases/{id}/graph` — this case's isolated graph (`{nodes, edges}`)
- `GET /cases/{id}/review-queue` — this case's pending human-review items
- `POST /cases/{id}/suspect-lookup` — check suspects against this case
- `GET /cross-case-links` / `GET /cases/{id}/cross-case-links`
- `GET /cases/{id}/ai-summary` — Gemini (or rule-based) case briefing
- `GET /stats` — aggregate numbers across every case, for the header

## How "one graph per case" works inside a single Neo4j database

Neo4j Community Edition (and the AuraDB free tier most teams would
actually use for a hackathon) only gives you one database, not one
database per case. So instead of physically separate databases, every
node this app writes is tagged with its owning `case_id`, and every
node's uniqueness key is `f"{case_id}:{local_id}"` rather than just
`local_id`. That means the same real person (say `P0009`, who
legitimately appears in six different cases per the dataset's ground
truth) gets **six separate Person nodes** — one per case — never one
shared node, and every query is scoped with `WHERE n.case_id = $case_id`.
`case_store.py`'s cross-case-link detection stays a deliberate, separate
step layered on top; no query ever traverses across the case_id boundary.

## Extending this toward the real thing

- Swap `dataset_v2_loader.py`'s regex-based name extraction for real
  spaCy NER — only this file needs to change.
- Swap the in-memory `CaseGraphStore` for a real database-backed store
  (Postgres for case metadata; Neo4j already handles the graphs) —
  `demo_app.py`'s endpoints wouldn't need to change.
- If you outgrow the property-based case tagging above, Neo4j
  Enterprise / AuraDB support true multi-database — `knowledge_graph.py`
  is the one file that would need to change to route each case to its
  own database instead of a tag.
