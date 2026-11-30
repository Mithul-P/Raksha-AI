"""
data_loader.py
---------------
THIS FILE SIMULATES THE "INGESTION + EXTRACTION + POOLING" STAGES
we talked through earlier — the steps that happen BEFORE entity_resolution.py
and knowledge_graph.py (which you already have, untouched) take over.

IMPORTANT HONESTY NOTE (read this first):
In a real system, "mentioned_names" would be produced by an NLP step
(NER, using spaCy — as discussed) reading raw free text. Running a real
NER model isn't necessary to demonstrate how the PIPELINE and ENTITY
RESOLUTION work, so this demo's dummy files include a "mentioned_names"
column directly — as if NER had already run on them. This keeps the demo
fast, dependency-free, and focused on the part you actually asked to see
(resolution + graph + suspect lookup), not on NLP model accuracy.
Swapping in real spaCy NER later only touches THIS file.

WHAT THIS FILE ACTUALLY DOES, IN ORDER:
  1. Reads all 6 dummy source files (each a stand-in for a real source)
  2. Converts each row into a CrimeRecord (using models.py, unchanged)
  3. Pools every mentioned name across ALL sources together
  4. Runs entity_resolution.py (unchanged) on the pooled names
  5. Builds the knowledge_graph.py (unchanged) from the results
"""

import csv
import json
import os

from models import Person, CrimeRecord
from knowledge_graph import KnowledgeGraph
from entity_resolution import resolve_name, decide_action

DATA_DIR = os.path.join(os.path.dirname(__file__), "dummy_data")


# ---------------------------------------------------------------------
# STEP 1: LOADING EACH SOURCE FORMAT
# Each function below handles ONE source type's raw format and turns it
# into our common shapes (Person / CrimeRecord) — this is the
# "format detection + routing" step from our earlier discussion,
# just written as one function per source instead of one big router,
# since we already know which file is which source in this demo.
# ---------------------------------------------------------------------

def load_criminal_history():
    """
    Criminal history is our BEST source — it already contains resolved
    identities and aliases, so we treat these as SEED people (already
    known, high-confidence), rather than something we need to resolve.
    """
    people = []
    prior_cases = []
    path = os.path.join(DATA_DIR, "criminal_history.csv")
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            aliases = [a.strip() for a in row["aliases"].split(";") if a.strip()]
            person = Person(
                person_id=row["person_id"],
                name=row["name"],
                aliases=aliases,
                phone_numbers=[row["phone_number"]] if row["phone_number"] else [],
                source_records=[row["prior_case_ref"]] if row["prior_case_ref"] else [],
            )
            people.append(person)

            # Also create a minimal CrimeRecord for their prior case, so it
            # shows up in the graph as real history (not just a text label).
            if row["prior_case_ref"]:
                prior_cases.append((person.person_id, CrimeRecord(
                    record_id=row["prior_case_ref"],
                    source_type="CRIMINAL_HISTORY",
                    date="unknown",
                    raw_text=f"Prior record on file for {row['name']}.",
                )))
    return people, prior_cases


def load_firs():
    """FIRs: mostly narrative text. mentioned_names simulates NER output (see note above)."""
    records = []
    path = os.path.join(DATA_DIR, "firs.csv")
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            names = [n.strip() for n in row["mentioned_names"].split(";") if n.strip()]
            records.append(CrimeRecord(
                record_id=row["fir_id"],
                source_type="FIR",
                date=row["date"],
                raw_text=row["description"],
                mentioned_names=names,
                location=row["location"],
            ))
    return records


def load_financial_records():
    """
    Financial records: structured, but for demo simplicity we're given
    sender/receiver NAMES directly (a real system would resolve account
    numbers to people first — noted here as a simplification).
    """
    records = []
    path = os.path.join(DATA_DIR, "financial_records.csv")
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            records.append(CrimeRecord(
                record_id=row["transaction_id"],
                source_type="FINANCIAL",
                date=row["date"],
                raw_text=f"Transaction of Rs.{row['amount']} from {row['sender_name']} to {row['receiver_name']}.",
                mentioned_names=[row["sender_name"], row["receiver_name"]],
            ))
    return records


def load_surveillance():
    """Surveillance: mixed format — here simplified to text notes + pre-extracted names."""
    records = []
    path = os.path.join(DATA_DIR, "surveillance.csv")
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            names = [n.strip() for n in row["mentioned_names"].split(";") if n.strip()]
            records.append(CrimeRecord(
                record_id=row["surveillance_id"],
                source_type="SURVEILLANCE",
                date=row["date"],
                raw_text=row["notes"],
                mentioned_names=names,
                location=row["location"],
            ))
    return records


def load_social_media():
    """
    Social media: the NOISIEST source, exactly as discussed earlier.
    Notice the username "guna_09" only loosely resembles the alias "Guna" —
    this is deliberately included so you can watch it FAIL to confidently
    resolve later (a realistic, honest outcome, not a bug).
    """
    records = []
    path = os.path.join(DATA_DIR, "social_media.json")
    with open(path, encoding="utf-8") as f:
        posts = json.load(f)
    for post in posts:
        records.append(CrimeRecord(
            record_id=post["post_id"],
            source_type="SOCIAL_MEDIA",
            date=post["date"],
            raw_text=post["post_text"],
            mentioned_names=post["mentioned_names"],
        ))
    return records


