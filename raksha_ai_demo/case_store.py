"""
case_store.py
--------------
The piece that makes "one isolated knowledge graph per case" real.

This module owns:
  - the in-memory registry of Case objects (dataset_v2 cases + any
    manually created via "Create New Case")
  - ONE separate `KnowledgeGraph` instance per case_id (never one giant
    shared graph)
  - re-running the ingestion -> extraction -> entity resolution -> graph
    pipeline for a single case (used both at startup and whenever new
    evidence is added to a case)
  - detecting CROSS-CASE links: places where two DIFFERENT cases' graphs
    turn out to share a person / phone / vehicle / bank account. These
    are stored as their own `CrossCaseLink` objects -- the two case
    graphs themselves are never merged.

Every function here reuses entity_resolution.py and knowledge_graph.py
UNCHANGED -- this file is purely orchestration, exactly the same
pattern the original data_loader.py used.
"""

import copy
from datetime import datetime
from typing import Dict, List, Optional

from models import Person, CrimeRecord, Case, CrossCaseLink, MatchCandidate
from knowledge_graph import KnowledgeGraph
from entity_resolution import resolve_name, decide_action
from dataset_v2_loader import CaseSourceData, ACCOUNT_RE, NAME_PID_RE, _extract_normalized_phones, _extract_normalized_vehicles
from preprocessing import clean_evidence_payload, normalize_name, dedupe_preserve_order
from evidence_ledger import ledger, sha256_bytes, sha256_text
import json as _json
from file_ingest import ingest_uploaded_file, UnsupportedFileType


def _absorb_record_identifiers(known_people: List[Person], person_id: str, record: CrimeRecord):
    """When a record auto-merges into an existing person, fold in any new
    phone numbers / vehicle plates it mentions -- this is what lets later
    evidence (and cross-case link detection) find that person by those
    identifiers too, not just by name."""
    person = next((p for p in known_people if p.person_id == person_id), None)
    if not person:
        return
    for phone in record.mentioned_phones:
        if phone not in person.phone_numbers:
            person.phone_numbers.append(phone)
    for plate in record.mentioned_vehicles:
        if plate not in person.vehicle_plates:
            person.vehicle_plates.append(plate)


def link_direct_id_records(records_with_links, known_people: List[Person], kg: KnowledgeGraph, source: CaseSourceData):
    """
    For sources where dataset_v2 already gives us an explicit Person_ID
    (FIR accused/victim/witness, financial sender/receiver, surveillance
    subject/associate), skip fuzzy entity_resolution entirely -- the ID
    already IS the resolved identity, ground truth, no guessing needed.
    We still add the record as a graph node and, if a referenced person
    wasn't part of this case's original seed list, pull them in from the
    global person master so the graph stays accurate.
    """
    for record, direct_links in records_with_links:
        kg.add_case(record)
        for pid, relationship in direct_links:
            if not any(p.person_id == pid for p in known_people):
                master_p = source.person_master.get(pid)
                if master_p:
                    person = copy.deepcopy(master_p)
                else:
                    person = Person(person_id=pid, name=f"Unknown Person ({pid})")
                known_people.append(person)
                kg.add_person(person)
            kg.link_person_to_case(pid, record.record_id, relationship=relationship)


def pool_and_resolve(records: List[CrimeRecord], known_people: List[Person], kg: KnowledgeGraph, id_prefix: str):
    """
    Same logic as the original data_loader.py's pool_and_resolve(), kept
    verbatim (entity_resolution.py is not touched) but parameterized with
    an `id_prefix` so newly-created person IDs can never collide between
    cases, since every case keeps its own known_people list.
    """
    review_queue = []

    for record in records:
        kg.add_case(record)

        for name in record.mentioned_names:
            match = resolve_name(name, record, known_people)
            action = decide_action(match)

            if action == "AUTO_MERGE":
                person_id = match.existing_person_id
                kg.link_person_to_case(person_id, record.record_id, relationship="MENTIONED_IN")
                _absorb_record_identifiers(known_people, person_id, record)

            elif action == "NEEDS_REVIEW":
                person_id = match.existing_person_id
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
                new_id = f"{id_prefix}{len(known_people) + 1:03d}"
                new_person = Person(
                    person_id=new_id, name=name, source_records=[record.record_id],
                    phone_numbers=list(record.mentioned_phones),
                    vehicle_plates=list(record.mentioned_vehicles),
                )
                known_people.append(new_person)
                kg.add_person(new_person)
                kg.link_person_to_case(new_id, record.record_id, relationship="MENTIONED_IN")

    return review_queue


