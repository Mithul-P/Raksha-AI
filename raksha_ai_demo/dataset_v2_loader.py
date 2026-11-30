"""
dataset_v2_loader.py
---------------------
Ingestion + extraction layer for the real SIH-26189 `dataset_v2` bundle
(FIR / CDR / Financial / Surveillance / Social Media / Criminal History /
Vehicle / Location CSVs).

This REPLACES the old `dummy_data/` demo files as the primary data source,
but does NOT touch `entity_resolution.py` or `knowledge_graph.py` — this
file's whole job is to turn dataset_v2's raw CSV rows into the same
`Person` / `CrimeRecord` shapes `models.py` already defines, exactly the
way the original `data_loader.py` did for the dummy CSVs. Everything
downstream of this file (resolution, graph building, suspect lookup,
Gemini summaries) works identically regardless of which loader fed it.

KEY DIFFERENCE FROM THE ORIGINAL DEMO DATA:
dataset_v2 already carries real Person_ID values on almost every
structured field (Accused_ID, Complainant_ID, Sender_Person_ID, ...).
That means most identity resolution is already "given" to us instead of
purely fuzzy-matched — so this loader treats those explicit IDs as
ground truth, and reserves entity_resolution.py's fuzzy name-matching
for the genuinely ambiguous case: social media usernames/display names,
which carry NO person ID at all (mirrors the original "guna_09" story).

EVERYTHING IS GROUPED BY `Case_ID`, so a "case" here = one FIR + every
CDR/Financial/Surveillance/Social/Vehicle row that shares its Case_ID.
That's what lets us build one isolated graph per case.
"""

import csv
import json
import os
import re
from typing import Dict, List, Optional, Tuple

from models import Person, CrimeRecord, Case
from preprocessing import clean_text, normalize_phone, normalize_vehicle_plate, dedupe_preserve_order

DATASET_DIR = os.path.join(os.path.dirname(__file__), "dataset_v2")

NAME_PID_RE = re.compile(r"([A-Z][a-zA-Z.]+(?:\s+[A-Z][a-zA-Z.]+)*)\s*\((P\d{4})\)")
PHONE_RE = re.compile(r"\b\d{10}\b")
VEHICLE_RE = re.compile(r"\b[A-Z]{2}-\d{2}-[A-Z]{2}-\d{4}\b")
ACCOUNT_RE = re.compile(r"\bACC\d+\b")


def _extract_normalized_phones(text: str) -> List[str]:
    """Regex-finds phone-shaped substrings, then runs each through the
    real normalizer (validates digit count/prefix) instead of trusting
    the raw regex match verbatim."""
    return dedupe_preserve_order([p for p in (normalize_phone(m) for m in PHONE_RE.findall(text)) if p])


def _extract_normalized_vehicles(text: str) -> List[str]:
    return dedupe_preserve_order([v for v in (normalize_vehicle_plate(m) for m in VEHICLE_RE.findall(text)) if v])


def _path(*parts):
    return os.path.join(DATASET_DIR, *parts)


def _read_csv(path) -> List[dict]:
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _split_ids(value: str) -> List[str]:
    """dataset_v2 convention: multi-value ID fields are ';'-separated."""
    if not value:
        return []
    return [v.strip() for v in value.split(";") if v.strip()]


# ---------------------------------------------------------------------
# STEP 1: BUILD A GLOBAL PERSON MASTER (person_id -> best-known identity)
# This is the "seed" layer, equivalent to the old criminal_history.csv
# seeding step, just enriched with names discovered anywhere else in the
# dataset via regex (standing in for real NER on the FIR/Surveillance
# free text, exactly like the honesty note in the original data_loader.py).
# ---------------------------------------------------------------------

