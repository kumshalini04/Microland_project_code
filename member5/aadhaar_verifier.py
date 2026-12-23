"""Local-only Aadhaar document number matching service for FestFlow Phase 3.

IMPORTANT DISCLAIMER:
This module performs local document number matching (comparing a manually entered
12-digit number against digits extracted locally from an uploaded file).
It is NOT official UIDAI Aadhaar identity authentication.

Privacy & Security:
- Runs 100% locally. Never sends documents or numbers to Gemini or external APIs.
- Processes uploads inside a temporary directory deleted immediately after use.
- Never stores, logs, or returns full 12-digit Aadhaar numbers.
- Returns masked numbers only (XXXX-XXXX-1234).
"""

from __future__ import annotations

import hmac
import logging
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Any

logger = logging.getLogger("festflow.aadhaar")

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

# Matches a complete standalone 12-digit number (plain or grouped 4-4-4).
# Negative lookbehind/lookahead prevent accidentally slicing 13+ digit numbers.
AADHAAR_CANDIDATE_PATTERN = re.compile(r"(?<!\d)(?:\d{12}|\d{4}[\s-]\d{4}[\s-]\d{4})(?!\d)")

WINDOWS_TESSERACT_PATHS = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


class AadhaarVerificationError(Exception):
    """Safe error raised for invalid, unreadable, mismatched, or ambiguous checks."""

    def __init__(self, message: str, code: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


def find_tesseract_executable() -> str | None:
    """Locate local Tesseract-OCR executable on PATH or standard Windows paths."""
    found = shutil.which("tesseract")
    if found:
        return found

    local_app_data = os.getenv("LOCALAPPDATA", "")
    candidates = list(WINDOWS_TESSERACT_PATHS)
    if local_app_data:
        candidates.append(str(Path(local_app_data) / "Programs" / "Tesseract-OCR" / "tesseract.exe"))

    for path in candidates:
        if Path(path).is_file():
            return path
    return None


def get_ocr_capabilities() -> dict[str, Any]:
    """Report which local PDF/OCR engines are currently available."""
    tesseract_path = find_tesseract_executable()
    try:
        import pypdf  # noqa: F401
        pdf_text_ok = True
    except ImportError:
        pdf_text_ok = False

    try:
        import pytesseract  # noqa: F401
        pytesseract_ok = True
    except ImportError:
        pytesseract_ok = False

    try:
        import pypdfium2  # noqa: F401
        pdf_render_ok = True
    except ImportError:
        pdf_render_ok = False

    try:
        from PIL import Image  # noqa: F401
        pillow_ok = True
    except ImportError:
        pillow_ok = False

    return {
        "pdf_text_extraction": pdf_text_ok,
        "image_validation": pillow_ok,
        "tesseract_python_wrapper": pytesseract_ok,
        "tesseract_binary_installed": tesseract_path is not None,
        "scanned_pdf_render": pdf_render_ok,
        "image_ocr_ready": bool(tesseract_path and pytesseract_ok and pillow_ok),
    }


def normalize_aadhaar_input(raw_value: Any) -> str:
    """Remove spaces/hyphens and verify the manual input is exactly 12 ASCII digits."""
    if not isinstance(raw_value, str):
        raise AadhaarVerificationError(
            "Please enter a 12-digit Aadhaar number.",
            code="INVALID_AADHAAR_NUMBER",
            status_code=400,
        )

    cleaned = re.sub(r"[\s-]+", "", raw_value.strip())
    if not cleaned:
        raise AadhaarVerificationError(
            "Please enter the 12-digit Aadhaar number manually.",
            code="INVALID_AADHAAR_NUMBER",
            status_code=400,
        )

    if not re.fullmatch(r"\d{12}", cleaned):
        raise AadhaarVerificationError(
            "Aadhaar number must contain exactly 12 digits (spaces allowed, e.g. 1234 5678 9012). Do not enter masked digits.",
            code="INVALID_AADHAAR_NUMBER",
            status_code=400,
        )

    return cleaned


def mask_aadhaar(digits: str) -> str:
    """Return a privacy-safe masked string showing only the last 4 digits."""
    if len(digits) != 12 or not digits.isdigit():
        return "XXXX-XXXX-XXXX"
    return f"XXXX-XXXX-{digits[-4:]}"


def extract_aadhaar_candidates(text: str) -> list[str]:
    """Find unique complete 12-digit numbers inside extracted text."""
    if not text:
        return []

    seen: dict[str, None] = {}
    for match in AADHAAR_CANDIDATE_PATTERN.findall(text):
        digits = re.sub(r"[\s-]+", "", match)
        if re.fullmatch(r"\d{12}", digits):
            seen[digits] = None
    return list(seen.keys())


def _run_tesseract_on_image(image_path_or_obj: Any) -> str:
    tesseract_cmd = find_tesseract_executable()
    if not tesseract_cmd:
        raise AadhaarVerificationError(
            "Local Tesseract-OCR is not installed on this computer yet. "
            "Digital PDFs work now; for JPG/PNG or scanned PDFs install Tesseract on Windows with: "
            "winget install --id UB-Mannheim.TesseractOCR -e",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        )

    try:
        import pytesseract
        from PIL import Image, ImageOps
    except ImportError as exc:
        raise AadhaarVerificationError(
            "Required local OCR Python packages (pytesseract, pillow) are missing.",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        ) from exc

    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    try:
        if isinstance(image_path_or_obj, (str, Path)):
            with Image.open(image_path_or_obj) as img:
                prepared = ImageOps.autocontrast(ImageOps.grayscale(img.convert("RGB")))
                return pytesseract.image_to_string(prepared, config="--psm 6") or ""
        prepared = ImageOps.autocontrast(ImageOps.grayscale(image_path_or_obj.convert("RGB")))
        return pytesseract.image_to_string(prepared, config="--psm 6") or ""
    except Exception as exc:
        logger.warning("Local image OCR failed: %s", exc.__class__.__name__)
        raise AadhaarVerificationError(
            "Could not read text from the uploaded image. Please upload a clearer, well-lit image.",
            code="UNREADABLE_DOCUMENT",
            status_code=422,
        ) from exc


def _extract_text_from_pdf(pdf_path: Path) -> tuple[str, str]:
    """Extract text from a digital PDF, falling back to local OCR for scanned PDFs."""
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise AadhaarVerificationError(
            "PDF extraction library (pypdf) is not installed.",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        ) from exc

    try:
        reader = PdfReader(str(pdf_path))
        if reader.is_encrypted:
            raise AadhaarVerificationError(
                "Password-protected PDFs cannot be verified. Please upload an unlocked copy.",
                code="UNREADABLE_DOCUMENT",
                status_code=422,
            )
        pages_text = [page.extract_text() or "" for page in reader.pages[:5]]
        extracted = "\n".join(pages_text).strip()
    except AadhaarVerificationError:
        raise
    except Exception as exc:
        logger.warning("PDF parsing failed: %s", exc.__class__.__name__)
        raise AadhaarVerificationError(
            "Could not read the uploaded PDF file. Please ensure it is a valid, uncorrupted PDF.",
            code="UNREADABLE_DOCUMENT",
            status_code=422,
        ) from exc

    # Use embedded PDF text whenever it already yields a 12-digit candidate.
    if extract_aadhaar_candidates(extracted):
        return extracted, "pdf_text"

    # Otherwise treat as scanned PDF and attempt local page rendering + OCR.
    try:
        import pypdfium2 as pdfium
    except ImportError:
        if extracted:
            return extracted, "pdf_text"
        raise AadhaarVerificationError(
            "This PDF appears to be scanned (no selectable text), and local PDF rendering (pypdfium2) is not installed.",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        )

    if not find_tesseract_executable():
        if extracted:
            return extracted, "pdf_text"
        raise AadhaarVerificationError(
            "This PDF appears to be scanned (no selectable text). Install Tesseract-OCR on Windows with: "
            "winget install --id UB-Mannheim.TesseractOCR -e",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        )

    ocr_chunks: list[str] = []
    try:
        doc = pdfium.PdfDocument(str(pdf_path))
        page_limit = min(len(doc), 3)
        for index in range(page_limit):
            page = doc[index]
            bitmap = page.render(scale=2.0)
            pil_image = bitmap.to_pil()
            ocr_chunks.append(_run_tesseract_on_image(pil_image))
    except AadhaarVerificationError:
        raise
    except Exception as exc:
        logger.warning("Scanned PDF OCR failed: %s", exc.__class__.__name__)
        raise AadhaarVerificationError(
            "Could not OCR the scanned PDF. Please upload a clearer document.",
            code="UNREADABLE_DOCUMENT",
            status_code=422,
        ) from exc

    return "\n".join(ocr_chunks).strip(), "pdf_ocr"


def _validate_image_file(image_path: Path) -> None:
    try:
        from PIL import Image
    except ImportError as exc:
        raise AadhaarVerificationError(
            "Pillow image validation library is not installed.",
            code="OCR_ENGINE_MISSING",
            status_code=503,
        ) from exc

    try:
        with Image.open(image_path) as img:
            img.verify()
    except Exception as exc:
        raise AadhaarVerificationError(
            "The uploaded image file is corrupted or not a valid JPG/JPEG/PNG image.",
            code="INVALID_FILE_TYPE",
            status_code=400,
        ) from exc


def extract_document_text(file_path: Path, extension: str) -> tuple[str, str]:
    """Dispatch text extraction locally based on validated file extension."""
    if extension == ".pdf":
        with file_path.open("rb") as handle:
            header = handle.read(5)
        if header != b"%PDF-":
            raise AadhaarVerificationError(
                "Invalid PDF file header. Please upload a genuine PDF document.",
                code="INVALID_FILE_TYPE",
                status_code=400,
            )
        return _extract_text_from_pdf(file_path)

    _validate_image_file(file_path)
    text = _run_tesseract_on_image(file_path)
    return text, "image_ocr"


def verify_aadhaar_document(
    manual_number: Any,
    file_storage: Any,
    text_extractor: Any | None = None,
) -> dict[str, Any]:
    """Match a manually entered 12-digit number against a local uploaded document.

    Temporary files are deleted automatically before this function returns.
    Full 12-digit numbers are never logged or returned.
    """
    entered_digits = normalize_aadhaar_input(manual_number)

    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise AadhaarVerificationError(
            "Please upload a JPG, JPEG, PNG, or PDF document to verify.",
            code="MISSING_FILE",
            status_code=400,
        )

    filename = str(file_storage.filename)
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise AadhaarVerificationError(
            "Unsupported file type. Please upload a JPG, JPEG, PNG, or PDF file.",
            code="INVALID_FILE_TYPE",
            status_code=400,
        )

    # Save into a random temporary directory that is wiped immediately after exit.
    with tempfile.TemporaryDirectory(prefix="festflow_doc_") as tmp_dir:
        temp_path = Path(tmp_dir) / f"upload{extension}"
        file_storage.save(str(temp_path))

        file_size = temp_path.stat().st_size
        if file_size == 0:
            raise AadhaarVerificationError(
                "The uploaded file is empty. Please choose a valid document.",
                code="INVALID_FILE_TYPE",
                status_code=400,
            )
        if file_size > MAX_UPLOAD_BYTES:
            raise AadhaarVerificationError(
                "File is too large. Maximum allowed size is 5 MB.",
                code="FILE_TOO_LARGE",
                status_code=400,
            )

        extractor = text_extractor or extract_document_text
        extracted_text, extraction_method = extractor(temp_path, extension)

    candidates = extract_aadhaar_candidates(extracted_text)
    if len(candidates) == 0:
        raise AadhaarVerificationError(
            "Could not extract a complete 12-digit number from the document. "
            "Upload a clearer document showing all 12 digits (missing digits are never guessed).",
            code="UNREADABLE_DOCUMENT",
            status_code=422,
        )

    if len(candidates) > 1:
        raise AadhaarVerificationError(
            f"Ambiguous document: {len(candidates)} different 12-digit numbers were detected. "
            "Please upload a clearer document showing only one ID number.",
            code="AMBIGUOUS_OCR",
            status_code=422,
        )

    extracted_digits = candidates[0]
    if not hmac.compare_digest(entered_digits, extracted_digits):
        logger.info("Document number match failed (method=%s)", extraction_method)
        raise AadhaarVerificationError(
            "Verification failed: the 12-digit number entered does not match the number in the document.",
            code="NUMBER_MISMATCH",
            status_code=422,
        )

    masked = mask_aadhaar(entered_digits)
    logger.info("Document number matched successfully (masked=%s, method=%s)", masked, extraction_method)

    return {
        "matched": True,
        "masked_number": masked,
        "extraction_method": extraction_method,
        "disclaimer": "Document number matching only — not official UIDAI Aadhaar identity authentication.",
    }