def process_cdrs(cdr_rows: List[dict], known_people: List[Person], kg: KnowledgeGraph,
                  source: CaseSourceData, id_prefix: str):
    """
    Same intent as the original demo's process_cdrs(): resolve caller /
    receiver numbers to people, or create a placeholder identity for an
    unidentified number. Enhanced to also check the GLOBAL person master
    (not just this case's seed list) before giving up -- e.g. a shared
    "burner phone" used across a trafficking ring might belong to someone
    known from criminal history but not yet linked into this case.
    """
    def find_or_create_by_phone(phone_number: str) -> str:
        for p in known_people:
            if phone_number in p.phone_numbers:
                return p.person_id

        master_pid = source.find_person_id_by_phone(phone_number)
        if master_pid:
            master_person = copy.deepcopy(source.person_master[master_pid])
            known_people.append(master_person)
            kg.add_person(master_person)
            return master_pid

        new_id = f"{id_prefix}{len(known_people) + 1:03d}"
        placeholder = Person(person_id=new_id, name=f"Unknown ({phone_number})", phone_numbers=[phone_number])
        known_people.append(placeholder)
        kg.add_person(placeholder)
        return new_id

    for row in cdr_rows:
        caller_id = find_or_create_by_phone(row["caller_number"])
        receiver_id = find_or_create_by_phone(row["receiver_number"])
        kg.link_person_to_person(caller_id, receiver_id, relationship="CALLED", evidence_record_id=row["cdr_id"])