def build_person_master() -> Dict[str, Person]:
    master: Dict[str, Person] = {}

    def get_or_create(pid: str) -> Person:
        if pid not in master:
            master[pid] = Person(person_id=pid, name=f"Unknown Person ({pid})")
        return master[pid]

    # ---- Criminal history: highest-confidence seed data ----
    for row in _read_csv(_path("criminal_history", "Criminal_History.csv")):
        pid = row["Person_ID"]
        p = get_or_create(pid)
        p.name = row["Full_Name"] or p.name
        if row.get("Alias"):
            for alias in row["Alias"].split(";"):
                alias = alias.strip()
                if alias and alias != p.name and alias not in p.aliases:
                    p.aliases.append(alias)
        seed_phone = normalize_phone(row.get("Phone_Number", ""))
        if seed_phone and seed_phone not in p.phone_numbers:
            p.phone_numbers.append(seed_phone)
        if row.get("Address") and row["Address"] not in p.addresses:
            p.addresses.append(clean_text(row["Address"]))
        if row.get("Previous_Case_ID") and row["Previous_Case_ID"] not in p.source_records:
            p.source_records.append(row["Previous_Case_ID"])

    # ---- Discover names for everyone else from FIR + Surveillance text ----
    # (This is the "as if NER already ran" simplification, same honesty
    # note as the original data_loader.py -- only this function needs to
    # change if real spaCy NER is swapped in later. Text is run through
    # the PREPROCESSING stage -- clean_text() -- before any pattern
    # matching, same as every other ingestion path in this app.)
    for row in _read_csv(_path("fir", "FIR.csv")):
        for name, pid in NAME_PID_RE.findall(clean_text(row.get("Description", ""))):
            p = get_or_create(pid)
            if p.name.startswith("Unknown Person"):
                p.name = name
            elif name != p.name and name not in p.aliases:
                p.aliases.append(name)

    for row in _read_csv(_path("surveillance", "Surveillance_Reports.csv")):
        for name, pid in NAME_PID_RE.findall(clean_text(row.get("Observation", ""))):
            p = get_or_create(pid)
            if p.name.startswith("Unknown Person"):
                p.name = name
            elif name != p.name and name not in p.aliases:
                p.aliases.append(name)

    # ---- Make sure every Person_ID referenced ANYWHERE exists in master ----
    for row in _read_csv(_path("fir", "FIR.csv")):
        for pid in (
            _split_ids(row.get("Complainant_ID", ""))
            + _split_ids(row.get("Victim_ID", ""))
            + _split_ids(row.get("Accused_ID", ""))
            + _split_ids(row.get("Witness_ID", ""))
        ):
            get_or_create(pid)

    for row in _read_csv(_path("financial", "Financial_Transactions.csv")):
        for pid in _split_ids(row.get("Sender_Person_ID", "")) + _split_ids(row.get("Receiver_Person_ID", "")):
            get_or_create(pid)

    for row in _read_csv(_path("surveillance", "Surveillance_Reports.csv")):
        for pid in _split_ids(row.get("Subject_ID", "")) + _split_ids(row.get("Associated_Person_ID", "")):
            get_or_create(pid)

    for row in _read_csv(_path("vehicle", "Vehicle_Records.csv")):
        pid = row.get("Owner_Person_ID", "")
        if pid:
            p = get_or_create(pid)
            plate = normalize_vehicle_plate(row.get("Registration_Number", ""))
            if plate and plate not in p.vehicle_plates:
                p.vehicle_plates.append(plate)

    return master


# ---------------------------------------------------------------------
# STEP 2: LOCATION LOOKUP (Location_ID -> a friendly place name)
# Used purely to make CrimeRecord.location human-readable.
# ---------------------------------------------------------------------

def build_location_lookup() -> Dict[str, str]:
    lookup = {}
    for row in _read_csv(_path("location", "Location_Records.csv")):
        lookup[row["Location_ID"]] = f"{row.get('Location_Name','')}, {row.get('City','')}"
    return lookup


# ---------------------------------------------------------------------
# STEP 3: CASE INDEX -- one Case per Case_ID, derived from FIR.csv
# (dataset_v2 has no separate "cases" table; the FIR *is* the case record)
# ---------------------------------------------------------------------

def build_case_index() -> Dict[str, Case]:
    cases: Dict[str, Case] = {}
    for row in _read_csv(_path("fir", "FIR.csv")):
        cid = row["Case_ID"]
        cases[cid] = Case(
            case_id=cid,
            title=f"{row.get('Incident_Type','Case')} — {row.get('Police_Station','')}".strip(" —"),
            description=row.get("Description", ""),
            status=row.get("Case_Status", "Open"),
            police_station=row.get("Police_Station", ""),
            incident_type=row.get("Incident_Type", ""),
            created_at=row.get("FIR_Date", ""),
            source="dataset_v2",
        )
    return cases


# ---------------------------------------------------------------------
# STEP 4: PER-CASE RECORD LOADING
# Everything below pulls out ONLY the rows belonging to one Case_ID, and
# turns them into CrimeRecord objects -- exactly the shape
# entity_resolution.py and knowledge_graph.py already expect.
# ---------------------------------------------------------------------

