"""
models.py
---------
This file defines the "shapes" of our data — think of these as the agreed
contracts the whole team designed in hour 0-1 (dataset schema / graph schema).

Every other file imports these classes so everyone is always passing around
the SAME shape of data. This is the single most important file for keeping
5 people's code compatible with each other.
"""

from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class Person:
    """
    Represents ONE real-world person in our system, AFTER entity resolution.
    Before resolution, we might have 3 messy mentions of the same person
    ("J. Sharma", "Jitesh Sharma", "Jitesh S.") — after resolution, they all
    collapse into ONE Person object with ONE id.
    """
    person_id: str                     # unique ID we assign, e.g. "P001"
    name: str                          # the "best" / most complete name we found
    aliases: List[str] = field(default_factory=list)   # other names/spellings seen
    phone_numbers: List[str] = field(default_factory=list)
    vehicle_plates: List[str] = field(default_factory=list)
    addresses: List[str] = field(default_factory=list)
    source_records: List[str] = field(default_factory=list)  # which raw records mention this person
    # source_records lets us answer "WHY do you think this is one person?"
    # which is critical for the explainability story in your pitch.


@dataclass
class CrimeRecord:
    """
    Represents ONE case/record from ANY source (FIR, surveillance report, etc.)
    This is the "row" we build after cleaning + extraction, before resolution.
    """
    record_id: str          # e.g. "FIR_112"
    source_type: str        # "FIR", "CDR", "FINANCIAL", "SURVEILLANCE", "SOCIAL_MEDIA", "CRIMINAL_HISTORY"
    date: str
    raw_text: str            # original text/description (for citing evidence later)
    mentioned_names: List[str] = field(default_factory=list)   # names AS WRITTEN in this record
    mentioned_phones: List[str] = field(default_factory=list)
    mentioned_vehicles: List[str] = field(default_factory=list)
    location: Optional[str] = None


@dataclass
class Case:
    """
    Represents ONE investigation case. Every case gets its OWN knowledge
    graph — cases are never merged into a single giant graph. This object
    just carries the case's metadata (what an investigator would fill in
    on a "Create New Case" form, or what we derive from an FIR row).
    """
    case_id: str                        # e.g. "C0001" or "CASE-2026-0007" for manually created cases
    title: str                          # short human title, e.g. "Human Trafficking - KK Nagar PS"
    description: str = ""
    status: str = "Open"                # Open / Under Investigation / Chargesheet Filed / Closed
    police_station: str = ""
    incident_type: str = ""
    created_at: str = ""
    source: str = "manual"              # "dataset_v2" (came from the bundled dataset) or "manual" (created via UI)


@dataclass
class CrossCaseLink:
    """
    An EXPLICIT link between two DIFFERENT cases' graphs, found because
    they share some concrete piece of evidence (same person, phone,
    vehicle, bank account, etc). This is never used to merge the two
    cases' graphs together -- it is its own separate object that the UI
    renders as a "cross-case connection", exactly the way the spec asks
    for it.
    """
    case_a: str
    case_b: str
    link_type: str                       # SHARED_PERSON / SHARED_PHONE / SHARED_VEHICLE / SHARED_ACCOUNT / SHARED_NAME
    shared_value: str                    # the identifier that's shared (name, phone, plate, account...)
    person_ids: List[str] = field(default_factory=list)
    evidence_records: List[str] = field(default_factory=list)
    confidence: float = 1.0
    detected_at: str = ""


@dataclass
class MatchCandidate:
    """
    A temporary object used DURING entity resolution — represents "how
    confident are we that this new mention is the same as an existing Person?"
    We never silently auto-decide with this — it always carries its score
    so a human (or our threshold logic) can decide what to do with it.
    """
    existing_person_id: str
    new_mention_name: str
    new_mention_record_id: str
    confidence_score: float   # 0.0 to 1.0
    reasons: List[str] = field(default_factory=list)  # WHY it scored this way, e.g. "exact phone match"