class CaseGraphStore:
    """
    The central registry: case metadata + one KnowledgeGraph per case +
    cross-case links. This is what demo_app.py talks to.
    """

    def __init__(self):
        self.source = CaseSourceData()
        self.cases: Dict[str, Case] = {}
        self.graphs: Dict[str, KnowledgeGraph] = {}
        self.known_people: Dict[str, List[Person]] = {}
        self.review_queues: Dict[str, list] = {}
        self.manual_evidence: Dict[str, List[dict]] = {}   # extra evidence added via "Add Evidence"
        self.cross_links: List[CrossCaseLink] = []
        self._next_manual_case_num = 1

        self._load_all_dataset_cases()
        self.recompute_cross_case_links()

    # ---------------- CASE LOAD / CREATE ----------------

    def _load_all_dataset_cases(self):
        for case_id in self.source.all_case_ids:
            self.cases[case_id] = self.source.case_metadata(case_id)
            self.rebuild_case(case_id)

    def list_cases(self) -> List[dict]:
        out = []
        for case_id, case in self.cases.items():
            g = self.graphs.get(case_id)
            out.append({
                **case.__dict__,
                "person_count": g.count_person_nodes() if g else 0,
                "record_count": g.count_case_nodes() if g else 0,
                "review_count": len(self.review_queues.get(case_id, [])),
            })
        out.sort(key=lambda c: c["case_id"])
        return out

    def get_case(self, case_id: str) -> Optional[Case]:
        return self.cases.get(case_id)

    def create_case(self, title: str, description: str = "", police_station: str = "",
                     incident_type: str = "", status: str = "Open") -> Case:
        case_id = f"CASE-{datetime.utcnow().strftime('%Y%m%d')}-{self._next_manual_case_num:03d}"
        self._next_manual_case_num += 1
        case = Case(
            case_id=case_id,
            title=title or f"New case {case_id}",
            description=description,
            status=status,
            police_station=police_station,
            incident_type=incident_type,
            created_at=datetime.utcnow().strftime("%Y-%m-%d"),
            source="manual",
        )
        self.cases[case_id] = case
        self.manual_evidence[case_id] = []
        self.rebuild_case(case_id)   # creates an empty graph automatically
        self.recompute_cross_case_links()
        return case

    # ---------------- EVIDENCE INGESTION ----------------

    def _canonical_evidence_hash(self, evidence: dict) -> str:
        """The SAME canonical hashing used at registration time (see
        add_evidence) -- factored out so verification can reproduce it
        exactly instead of the caller having to guess the hash input."""
        canonical = _json.dumps({
            "source_type": evidence.get("source_type"),
            "text": evidence.get("text"),
            "mentioned_names": evidence.get("mentioned_names"),
            "mentioned_phones": evidence.get("mentioned_phones"),
            "mentioned_vehicles": evidence.get("mentioned_vehicles"),
        }, sort_keys=True)
        return sha256_text(canonical)

    def verify_stored_evidence(self, case_id: str, evidence_id: str) -> dict:
        """
        Verifies a piece of TYPED evidence against the ledger by
        re-hashing what's CURRENTLY stored for it and comparing to what
        was registered at upload time -- this is the meaningful check
        for text-based evidence (protects against the stored record
        itself being altered after the fact). File-uploaded evidence is
        verified differently: by re-uploading the original file and
        comparing its bytes (see /evidence/{id}/verify-file), since that
        hash was of the raw file bytes, not this canonical JSON form.
        """
        for ev in self.manual_evidence.get(case_id, []):
            if ev.get("record_id") == evidence_id:
                current_hash = self._canonical_evidence_hash(ev)
                return ledger.verify_evidence(evidence_id, current_hash)
        return {"evidence_id": evidence_id, "status": "NOT_FOUND",
                "message": "No stored evidence with this ID in this case (it may be a dataset_v2 record, "
                           "or was registered via file upload -- use /evidence/{id}/verify-file for those)."}

    def add_evidence(self, case_id: str, evidence: dict, content_hash: str = None) -> dict:
        """
        Adds one new piece of evidence to an EXISTING case, then re-runs
        that case's pipeline only (never touches other cases' graphs),
        and refreshes cross-case links afterward since the new evidence
        might be exactly what reveals a connection to another case.

        Goes through the same PREPROCESSING stage (preprocessing.py) as
        every other ingestion path before anything is extracted or
        resolved:

            ingestion (this method) -> PREPROCESSING (clean_evidence_payload)
                                     -> extraction (auto-detect names/phones/vehicles
                                        from the now-CLEANED text)
                                     -> entity resolution -> graph

        Also registers a SHA-256 integrity record on the evidence ledger
        (evidence_ledger.py) -- `content_hash`, when provided by the
        caller, is the hash of the ORIGINAL UPLOADED FILE BYTES (per the
        blockchain guide's step 3: hash the exact file bytes, not a
        derived/re-encoded version); otherwise this hashes a canonical
        JSON form of the evidence content itself, so typed evidence gets
        the same tamper-evidence guarantee as an uploaded file.

        `evidence` shape (all optional except source_type/text):
          {
            "source_type": "FIR" | "CDR" | "FINANCIAL" | "SURVEILLANCE" | "SOCIAL_MEDIA" | "OTHER",
            "text": "free text description / notes / post content",
            "date": "2026-08-30",
            "mentioned_names": ["Name One", "Name Two"],   # optional, else auto-extracted
            "mentioned_phones": ["9876543210"],             # optional, else auto-extracted
            "mentioned_vehicles": ["TN-01-AB-1234"],        # optional, else auto-extracted
            "caller_number": "...", "receiver_number": "..."  # only for CDR
          }
        """
        if case_id not in self.cases:
            raise KeyError(f"Unknown case_id: {case_id}")

        # ---- PREPROCESSING: clean + normalize BEFORE any extraction ----
        evidence = clean_evidence_payload(evidence)

        self.manual_evidence.setdefault(case_id, [])
        record_num = len(self.manual_evidence[case_id]) + 1
        evidence.setdefault("record_id", f"{case_id}-EV{record_num:03d}")
        evidence.setdefault("date", datetime.utcnow().strftime("%Y-%m-%d"))

        # Auto-extraction only kicks in for whatever the officer DIDN'T
        # already provide -- and now runs against the cleaned text, same
        # as dataset_v2_loader.py does for the bulk dataset.
        text = evidence.get("text", "")
        if not evidence.get("mentioned_names"):
            # Falls back to the same "Name (P0001)" pattern-matching used
            # for the bulk dataset's FIR/Surveillance text -- catches
            # names in an uploaded document that already tags a known
            # dataset Person_ID, so the officer doesn't have to retype them.
            evidence["mentioned_names"] = dedupe_preserve_order(
                [normalize_name(name) for name, _pid in NAME_PID_RE.findall(text)]
            )
        if not evidence.get("mentioned_phones"):
            evidence["mentioned_phones"] = _extract_normalized_phones(text)
        if not evidence.get("mentioned_vehicles"):
            evidence["mentioned_vehicles"] = _extract_normalized_vehicles(text)

        # ---- BLOCKCHAIN-STYLE INTEGRITY LAYER: SHA-256 + hash chain ----
        if content_hash is None:
            content_hash = self._canonical_evidence_hash(evidence)
        ledger_block = ledger.register(
            evidence_id=evidence["record_id"], case_id=case_id,
            source_type=evidence.get("source_type", "OTHER"),
            content_hash=content_hash, action="UPLOADED",
        )
        evidence["sha256"] = content_hash
        evidence["ledger_block_index"] = ledger_block.index

        self.manual_evidence[case_id].append(evidence)
        self.rebuild_case(case_id)
        self.recompute_cross_case_links()
        return evidence

    def add_evidence_file(self, case_id: str, filename: str, content: bytes, source_type: str = "FIR") -> List[dict]:
        """
        Ingests an UPLOADED FILE of ANY type into an existing case.
        Supported formats (.txt/.pdf/.docx/.csv/.json/.xlsx) go through
        file_ingest.py for full text extraction and entity resolution.
        Any OTHER file type is still accepted -- it's hashed and
        registered on the integrity ledger for chain-of-custody purposes
        (per the blockchain guide, every uploaded file gets a SHA-256
        fingerprint regardless of type), it just won't have automatic
        entity extraction since there's no safe way to pull text out of
        an arbitrary binary format.

        The hash registered is always of the ORIGINAL FILE BYTES exactly
        as uploaded (guide step 3), computed once here and reused for
        every evidence item this file produces (a multi-row CSV/JSON
        upload can produce several evidence records that all share
        provenance to the same source file).
        """
        file_hash = sha256_bytes(content)
        added = []

        try:
            kind, payload = ingest_uploaded_file(filename, content)
        except UnsupportedFileType:
            # Unknown/unsupported format: still accept the file, still
            # hash + register it for integrity, just without text
            # extraction -- an investigator can add notes manually.
            added.append(self.add_evidence(case_id, {
                "source_type": source_type,
                "text": f"[Uploaded file '{filename}' registered for integrity tracking. "
                        f"This file type isn't supported for automatic text/entity extraction -- "
                        f"add investigator notes manually if needed.]",
            }, content_hash=file_hash))
            return added

        if kind == "text":
            added.append(self.add_evidence(case_id, {
                "source_type": source_type,
                "text": payload,
            }, content_hash=file_hash))
        else:  # kind == "rows": a CSV/JSON/XLSX file with one evidence item per row
            # Accepts common column-name variants so a CSV exported from
            # any of the dataset_v2-style sources maps onto the same
            # evidence shape without the officer needing to rename columns.
            text_keys = ("text", "description", "Description", "observation", "Observation", "content_text", "Content_Text", "notes", "Notes")
            names_keys = ("mentioned_names", "Mentioned_Names")
            for row in payload:
                text_value = next((row[k] for k in text_keys if row.get(k)), "")
                names_value = next((row[k] for k in names_keys if row.get(k)), [])
                if isinstance(names_value, str):
                    names_value = [n.strip() for n in names_value.split(";") if n.strip()]
                added.append(self.add_evidence(case_id, {
                    "source_type": row.get("source_type") or row.get("Source_Type") or source_type,
                    "text": text_value,
                    "date": row.get("date") or row.get("Date"),
                    "mentioned_names": names_value,
                }, content_hash=file_hash))
        return added

    # ---------------- PIPELINE (per case) ----------------

    def rebuild_case(self, case_id: str):
        """
        Rebuilds ONE case's knowledge graph from scratch: dataset_v2 rows
        for this case_id + any manually-added evidence for this case.
        This never reads or writes any OTHER case's graph -- that
        isolation is what satisfies "separate knowledge graph per case".
        """
        kg = KnowledgeGraph(case_id)
        known_people = self.source.seed_people_for_case(case_id)
        id_prefix = f"{case_id}-P"

        # seed people into the graph directly (mirrors criminal_history seeding)
        for p in known_people:
            kg.add_person(p)

        # ---- sources where dataset_v2 gives us explicit Person_IDs:
        # link directly, no fuzzy resolution needed (ground truth) ----
        direct_id_records = (
            self.source.build_fir_records(case_id)
            + self.source.build_financial_records(case_id)
            + self.source.build_surveillance_records(case_id)
        )
        link_direct_id_records(direct_id_records, known_people, kg, self.source)

        # ---- sources with NO person ID at all: genuinely need fuzzy
        # entity_resolution.py matching against known_people ----
        fuzzy_records = self.source.build_social_media_records(case_id)

        # ---- fold in manually-added evidence for this case ----
        for ev in self.manual_evidence.get(case_id, []):
            source_type = ev.get("source_type", "FIR")
            if source_type == "CDR":
                continue  # handled separately below
            fuzzy_records.append(CrimeRecord(
                record_id=ev["record_id"],
                source_type=source_type,
                date=ev.get("date", ""),
                raw_text=ev.get("text", ""),
                mentioned_names=ev.get("mentioned_names", []),
                mentioned_phones=ev.get("mentioned_phones", []),
                mentioned_vehicles=ev.get("mentioned_vehicles", []),
                location=ev.get("location"),
            ))

        review_queue = pool_and_resolve(fuzzy_records, known_people, kg, id_prefix)

        cdr_rows = self.source.get_cdr_rows(case_id)
        for ev in self.manual_evidence.get(case_id, []):
            if ev.get("source_type") == "CDR" and ev.get("caller_number") and ev.get("receiver_number"):
                cdr_rows.append({
                    "cdr_id": ev["record_id"],
                    "caller_number": ev["caller_number"],
                    "receiver_number": ev["receiver_number"],
                    "date": ev.get("date", ""),
                })
        process_cdrs(cdr_rows, known_people, kg, self.source, id_prefix)

        self.graphs[case_id] = kg
        self.known_people[case_id] = known_people
        self.review_queues[case_id] = review_queue

    # ---------------- CROSS-CASE LINK DETECTION ----------------

    def recompute_cross_case_links(self):
        """
        Scans every case's known_people list for identifiers (dataset
        Person_ID, phone numbers, vehicle plates) that show up in MORE
        THAN ONE case, and records that as an explicit CrossCaseLink.
        The two cases' graphs themselves are never touched/merged -- this
        is a separate, additional index the UI renders on top.
        """
        phone_index: Dict[str, set] = {}
        vehicle_index: Dict[str, set] = {}
        person_index: Dict[str, set] = {}   # dataset Person_ID -> set(case_id) (only "real" P#### ids)
        name_index: Dict[str, set] = {}     # normalized name -> set(case_id), weaker signal

        person_name: Dict[str, str] = {}

        for case_id, people in self.known_people.items():
            for p in people:
                person_name[p.person_id] = p.name
                if p.person_id.startswith("P") and p.person_id[1:].isdigit():
                    person_index.setdefault(p.person_id, set()).add(case_id)
                for phone in p.phone_numbers:
                    phone_index.setdefault(phone, set()).add(case_id)
                for plate in p.vehicle_plates:
                    vehicle_index.setdefault(plate, set()).add(case_id)
                norm = p.name.strip().lower()
                if norm and not norm.startswith("unknown"):
                    name_index.setdefault(norm, set()).add((case_id, p.person_id))

        links: List[CrossCaseLink] = []
        now = datetime.utcnow().isoformat()

        def add_link(case_a, case_b, link_type, shared_value, person_ids=None, confidence=1.0):
            if case_a == case_b:
                return
            a, b = sorted([case_a, case_b])
            links.append(CrossCaseLink(
                case_a=a, case_b=b, link_type=link_type, shared_value=shared_value,
                person_ids=person_ids or [], confidence=confidence, detected_at=now,
            ))

        for pid, case_ids in person_index.items():
            if len(case_ids) > 1:
                case_list = sorted(case_ids)
                for i in range(len(case_list)):
                    for j in range(i + 1, len(case_list)):
                        add_link(case_list[i], case_list[j], "SHARED_PERSON",
                                  f"{person_name.get(pid, pid)} ({pid})", person_ids=[pid], confidence=1.0)

        for phone, case_ids in phone_index.items():
            if len(case_ids) > 1:
                case_list = sorted(case_ids)
                for i in range(len(case_list)):
                    for j in range(i + 1, len(case_list)):
                        add_link(case_list[i], case_list[j], "SHARED_PHONE", phone, confidence=0.95)

        for plate, case_ids in vehicle_index.items():
            if len(case_ids) > 1:
                case_list = sorted(case_ids)
                for i in range(len(case_list)):
                    for j in range(i + 1, len(case_list)):
                        add_link(case_list[i], case_list[j], "SHARED_VEHICLE", plate, confidence=0.9)

        # weaker signal: same (non-placeholder) name appears in two cases
        # under DIFFERENT dataset person ids -- flagged at lower confidence
        # since two different real people can share a name.
        for name, entries in name_index.items():
            case_ids = {c for c, _pid in entries}
            if len(case_ids) > 1:
                case_list = sorted(case_ids)
                pids = sorted({pid for _c, pid in entries})
                if len(pids) > 1:  # different underlying ids -> genuinely worth flagging, lower confidence
                    for i in range(len(case_list)):
                        for j in range(i + 1, len(case_list)):
                            add_link(case_list[i], case_list[j], "SHARED_NAME", name.title(),
                                      person_ids=pids, confidence=0.5)

        # de-duplicate (same case pair + link_type + shared_value)
        seen = set()
        deduped = []
        for link in links:
            key = (link.case_a, link.case_b, link.link_type, link.shared_value)
            if key not in seen:
                seen.add(key)
                deduped.append(link)

        self.cross_links = deduped

    def links_for_case(self, case_id: str) -> List[CrossCaseLink]:
        return [l for l in self.cross_links if l.case_a == case_id or l.case_b == case_id]
