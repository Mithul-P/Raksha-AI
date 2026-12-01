"""
seed_demo.py
------------
Optional demo seeding for the public deployment (DEMO_SEED_EVIDENCE=true).

The bundled dataset_v2 case files predate the system's own chain of custody,
so the integrity ledger starts empty. For a hosted demo that makes the
Evidence and Security pages look idle, so this adds a handful of typed
evidence entries through the SAME pipeline a real investigator would use
(add_evidence -> preprocessing -> extraction -> resolution -> ledger), then
logs a few chain-of-custody events against them.
"""

from evidence_ledger import ledger

SEED = [
    ("C0001", {"source_type": "CDR", "date": "2026-03-21",
               "text": "Call detail summary: 9154303911 placed 21 calls to Selvi Reddy between 1 and 20 March 2026, mostly after 22:00, routed through the KK Nagar tower.",
               "mentioned_names": ["Selvi Reddy"], "mentioned_phones": ["9154303911"]}),
    ("C0001", {"source_type": "SOCIAL_MEDIA", "date": "2026-03-24",
               "text": "[Telegram] Hostess jobs in Dubai, salary Rs.80,000, free visa. Contact Divya Kumar on WhatsApp.",
               "mentioned_names": ["Divya Kumar"]}),
    ("C0002", {"source_type": "FINANCIAL", "date": "2026-03-26",
               "text": "UPI transfer of Rs.45,000 from Farook Selvam to an account opened two weeks earlier at a Royapuram branch.",
               "mentioned_names": ["Farook Selvam"]}),
    ("C0003", {"source_type": "SURVEILLANCE", "date": "2026-03-28",
               "text": "CCTV at T Nagar bus terminus: vehicle TN09BX4417 stopped for 6 minutes; two women boarded with Divya Kumar.",
               "mentioned_names": ["Divya Kumar"], "mentioned_vehicles": ["TN09BX4417"]}),
]


def seed(store) -> int:
    added = []
    for case_id, ev in SEED:
        if case_id not in store.cases:
            continue
        try:
            added.append((case_id, store.add_evidence(case_id, ev)))
        except Exception as exc:  # seeding must never stop the API from starting
            print(f"[seed_demo] skipped {case_id}: {exc}")
    for case_id, ev in added[:2]:
        ledger.record_custody_event(ev["record_id"], case_id, ev.get("source_type", ""), "ACCESSED")
        ledger.record_custody_event(ev["record_id"], case_id, ev.get("source_type", ""), "ANALYZED")
    return len(added)
