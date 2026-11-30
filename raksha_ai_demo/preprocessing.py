"""
preprocessing.py
-----------------
The formal PREPROCESSING stage, sitting between raw ingestion and entity
extraction:

    ingestion -> [PREPROCESSING: clean + normalize] -> extraction -> ...

This applies to EVERY source of text/data in the app, uniformly:
  - the bulk `dataset_v2` CSVs read at startup (dataset_v2_loader.py)
  - a single free-text evidence item typed into "Add Evidence"
  - an uploaded file of any supported type (.txt, .pdf, .docx, .csv, .json)
    via file_ingest.py

Nothing downstream (entity_resolution.py, knowledge_graph.py, the regex
extraction in dataset_v2_loader.py) should ever see raw, un-cleaned text
or an un-normalized phone/vehicle/name -- it should always have already
passed through here first.

Every function here is a pure function (no I/O, no side effects) so it's
trivial to unit test and safe to call from any ingestion path.
"""

import re
import unicodedata
from typing import Dict, List, Optional

# India-format mobile numbers: 10 digits, optionally with a country code
# / separators in the raw text (we strip those before validating).
_PHONE_DIGITS_RE = re.compile(r"\d")
_VEHICLE_RE = re.compile(r"^[A-Z]{2}-\d{2}-[A-Z]{2}-\d{4}$")
_VEHICLE_LOOSE_RE = re.compile(r"[A-Za-z]{2}\s*-?\s*\d{2}\s*-?\s*[A-Za-z]{2}\s*-?\s*\d{4}")
_MULTI_WHITESPACE_RE = re.compile(r"[ \t\f\v]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

# Smart quotes / dashes that OCR'd PDFs and copy-pasted text commonly carry,
# normalized to their plain-ASCII equivalents so downstream regex matching
# (which assumes plain text) behaves consistently.
_CHAR_REPLACEMENTS = {
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
    "\u2013": "-", "\u2014": "-", "\u00a0": " ", "\ufeff": "",
}


def clean_text(raw: Optional[str]) -> str:
    """
    The core text-cleaning step every piece of free text goes through
    before entity extraction ever sees it:
      - Unicode-normalizes (NFKC) so visually-identical characters from
        different sources (typed vs. OCR'd vs. copy-pasted) compare equal.
      - Strips control characters and zero-width/invisible characters.
      - Normalizes smart quotes/dashes/non-breaking spaces to plain ASCII.
      - Collapses repeated whitespace and blank lines.
      - Trims leading/trailing whitespace.
    """
    if not raw:
        return ""
    text = unicodedata.normalize("NFKC", raw)
    for bad, good in _CHAR_REPLACEMENTS.items():
        text = text.replace(bad, good)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = _CONTROL_CHARS_RE.sub("", text)
    text = _MULTI_WHITESPACE_RE.sub(" ", text)
    text = _MULTI_NEWLINE_RE.sub("\n\n", text)
    text = "\n".join(line.strip() for line in text.split("\n"))
    return text.strip()


def normalize_name(raw: Optional[str]) -> str:
    """
    Cleans a person/entity name: trims stray punctuation and whitespace,
    collapses internal whitespace, and title-cases it EXCEPT for short
    all-caps tokens that look like initials ("J.", "R.K.") which stay as-is
    rather than becoming "J." -> "J." (no-op) or being mangled.
    """
    name = clean_text(raw)
    if not name:
        return ""
    name = name.strip(" \t\n\"'.,;:")
    if not name:
        return ""
    parts = name.split()
    fixed = []
    for part in parts:
        # keep initials like "J." or "R.K." unchanged; title-case real words
        if re.fullmatch(r"([A-Za-z]\.)+", part):
            fixed.append(part.upper())
        else:
            fixed.append(part[:1].upper() + part[1:].lower() if part else part)
    return " ".join(fixed)


def normalize_phone(raw: Optional[str]) -> Optional[str]:
    """
    Strips spaces/dashes/parentheses/country-code prefixes and returns a
    clean 10-digit Indian mobile number, or None if what's left doesn't
    look like a valid one (so callers can drop garbage instead of
    silently passing it downstream).
    """
    if not raw:
        return None
    digits = "".join(_PHONE_DIGITS_RE.findall(raw))
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if len(digits) == 10 and digits[0] in "6789":
        return digits
    return None


def normalize_vehicle_plate(raw: Optional[str]) -> Optional[str]:
    """
    Normalizes a vehicle registration to the canonical `TN-01-AB-1234`
    shape regardless of spacing/case/missing dashes in the source text.
    Returns None if it doesn't match the expected pattern even after
    cleanup.
    """
    if not raw:
        return None
    candidate = raw.strip().upper()
    if _VEHICLE_RE.match(candidate):
        return candidate
    compact = re.sub(r"[\s-]", "", candidate)
    if re.fullmatch(r"[A-Z]{2}\d{2}[A-Z]{2}\d{4}", compact):
        return f"{compact[0:2]}-{compact[2:4]}-{compact[4:6]}-{compact[6:10]}"
    return None


def extract_vehicle_plates(text: str) -> List[str]:
    """Finds every vehicle-plate-looking substring in free text and
    normalizes each one, dropping anything that doesn't clean up validly."""
    found = []
    for match in _VEHICLE_LOOSE_RE.findall(text or ""):
        normalized = normalize_vehicle_plate(match)
        if normalized:
            found.append(normalized)
    return dedupe_preserve_order(found)


def dedupe_preserve_order(items: List[str]) -> List[str]:
    """Removes duplicates (case-insensitive for strings) while keeping the
    first-seen order -- plain `set()` would scramble ordering, which
    matters for reproducible, explainable output."""
    seen = set()
    out = []
    for item in items:
        key = item.lower() if isinstance(item, str) else item
        if key not in seen and item:
            seen.add(key)
            out.append(item)
    return out


def clean_evidence_payload(evidence: Dict) -> Dict:
    """
    The single entry point every evidence item -- whether it's one of the
    150 dataset_v2 rows, a hand-typed "Add Evidence" submission, or text
    extracted from an uploaded file -- should be run through before it
    reaches entity extraction / entity_resolution.py.

    Cleans `text`, normalizes every name/phone/vehicle already present,
    and returns a fresh dict (never mutates the input) plus a short
    `_preprocessing_report` describing what changed, so the UI can show
    the officer exactly what was cleaned up instead of it happening
    invisibly.
    """
    cleaned = dict(evidence)
    report = []

    original_text = evidence.get("text", "") or ""
    cleaned_text = clean_text(original_text)
    if cleaned_text != original_text.strip():
        report.append("normalized whitespace/encoding in free text")
    cleaned["text"] = cleaned_text

    raw_names = evidence.get("mentioned_names") or []
    norm_names = dedupe_preserve_order([normalize_name(n) for n in raw_names if normalize_name(n)])
    if norm_names != raw_names:
        report.append(f"normalized {len(raw_names)} name(s) -> {len(norm_names)} clean, de-duplicated")
    cleaned["mentioned_names"] = norm_names

    raw_phones = evidence.get("mentioned_phones") or []
    norm_phones = dedupe_preserve_order([normalize_phone(p) for p in raw_phones if normalize_phone(p)])
    dropped_phones = len(raw_phones) - len(norm_phones)
    if dropped_phones > 0:
        report.append(f"dropped {dropped_phones} invalid/malformed phone number(s)")
    cleaned["mentioned_phones"] = norm_phones

    raw_vehicles = evidence.get("mentioned_vehicles") or []
    norm_vehicles = dedupe_preserve_order([normalize_vehicle_plate(v) for v in raw_vehicles if normalize_vehicle_plate(v)])
    dropped_vehicles = len(raw_vehicles) - len(norm_vehicles)
    if dropped_vehicles > 0:
        report.append(f"dropped {dropped_vehicles} invalid vehicle plate(s)")
    cleaned["mentioned_vehicles"] = norm_vehicles

    if evidence.get("caller_number"):
        cleaned["caller_number"] = normalize_phone(evidence["caller_number"]) or evidence["caller_number"]
    if evidence.get("receiver_number"):
        cleaned["receiver_number"] = normalize_phone(evidence["receiver_number"]) or evidence["receiver_number"]

    if evidence.get("location"):
        cleaned["location"] = clean_text(evidence["location"])

    cleaned["_preprocessing_report"] = report
    return cleaned
