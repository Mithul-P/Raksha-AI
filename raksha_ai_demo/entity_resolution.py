"""
entity_resolution.py
---------------------
THE CORE "AI-FEELING" LOGIC OF THE PROJECT.

Job: given a NEW name mention (from a fresh FIR, CDR, whatever), decide:
  1) Is this the SAME person as someone already in our system?
  2) If yes, how confident are we?
  3) Should we auto-merge, flag for human review, or treat as a new person?

We do this WITHOUT training a machine learning model — we use simple,
explainable rules, exactly like we discussed:
  Step 1: exact match on hard identifiers (phone, vehicle plate) -> instant, free
  Step 2: fuzzy match on names (handles spelling/typing differences)
  Step 3: combine multiple "weak signals" into one confidence score
  Step 4: threshold -> AUTO_MERGE / NEEDS_REVIEW / NEW_PERSON

This is intentionally simple and explainable — that's a FEATURE for your
pitch, not a limitation. Judges can literally see WHY a match was made.
"""

from difflib import SequenceMatcher   # built into Python, no extra install needed
from typing import List, Optional
from models import Person, CrimeRecord, MatchCandidate


# ---- CONFIGURATION: tweak these thresholds as a team, in one place ----
AUTO_MERGE_THRESHOLD = 0.85   # confidence >= this -> treat as same person automatically
REVIEW_THRESHOLD = 0.55       # confidence >= this (but below auto-merge) -> ask a human
# anything below REVIEW_THRESHOLD -> treated as a different / new person


def name_similarity(name_a: str, name_b: str) -> float:
    """
    Returns a 0.0-1.0 similarity score between two names.
    Uses Python's built-in difflib — good enough for a hackathon; a real
    production system might use a dedicated fuzzy-matching library, but
    the CONCEPT is identical, so this is a fine stand-in.

    Example: name_similarity("Jitesh Sharma", "J. Sharma") -> ~0.7
    """
    a = name_a.lower().strip()
    b = name_b.lower().strip()
    return SequenceMatcher(None, a, b).ratio()


def score_match(existing: Person, record: CrimeRecord, candidate_name: str) -> MatchCandidate:
    """
    Compares ONE existing Person against ONE new name mention from a record,
    and produces a confidence score explaining WHY.

    This is where we combine "weak signals" into a stronger conclusion:
    - shared phone number is a STRONG signal (people rarely share phones)
    - shared vehicle plate is a STRONG signal
    - similar name text is a WEAKER signal on its own (many people share names)
    - if name similarity + a shared phone BOTH show up, confidence goes way up
    """
    reasons = []
    score = 0.0

    # --- Signal 1: exact phone number match (strongest signal) ---
    shared_phones = set(existing.phone_numbers) & set(record.mentioned_phones)
    if shared_phones:
        score += 0.6
        reasons.append(f"shared phone number: {shared_phones}")

    # --- Signal 2: exact vehicle plate match (strongest signal) ---
    shared_vehicles = set(existing.vehicle_plates) & set(record.mentioned_vehicles)
    if shared_vehicles:
        score += 0.5
        reasons.append(f"shared vehicle plate: {shared_vehicles}")

    # --- Signal 3: fuzzy name similarity (weaker signal on its own) ---
    best_name_score = 0.0
    # compare against the main name AND every known alias
    for known_name in [existing.name] + existing.aliases:
        sim = name_similarity(known_name, candidate_name)
        best_name_score = max(best_name_score, sim)

    if best_name_score > 0.9:
        # A near-exact/exact name match is a MEANINGFUL signal on its own —
        # enough to trigger a human review, but NOT enough to auto-merge by
        # itself (two different real people can share the same name).
        score += 0.6
        reasons.append(f"near-exact name match ({best_name_score:.2f})")
    elif best_name_score > 0.6:
        score += 0.3
        reasons.append(f"partial name similarity ({best_name_score:.2f})")

    # cap score at 1.0 (can't be "more than fully confident")
    score = min(score, 1.0)

    return MatchCandidate(
        existing_person_id=existing.person_id,
        new_mention_name=candidate_name,
        new_mention_record_id=record.record_id,
        confidence_score=round(score, 2),
        reasons=reasons,
    )


def resolve_name(
    candidate_name: str,
    record: CrimeRecord,
    known_people: List[Person],
) -> MatchCandidate | None:
    """
    Given ONE new name mention, check it against ALL existing known people
    and return the BEST match found (highest confidence), or None if nobody
    in our system even weakly resembles this name.

    This is the function the rest of the app calls — it hides all the
    scoring detail above behind one simple question: "who is this, if anyone?"
    """
    best_match: Optional[MatchCandidate] = None

    for person in known_people:
        match = score_match(person, record, candidate_name)
        if best_match is None or match.confidence_score > best_match.confidence_score:
            best_match = match

    return best_match


def decide_action(match: MatchCandidate | None) -> str:
    """
    Turns a confidence score into a clear action.
    This is the "human-in-the-loop" design decision from our discussion:
    we NEVER silently auto-merge on a shaky guess.

    Returns one of: "AUTO_MERGE", "NEEDS_REVIEW", "NEW_PERSON"
    """
    if match is None:
        return "NEW_PERSON"
    if match.confidence_score >= AUTO_MERGE_THRESHOLD:
        return "AUTO_MERGE"
    if match.confidence_score >= REVIEW_THRESHOLD:
        return "NEEDS_REVIEW"
    return "NEW_PERSON"


# ---------------------------------------------------------------------
# Quick self-test you can run directly: `python entity_resolution.py`
# This lets whoever owns this file check their logic WITHOUT needing
# the rest of the system (database, API, frontend) built yet.
# ---------------------------------------------------------------------
if __name__ == "__main__":
    # Pretend we already know about this person from past records
    existing_person = Person(
        person_id="P001",
        name="Jitesh Sharma",
        aliases=["Bunty"],
        phone_numbers=["9876543210"],
        vehicle_plates=["TN09AB1234"],
        source_records=["FIR_010"],
    )

    # A brand-new record just came in, mentioning a similar name
    new_record = CrimeRecord(
        record_id="FIR_112",
        source_type="FIR",
        date="2026-08-29",
        raw_text="Complainant stated that J. Sharma arrived on a black Pulsar...",
        mentioned_names=["J. Sharma"],
        mentioned_phones=["9876543210"],   # same phone number as before!
        mentioned_vehicles=[],
    )

    result = resolve_name("J. Sharma", new_record, known_people=[existing_person])
    action = decide_action(result)

    print("Match found:", result)
    print("Decision:", action)
    # Expected: high confidence because of shared phone + similar name -> AUTO_MERGE