class CaseSourceData:
    """Small cache so we don't re-read every CSV once per case (150 cases)."""

    def __init__(self):
        self.person_master = build_person_master()
        self.locations = build_location_lookup()
        self.fir_rows = _read_csv(_path("fir", "FIR.csv"))
        self.cdr_rows = _read_csv(_path("cdr", "CDR.csv"))
        self.financial_rows = _read_csv(_path("financial", "Financial_Transactions.csv"))
        self.surveillance_rows = _read_csv(_path("surveillance", "Surveillance_Reports.csv"))
        self.social_rows = _read_csv(_path("social_media", "Social_Media_Intelligence.csv"))
        self.vehicle_rows = _read_csv(_path("vehicle", "Vehicle_Records.csv"))

        self.fir_by_case: Dict[str, List[dict]] = {}
        self.cdr_by_case: Dict[str, List[dict]] = {}
        self.financial_by_case: Dict[str, List[dict]] = {}
        self.surveillance_by_case: Dict[str, List[dict]] = {}
        self.social_by_case: Dict[str, List[dict]] = {}
        self.vehicle_by_case: Dict[str, List[dict]] = {}

        for row in self.fir_rows:
            self.fir_by_case.setdefault(row["Case_ID"], []).append(row)
        for row in self.cdr_rows:
            self.cdr_by_case.setdefault(row["Case_ID"], []).append(row)
        for row in self.financial_rows:
            self.financial_by_case.setdefault(row["Case_ID"], []).append(row)
        for row in self.surveillance_rows:
            self.surveillance_by_case.setdefault(row["Case_ID"], []).append(row)
        for row in self.social_rows:
            self.social_by_case.setdefault(row["Case_ID"], []).append(row)
        for row in self.vehicle_rows:
            if row.get("Associated_Case_ID"):
                self.vehicle_by_case.setdefault(row["Associated_Case_ID"], []).append(row)

        self.all_case_ids = sorted(self.fir_by_case.keys())

    def case_metadata(self, case_id: str) -> Optional[Case]:
        rows = self.fir_by_case.get(case_id)
        if not rows:
            return None
        row = rows[0]
        return Case(
            case_id=case_id,
            title=f"{row.get('Incident_Type','Case')} — {row.get('Police_Station','')}".strip(" —"),
            description=row.get("Description", ""),
            status=row.get("Case_Status", "Open"),
            police_station=row.get("Police_Station", ""),
            incident_type=row.get("Incident_Type", ""),
            created_at=row.get("FIR_Date", ""),
            source="dataset_v2",
        )

    def name_for(self, pid: str) -> str:
        p = self.person_master.get(pid)
        return p.name if p else pid

    def relevant_person_ids(self, case_id: str) -> List[str]:
        """Every dataset Person_ID directly referenced by this case's rows."""
        ids = set()
        for row in self.fir_by_case.get(case_id, []):
            ids.update(_split_ids(row.get("Complainant_ID", "")))
            ids.update(_split_ids(row.get("Victim_ID", "")))
            ids.update(_split_ids(row.get("Accused_ID", "")))
            ids.update(_split_ids(row.get("Witness_ID", "")))
        for row in self.financial_by_case.get(case_id, []):
            ids.update(_split_ids(row.get("Sender_Person_ID", "")))
            ids.update(_split_ids(row.get("Receiver_Person_ID", "")))
        for row in self.surveillance_by_case.get(case_id, []):
            ids.update(_split_ids(row.get("Subject_ID", "")))
            ids.update(_split_ids(row.get("Associated_Person_ID", "")))
        for row in self.vehicle_by_case.get(case_id, []):
            if row.get("Owner_Person_ID"):
                ids.add(row["Owner_Person_ID"])
        return sorted(ids)

    def seed_people_for_case(self, case_id: str) -> List[Person]:
        """
        Deep-copies the relevant slice of the person master for this case.
        We copy (not share references) so each case's KnowledgeGraph /
        review process can mutate its own list without leaking state into
        other cases -- this is what keeps the per-case graphs ISOLATED
        even though the underlying identity comes from a shared master.
        """
        import copy
        people = []
        for pid in self.relevant_person_ids(case_id):
            master_p = self.person_master.get(pid)
            if master_p:
                people.append(copy.deepcopy(master_p))
        return people

    def find_person_id_by_phone(self, phone: str) -> Optional[str]:
        for pid, p in self.person_master.items():
            if phone in p.phone_numbers:
                return pid
        return None

    # ---- per-source CrimeRecord builders ----
    # NOTE: each builder returns (record, direct_links) where direct_links
    # is [(person_id, relationship), ...] for every person dataset_v2
    # already gives us an explicit ID for. Those get linked STRAIGHT into
    # the graph (no fuzzy matching needed -- the ID *is* the ground truth).
    # entity_resolution.py's fuzzy matching is reserved for sources that
    # give us NO id at all (social media usernames) -- see
    # build_social_media_records() below.

    def build_fir_records(self, case_id: str) -> List[Tuple[CrimeRecord, List[Tuple[str, str]]]]:
        out = []
        for row in self.fir_by_case.get(case_id, []):
            desc = clean_text(row.get("Description", ""))
            direct_links = []
            for pid in _split_ids(row.get("Complainant_ID", "")):
                direct_links.append((pid, "COMPLAINANT_IN"))
            for pid in _split_ids(row.get("Victim_ID", "")):
                direct_links.append((pid, "VICTIM_IN"))
            for pid in _split_ids(row.get("Accused_ID", "")):
                direct_links.append((pid, "ACCUSED_IN"))
            for pid in _split_ids(row.get("Witness_ID", "")):
                direct_links.append((pid, "WITNESS_IN"))

            record = CrimeRecord(
                record_id=row["FIR_ID"],
                source_type="FIR",
                date=row.get("FIR_Date", ""),
                raw_text=desc,
                mentioned_phones=_extract_normalized_phones(desc),
                mentioned_vehicles=_extract_normalized_vehicles(desc),
                location=self.locations.get(row.get("Incident_Location_ID", ""), row.get("Police_Station", "")),
            )
            out.append((record, direct_links))
        return out

    def build_financial_records(self, case_id: str) -> List[Tuple[CrimeRecord, List[Tuple[str, str]]]]:
        out = []
        for row in self.financial_by_case.get(case_id, []):
            sender_pid = row.get("Sender_Person_ID", "")
            receiver_pid = row.get("Receiver_Person_ID", "")
            sender = self.name_for(sender_pid)
            receiver = self.name_for(receiver_pid)
            text = clean_text(
                f"Transaction of Rs.{row.get('Amount')} from {sender} "
                f"(acct {row.get('Sender_Account_ID')}) to {receiver} "
                f"(acct {row.get('Receiver_Account_ID')}) via {row.get('Transaction_Type')}, "
                f"{row.get('Bank_Name')}. Status: {row.get('Transaction_Status')}."
            )
            direct_links = []
            if sender_pid:
                direct_links.append((sender_pid, "SENDER_IN"))
            if receiver_pid:
                direct_links.append((receiver_pid, "RECEIVER_IN"))
            record = CrimeRecord(
                record_id=row["Transaction_ID"],
                source_type="FINANCIAL",
                date=row.get("Transaction_Date", ""),
                raw_text=text,
                mentioned_vehicles=[],
                location=self.locations.get(row.get("Location_ID", "")),
            )
            out.append((record, direct_links))
        return out

    def build_surveillance_records(self, case_id: str) -> List[Tuple[CrimeRecord, List[Tuple[str, str]]]]:
        out = []
        for row in self.surveillance_by_case.get(case_id, []):
            note = clean_text(row.get("Observation", ""))
            direct_links = []
            for pid in _split_ids(row.get("Subject_ID", "")):
                direct_links.append((pid, "SUBJECT_OF"))
            for pid in _split_ids(row.get("Associated_Person_ID", "")):
                direct_links.append((pid, "OBSERVED_WITH"))
            record = CrimeRecord(
                record_id=row["Surveillance_ID"],
                source_type="SURVEILLANCE",
                date=row.get("Observation_Date", ""),
                raw_text=note,
                mentioned_vehicles=_extract_normalized_vehicles(note),
                location=self.locations.get(row.get("Location_ID", "")),
            )
            out.append((record, direct_links))
        return out

    def build_social_media_records(self, case_id: str) -> List[CrimeRecord]:
        """
        Social media is the noisiest source, deliberately: there is NO
        Person_ID field here at all, only a Username/Display_Name -- so
        these mentions genuinely have to go through entity_resolution.py's
        fuzzy matching, same as the original demo's "guna_09" story.
        """
        records = []
        for row in self.social_by_case.get(case_id, []):
            text = clean_text(row.get("Content_Text", ""))
            candidate_names = {clean_text(row.get("Username", "")), clean_text(row.get("Display_Name", ""))}
            candidate_names.discard("")
            records.append(CrimeRecord(
                record_id=row["Post_ID"],
                source_type="SOCIAL_MEDIA",
                date=row.get("Post_Date", ""),
                raw_text=f"[{row.get('Platform')}] {text}",
                mentioned_names=sorted(candidate_names),
                mentioned_phones=_extract_normalized_phones(text),
                location=self.locations.get(row.get("Location_ID", "")),
            ))
        return records

    def get_cdr_rows(self, case_id: str) -> List[dict]:
        return [
            {
                "cdr_id": row["CDR_ID"],
                "caller_number": row["Caller_Number"],
                "receiver_number": row["Receiver_Number"],
                "date": row.get("Call_Date", ""),
            }
            for row in self.cdr_by_case.get(case_id, [])
        ]