def load_cdrs():
    """CDRs are handled separately (see below) since they link two PHONE
    NUMBERS directly, rather than mentioning names in text."""
    rows = []
    path = os.path.join(DATA_DIR, "cdrs.csv")
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append(row)
    return rows


# ---------------------------------------------------------------------
# STEP 2: POOLING + ENTITY RESOLUTION
# This is the "dump everything on the floor first, then sort" step
# we discussed — every mentioned name from every source goes into
# ONE pool, then gets resolved against known people ONE time.
# ---------------------------------------------------------------------

def pool_and_resolve(records, known_people, kg: KnowledgeGraph):
    """
    For every CrimeRecord, for every name it mentions, decide whether
    that name is an existing person, a possible match, or brand new —
    using entity_resolution.py EXACTLY as already built, untouched.
    """
    review_queue = []  # possible matches that need a human to confirm

    for record in records:
        kg.add_case(record)

        for name in record.mentioned_names:
            match = resolve_name(name, record, known_people)
            action = decide_action(match)

            if action == "AUTO_MERGE":
                person_id = match.existing_person_id
                kg.link_person_to_case(person_id, record.record_id, relationship="MENTIONED_IN")

            elif action == "NEEDS_REVIEW":
                person_id = match.existing_person_id
                # We still show the tentative link on the graph, but flag it
                # clearly — this is the "human-in-the-loop" design decision.
                kg.link_person_to_case(person_id, record.record_id, relationship="POSSIBLE_MATCH")
                review_queue.append({
                    "candidate_name": name,
                    "matched_person_id": person_id,
                    "matched_person_name": match.new_mention_name,
                    "confidence": match.confidence_score,
                    "reasons": match.reasons,
                    "source_record": record.record_id,
                })

            else:  # NEW_PERSON
                new_id = f"P{len(known_people) + 1:03d}"
                new_person = Person(person_id=new_id, name=name, source_records=[record.record_id])
                known_people.append(new_person)
                kg.add_person(new_person)
                kg.link_person_to_case(new_id, record.record_id, relationship="MENTIONED_IN")

    return review_queue


def process_cdrs(cdr_rows, known_people, kg: KnowledgeGraph):
    """
    CDRs link two PHONE NUMBERS. We try to match each number to a known
    person; if we can't, we create a placeholder "Unknown number" person —
    this mirrors a real, common investigative situation: not every number
    on a call log is identified yet, and that's still useful information.
    """
    def find_or_create_by_phone(phone_number):
        for p in known_people:
            if phone_number in p.phone_numbers:
                return p.person_id
        # No match -> create a placeholder identity for this unknown number
        new_id = f"P{len(known_people) + 1:03d}"
        placeholder = Person(person_id=new_id, name=f"Unknown ({phone_number})", phone_numbers=[phone_number])
        known_people.append(placeholder)
        kg.add_person(placeholder)
        return new_id

    for row in cdr_rows:
        caller_id = find_or_create_by_phone(row["caller_number"])
        receiver_id = find_or_create_by_phone(row["receiver_number"])
        kg.link_person_to_person(caller_id, receiver_id, relationship="CALLED", evidence_record_id=row["cdr_id"])


# ---------------------------------------------------------------------
# STEP 3: THE FULL PIPELINE, RUNNABLE END TO END
# This is what a real "Analyze Network" button would trigger — reruns
# EVERYTHING from the raw files each time (the "always re-run in full"
# design we agreed on for the 24-hour scope, rather than an
# incremental/optimized update).
# ---------------------------------------------------------------------

def run_full_pipeline():
    kg = KnowledgeGraph()

    # Seed with the highest-confidence source first: criminal history
    known_people, prior_case_links = load_criminal_history()
    for person_id, case in prior_case_links:
        kg.add_person(next(p for p in known_people if p.person_id == person_id))
        kg.add_case(case)
        kg.link_person_to_case(person_id, case.record_id, relationship="PRIOR_RECORD")

    # Load every other source into one pool of CrimeRecords
    all_records = (
        load_firs()
        + load_financial_records()
        + load_surveillance()
        + load_social_media()
    )

    # Pool + resolve every mentioned name against known people
    review_queue = pool_and_resolve(all_records, known_people, kg)

    # Handle CDRs separately (phone-to-phone links, not name mentions)
    cdr_rows = load_cdrs()
    process_cdrs(cdr_rows, known_people, kg)

    stats = {
        "total_people": len(known_people),
        "total_cases": len(all_records) + len(prior_case_links),
        "flagged_for_review": len(review_queue),
    }

    return kg, known_people, review_queue, stats


# Runnable demo: `python data_loader.py`
if __name__ == "__main__":
    kg, known_people, review_queue, stats = run_full_pipeline()

    print("PIPELINE STATS:", stats)
    print("\nALL RESOLVED PEOPLE:")
    for p in known_people:
        print(f"  {p.person_id}: {p.name} (aliases: {p.aliases}, phones: {p.phone_numbers})")

    print("\nFLAGGED FOR HUMAN REVIEW:")
    for item in review_queue:
        print(" ", item)
