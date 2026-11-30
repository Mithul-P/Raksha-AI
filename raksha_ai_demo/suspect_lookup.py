"""
suspect_lookup.py
------------------
THE FEATURE YOU JUST ASKED FOR:
"a crime happens -> a list of suspects is given -> check previous
records for them -> add this new crime into the pipeline too"

This file does NOT reinvent anything — it just calls, in order:
  1) entity_resolution.py  -> "have we seen this name before?"
  2) knowledge_graph.py    -> "what do we already know about them?"
  3) knowledge_graph.py    -> "add this NEW case into the graph too"

That reuse is intentional (we talked about this) — this feature is a thin
orchestration layer on top of infrastructure you already built.
"""

from typing import List, Dict, Any
from models import Person, CrimeRecord
from knowledge_graph import KnowledgeGraph
from entity_resolution import resolve_name, decide_action


def build_suspect_dossier(
    suspect_name: str,
    new_case: CrimeRecord,
    known_people: List[Person],
    kg: KnowledgeGraph,
) -> Dict[str, Any]:
    """
    The main function: given ONE suspect's name and the new crime record
    they're listed under, returns a full "dossier" of what we know.

    Returns a dictionary — this is exactly the shape your API/frontend
    people will receive, so it doubles as the "API contract" for this feature.
    """

    # STEP 1 — try to match this suspect against people we already know
    match = resolve_name(suspect_name, new_case, known_people)
    action = decide_action(match)
    # action is one of: "AUTO_MERGE", "NEEDS_REVIEW", "NEW_PERSON"

    if action == "AUTO_MERGE":
        # Confident this is an existing person -> use their existing ID
        person_id = match.existing_person_id
        status = "KNOWN_SUSPECT"
        match_reasons = match.reasons
        match_confidence = match.confidence_score

    elif action == "NEEDS_REVIEW":
        # Possible match, but not confident enough to auto-link.
        # In the real app: show BOTH options to the investigator and let
        # them click "yes it's the same person" or "no, different person".
        # For this demo/dossier, we surface it clearly instead of guessing.
        person_id = match.existing_person_id
        status = "POSSIBLE_MATCH_NEEDS_CONFIRMATION"
        match_reasons = match.reasons
        match_confidence = match.confidence_score

    else:
        # No meaningful match found -> this is a brand new person to the system
        new_id = f"P{len(known_people) + 1:03d}"
        new_person = Person(person_id=new_id, name=suspect_name, source_records=[new_case.record_id])
        known_people.append(new_person)
        kg.add_person(new_person)
        person_id = new_id
        status = "NEW_SUSPECT_NO_PRIOR_RECORD"
        match_reasons = []
        match_confidence = 0.0

    # STEP 2 — pull existing history from the graph (only meaningful if known)
    prior_cases = kg.get_person_history(person_id) if status != "NEW_SUSPECT_NO_PRIOR_RECORD" else []
    associates = kg.get_direct_associates(person_id) if status != "NEW_SUSPECT_NO_PRIOR_RECORD" else []
    cross_case_links = kg.get_cross_case_links(person_id) if status != "NEW_SUSPECT_NO_PRIOR_RECORD" else []

    # STEP 3 — fold the NEW crime into the graph too, so future lookups find it
    kg.add_case(new_case)
    kg.link_person_to_case(person_id, new_case.record_id, relationship="SUSPECT_IN")

    # STEP 4 — a simple, explainable priority score
    # (more prior cases + more associates + cross-case links = higher priority)
    priority_score = (
        len(prior_cases) * 2
        + len(associates) * 1
        + len(cross_case_links) * 3   # cross-case links are the most valuable signal
    )

    return {
        "suspect_name_entered": suspect_name,
        "matched_person_id": person_id,
        "status": status,                     # KNOWN / POSSIBLE_MATCH / NEW
        "match_confidence": match_confidence,
        "match_reasons": match_reasons,        # WHY we think it's this person
        "prior_cases": prior_cases,
        "known_associates": associates,
        "cross_case_links": cross_case_links,  # the "wow" feature output
        "priority_score": priority_score,
        "new_case_added": new_case.record_id,
    }


def lookup_suspects_for_new_crime(
    suspect_names: List[str],
    new_case: CrimeRecord,
    known_people: List[Person],
    kg: KnowledgeGraph,
) -> List[Dict[str, Any]]:
    """
    Handles the "a LIST of suspects" part of your request — just runs
    build_suspect_dossier() for each name and collects the results,
    sorted so the highest-priority (most-connected) suspect shows first.
    """
    dossiers = [
        build_suspect_dossier(name, new_case, known_people, kg)
        for name in suspect_names
    ]
    dossiers.sort(key=lambda d: d["priority_score"], reverse=True)
    return dossiers


# ---------------------------------------------------------------------
# Runnable demo: `python suspect_lookup.py`
# Simulates a brand new crime coming in with 2 suspects, one of whom
# has a hidden connection to an existing case through a past phone call.
# ---------------------------------------------------------------------
if __name__ == "__main__":
    from sample_data import build_sample_graph

    kg, known_people = build_sample_graph()

    # A new crime just happened. Two suspects are named.
    new_crime = CrimeRecord(
        record_id="FIR_099",
        source_type="FIR",
        date="2026-08-30",
        raw_text="New robbery case. Suspects named: Karthik Raja, Unknown Person X.",
    )

    results = lookup_suspects_for_new_crime(
        suspect_names=["Karthik Raja", "Unknown Person X"],
        new_case=new_crime,
        known_people=known_people,
        kg=kg,
    )

    for dossier in results:
        print("=" * 60)
        for key, value in dossier.items():
            print(f"{key}: {value}")
