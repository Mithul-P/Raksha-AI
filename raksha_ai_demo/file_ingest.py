"""
file_ingest.py
---------------
Turns an UPLOADED FILE of any supported type into plain text (or, for
CSV/JSON, a list of row-dicts), so it can flow through the exact same
preprocessing -> extraction -> entity resolution -> graph pipeline as
every other evidence source in this app.

    upload (any format) -> [THIS FILE: extract raw content]
                         -> [preprocessing.py: clean + normalize]
                         -> [dataset_v2_loader.py-style regex extraction]
                         -> entity_resolution.py -> knowledge_graph.py

Supported: .txt, .pdf, .docx, .csv, .json — the same formats dataset_v2
itself ships FIR/surveillance records in, so an officer uploading a new
scanned FIR or a CDR export goes through an identical path to the bundled
dataset, not a special case.
"""

import csv
import io
import json
from typing import Any, Dict, List, Tuple

from preprocessing import clean_text

SUPPORTED_EXTENSIONS = {"txt", "pdf", "docx", "csv", "json", "xlsx"}


class UnsupportedFileType(Exception):
    pass


def _extension(filename: str) -> str:
    return filename.rsplit(".", 1)[-1].lower() if "." in filename else ""


def extract_text_from_txt(content: bytes) -> str:
    """Plain text files: decode leniently (never crash on a stray byte from
    a badly-saved file -- replace it and keep going)."""
    return clean_text(content.decode("utf-8", errors="replace"))


def extract_text_from_pdf(content: bytes) -> str:
    """
    Pulls text out of a PDF (e.g. a scanned/exported FIR, financial
    statement, or surveillance report PDF like the ones dataset_v2 ships
    as samples). Page text is joined with blank lines; cleaned afterward.
    NOTE: this extracts text that's already selectable/embedded in the
    PDF -- a purely scanned image PDF with no text layer would need OCR,
    which is out of scope here (documented, not silently pretended to work).
    """
    import pdfplumber
    pages_text = []
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text() or ""
            if page_text.strip():
                pages_text.append(page_text)
    return clean_text("\n\n".join(pages_text))


def extract_text_from_docx(content: bytes) -> str:
    """Pulls paragraph + table text out of a Word document."""
    import docx
    document = docx.Document(io.BytesIO(content))
    parts = [p.text for p in document.paragraphs if p.text.strip()]
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)
    return clean_text("\n".join(parts))


def extract_rows_from_csv(content: bytes) -> List[Dict[str, str]]:
    """
    Returns a list of row-dicts (one per CSV row), text field cleaned.
    Column names are preserved as-is -- the caller decides how to map
    them onto evidence fields (mirrors how dataset_v2_loader.py already
    reads FIR.csv / CDR.csv / etc. by column name).
    """
    text = content.decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    rows = []
    for row in reader:
        rows.append({k: clean_text(v) if isinstance(v, str) else v for k, v in row.items()})
    return rows


def extract_rows_from_json(content: bytes) -> List[Dict[str, Any]]:
    """
    Accepts either a single JSON object (treated as one row) or a JSON
    array of objects (one per row) -- same flexibility as dataset_v2's
    social_media JSON exports.
    """
    text = content.decode("utf-8", errors="replace")
    data = json.loads(text)
    rows = data if isinstance(data, list) else [data]
    cleaned_rows = []
    for row in rows:
        if isinstance(row, dict):
            cleaned_rows.append({k: clean_text(v) if isinstance(v, str) else v for k, v in row.items()})
        else:
            cleaned_rows.append(row)
    return cleaned_rows


def extract_rows_from_xlsx(content: bytes) -> List[Dict[str, Any]]:
    """
    Reads the first sheet of an Excel workbook (matching the .xlsx
    exports dataset_v2 itself ships, e.g. FIR.xlsx, CDR.xlsx) using the
    first row as column headers -- same row-dict shape as CSV/JSON, so
    it flows through the identical evidence-mapping logic in
    case_store.add_evidence_file().
    """
    from openpyxl import load_workbook
    workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    sheet = workbook.active
    rows_iter = sheet.iter_rows(values_only=True)
    try:
        headers = [str(h) if h is not None else f"col_{i}" for i, h in enumerate(next(rows_iter))]
    except StopIteration:
        return []
    rows = []
    for row in rows_iter:
        row_dict = {}
        for header, value in zip(headers, row):
            row_dict[header] = clean_text(str(value)) if isinstance(value, str) else value
        rows.append(row_dict)
    return rows


def ingest_uploaded_file(filename: str, content: bytes) -> Tuple[str, Any]:
    """
    The single entry point for ANY uploaded file. Returns (kind, payload):
      - kind="text", payload=str            for .txt / .pdf / .docx
      - kind="rows", payload=List[Dict]      for .csv / .json

    Raises UnsupportedFileType for anything else, with a clear message --
    never silently mis-parses a file type it doesn't actually support.
    """
    ext = _extension(filename)
    if ext not in SUPPORTED_EXTENSIONS:
        raise UnsupportedFileType(
            f"'.{ext}' is not supported. Supported types: {', '.join(sorted(SUPPORTED_EXTENSIONS))}"
        )

    if ext == "txt":
        return "text", extract_text_from_txt(content)
    if ext == "pdf":
        return "text", extract_text_from_pdf(content)
    if ext == "docx":
        return "text", extract_text_from_docx(content)
    if ext == "csv":
        return "rows", extract_rows_from_csv(content)
    if ext == "json":
        return "rows", extract_rows_from_json(content)
    if ext == "xlsx":
        return "rows", extract_rows_from_xlsx(content)

    raise UnsupportedFileType(f"'.{ext}' has no handler implemented")
