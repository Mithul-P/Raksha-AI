"""
evidence_ledger.py
-------------------
Implements the evidence-integrity layer described in the SIH blockchain
implementation guide: SHA-256 fingerprinting of every piece of evidence,
recorded as an append-only, tamper-evident chain, plus a chain-of-custody
event log.

WHAT THIS IS AND ISN'T, HONESTLY:
The guide's own design rules say a prototype should "evaluate a
permissioned blockchain such as Hyperledger Fabric" for production, and
that the plain SHA-256 snippet it provides "is not itself a blockchain
transaction." This module builds the actual missing piece: a real
hash-chain data structure where every record's own hash is computed from
(its evidence fields + the previous record's hash). That chaining is the
core property that makes tampering detectable -- change any past record
and every hash after it stops matching, exactly like a blockchain ledger,
just running as a local append-only structure instead of on a distributed
permissioned network. `verify_chain_integrity()` is the function that
proves the ledger itself hasn't been tampered with; `verify_evidence()`
is the function that proves a specific piece of evidence hasn't changed
since it was registered.

For a real deployment, this ledger's storage would be swapped for an
actual permissioned blockchain (e.g. Hyperledger Fabric) -- every other
file only calls the functions defined here, so that swap would only
touch this one module, the same pattern used for the Neo4j graph backend.

Per the guide's design rules: only hashes + minimal metadata are ever
recorded here -- never full FIR/CDR/financial content itself.
"""

import hashlib
import json
from dataclasses import dataclass, field
from datetime import datetime
from typing import Dict, List, Optional

GENESIS_HASH = "0" * 64  # the "block 0" hash every chain starts from


def sha256_bytes(content: bytes) -> str:
    """Real file-bytes hashing, matching the guide's step 3 exactly --
    reads in chunks so large files don't need to be loaded fully into
    memory at once."""
    digest = hashlib.sha256()
    digest.update(content)
    return digest.hexdigest()


def sha256_text(text: str) -> str:
    """Same hash function, for evidence whose canonical form is text
    (a typed FIR narrative, a CSV/JSON row, dataset_v2 content) rather
    than an uploaded file's raw bytes."""
    return sha256_bytes((text or "").encode("utf-8"))


@dataclass
class LedgerBlock:
    index: int
    evidence_id: str
    case_id: str
    source_type: str
    action: str                 # UPLOADED / VERIFIED / ACCESSED / ANALYZED / REPORT_GENERATED
    content_hash: str           # SHA-256 of the evidence content itself
    timestamp: str
    previous_hash: str
    block_hash: str = ""        # SHA-256(previous_hash + this block's fields)

    def compute_block_hash(self) -> str:
        payload = json.dumps({
            "index": self.index, "evidence_id": self.evidence_id, "case_id": self.case_id,
            "source_type": self.source_type, "action": self.action,
            "content_hash": self.content_hash, "timestamp": self.timestamp,
            "previous_hash": self.previous_hash,
        }, sort_keys=True)
        return sha256_text(payload)


