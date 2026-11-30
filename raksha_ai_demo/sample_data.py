"""
sample_data.py
---------------
Simulates data that ALREADY EXISTS in the system from past cases —
i.e., what your database would contain before today's new crime happens.

Person 1 (data owner) would normally build this from real CSV files;
this hardcoded version lets everyone else test their code TODAY without
waiting for the full ingestion pipeline to be finished.
"""

from models import Person, CrimeRecord
from knowledge_graph import KnowledgeGraph


def build_sample_graph() -> KnowledgeGraph:
    kg = KnowledgeGraph()

    # ---- Existing known people (already resolved from past uploads) ----
    p1 = Person(
        person_id="P001",
        name="Jitesh Sharma",
        aliases=["Bunty", "J. Sharma"],
        phone_numbers=["9876543210"],
        vehicle_plates=["TN09AB1234"],
        source_records=["FIR_010"],
    )
    p2 = Person(
        person_id="P002",
        name="Ramesh Iyer",
        phone_numbers=["9123456780"],
        source_records=["FIR_010"],
    )
    p3 = Person(
        person_id="P003",
        name="Karthik Raja",
        phone_numbers=["9988776655"],
        source_records=["FIR_045", "FIN_022"],
    )

    for p in [p1, p2, p3]:
        kg.add_person(p)

    # ---- Existing past cases ----
    fir_010 = CrimeRecord(
        record_id="FIR_010",
        source_type="FIR",
        date="2025-11-02",
        raw_text="Ramesh Iyer reported being threatened by Bunty over a loan.",
    )
    fir_045 = CrimeRecord(
        record_id="FIR_045",
        source_type="FIR",
        date="2026-01-15",
        raw_text="Karthik Raja named as accused in a vehicle theft case.",
    )
    fin_022 = CrimeRecord(
        record_id="FIN_022",
        source_type="FINANCIAL",
        date="2026-02-20",
        raw_text="Suspicious transaction of Rs. 2,00,000 linked to Karthik Raja's account.",
    )

    for c in [fir_010, fir_045, fin_022]:
        kg.add_case(c)

    # ---- Existing relationships discovered from past processing ----
    kg.link_person_to_case("P001", "FIR_010", relationship="ACCUSED_IN")
    kg.link_person_to_case("P002", "FIR_010", relationship="COMPLAINANT_IN")
    kg.link_person_to_case("P003", "FIR_045", relationship="ACCUSED_IN")
    kg.link_person_to_case("P003", "FIN_022", relationship="SUBJECT_OF")

    # A CDR previously showed P001 (Jitesh/Bunty) called P003 (Karthik) —
    # this is the KEY hidden link: two "separate" cases share a connection.
    kg.link_person_to_person("P001", "P003", relationship="CALLED", evidence_record_id="CDR_501")

    return kg, [p1, p2, p3]