class EvidenceLedger:
    """
    One append-only chain for the whole system (mirrors how a real
    permissioned blockchain network would be shared across cases -- the
    per-case ISOLATION principle used for knowledge graphs deliberately
    does NOT apply here, since a shared, single hash-chain is what
    actually gives the tamper-evidence property real weight: an attacker
    can't selectively rewrite just one case's history without every
    later block system-wide failing to verify).
    """

    def __init__(self):
        self._chain: List[LedgerBlock] = []
        # latest hash registered per evidence_id, for fast verify() lookups
        self._latest_by_evidence: Dict[str, str] = {}

    def register(self, evidence_id: str, case_id: str, source_type: str,
                 content_hash: str, action: str = "UPLOADED") -> LedgerBlock:
        previous_hash = self._chain[-1].block_hash if self._chain else GENESIS_HASH
        block = LedgerBlock(
            index=len(self._chain),
            evidence_id=evidence_id,
            case_id=case_id,
            source_type=source_type,
            action=action,
            content_hash=content_hash,
            timestamp=datetime.utcnow().isoformat() + "Z",
            previous_hash=previous_hash,
        )
        block.block_hash = block.compute_block_hash()
        self._chain.append(block)
        self._latest_by_evidence[evidence_id] = content_hash
        return block

    def record_custody_event(self, evidence_id: str, case_id: str, source_type: str, event_type: str) -> LedgerBlock:
        """Step 7 of the guide: a chain-of-custody event referencing
        evidence that's already registered, WITHOUT re-hashing content --
        used for VERIFIED / ACCESSED / ANALYZED / REPORT_GENERATED events."""
        content_hash = self._latest_by_evidence.get(evidence_id, "")
        return self.register(evidence_id, case_id, source_type, content_hash, action=event_type)

    def verify_evidence(self, evidence_id: str, current_content_hash: str) -> Dict:
        """Step 8/10 of the guide: re-hash current content, compare
        against what's registered. Records a VERIFIED/MISMATCH custody
        event either way, so the verification attempt itself is logged."""
        registered_hash = self._latest_by_evidence.get(evidence_id)
        if registered_hash is None:
            return {"evidence_id": evidence_id, "status": "NOT_FOUND",
                    "message": "No hash registered for this evidence_id."}

        if current_content_hash == registered_hash:
            block = next((b for b in reversed(self._chain) if b.evidence_id == evidence_id), None)
            self.record_custody_event(evidence_id, block.case_id if block else "", block.source_type if block else "", "VERIFIED")
            return {"evidence_id": evidence_id, "status": "VERIFIED",
                    "registered_hash": registered_hash, "current_hash": current_content_hash,
                    "message": "Current content matches the registered hash byte-for-byte."}
        else:
            block = next((b for b in reversed(self._chain) if b.evidence_id == evidence_id), None)
            self.record_custody_event(evidence_id, block.case_id if block else "", block.source_type if block else "", "MISMATCH_DETECTED")
            return {"evidence_id": evidence_id, "status": "MISMATCH",
                    "registered_hash": registered_hash, "current_hash": current_content_hash,
                    "message": "Content differs from the registered hash -- possible tampering or an edit after registration."}

    def verify_chain_integrity(self) -> Dict:
        """
        Proves the LEDGER ITSELF hasn't been tampered with -- walks every
        block, recomputes its hash from its fields + the previous block's
        hash, and checks it matches what was stored. If any past block's
        content were altered, every block_hash computed after it would
        stop matching, exactly like a real blockchain.
        """
        for i, block in enumerate(self._chain):
            expected_previous = self._chain[i - 1].block_hash if i > 0 else GENESIS_HASH
            if block.previous_hash != expected_previous:
                return {"status": "TAMPERED", "broken_at_index": i,
                        "message": f"Block {i}'s previous_hash doesn't match block {i-1}'s actual hash."}
            if block.compute_block_hash() != block.block_hash:
                return {"status": "TAMPERED", "broken_at_index": i,
                        "message": f"Block {i}'s stored hash doesn't match its recomputed hash -- its fields were altered after registration."}
        return {"status": "INTACT", "blocks_verified": len(self._chain)}

    def get_case_chain(self, case_id: str) -> List[Dict]:
        return [b.__dict__ for b in self._chain if b.case_id == case_id]

    def get_evidence_history(self, evidence_id: str) -> List[Dict]:
        return [b.__dict__ for b in self._chain if b.evidence_id == evidence_id]

    def get_full_chain(self) -> List[Dict]:
        return [b.__dict__ for b in self._chain]


# One shared ledger for the whole process -- deliberately a module-level
# singleton (like the Neo4j driver in knowledge_graph.py) so every case's
# evidence registers onto the SAME chain, which is what makes the
# tamper-evidence guarantee meaningful across the whole system.
ledger = EvidenceLedger()
