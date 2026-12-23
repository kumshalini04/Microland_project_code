"""Generate clearly watermarked SYNTHETIC DEMO documents for testing Phase 3.

NONE of these files are real IDs. All numbers are synthetic test fixtures.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

DEMO_DIR = Path(__file__).resolve().parent / "demo_docs"

# Synthetic test fixtures — NOT real Aadhaar numbers.
MATCH_NUMBER = "2345 6789 0123"
ALT_NUMBER = "9876 5432 1098"


def _create_demo_pdf(path: Path, header: str, body_lines: list[str]) -> None:
    c = canvas.Canvas(str(path), pagesize=letter)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(72, 720, "DEMO — NOT A REAL ID")
    c.setFont("Helvetica-Bold", 13)
    c.drawString(72, 685, header)
    c.setFont("Helvetica", 12)
    y = 650
    for line in body_lines:
        c.drawString(72, y, line)
        y -= 26
    c.setFont("Helvetica-Oblique", 10)
    c.drawString(72, 500, "Synthetic document generated solely for FestFlow hackathon testing.")
    c.save()


def _create_demo_png(path: Path, lines: list[str]) -> None:
    img = Image.new("RGB", (900, 420), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 880, 400], outline=(15, 118, 110), width=4)
    try:
        font_lg = ImageFont.truetype("arial.ttf", 34)
        font_md = ImageFont.truetype("arial.ttf", 26)
    except OSError:
        font_lg = ImageFont.load_default()
        font_md = ImageFont.load_default()

    draw.text((55, 50), "DEMO — NOT A REAL ID", fill=(185, 28, 28), font=font_lg)
    y = 135
    for line in lines:
        draw.text((55, y), line, fill=(15, 23, 42), font=font_md)
        y += 58
    img.save(path, format="PNG")


def generate_all() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)

    _create_demo_pdf(
        DEMO_DIR / "demo_matching_aadhaar.pdf",
        "FestFlow Synthetic Document Sample (Valid Match)",
        [
            "Holder: Demo Participant (Synthetic)",
            f"Document Number: {MATCH_NUMBER}",
            "Use this file with manual input: 2345 6789 0123",
        ],
    )

    _create_demo_pdf(
        DEMO_DIR / "demo_unreadable_blank.pdf",
        "FestFlow Synthetic Document Sample (No Number)",
        [
            "Holder: Demo Participant (Synthetic)",
            "Document Number: XXXX XXXX XXXX (masked / unreadable)",
        ],
    )

    _create_demo_pdf(
        DEMO_DIR / "demo_ambiguous_two_numbers.pdf",
        "FestFlow Synthetic Document Sample (Ambiguous — 2 Numbers)",
        [
            "Holder: Demo Participant (Synthetic)",
            f"Primary Number: {MATCH_NUMBER}",
            f"Secondary Number: {ALT_NUMBER}",
        ],
    )

    _create_demo_png(
        DEMO_DIR / "demo_matching_aadhaar.png",
        [
            "FestFlow Synthetic Document Sample",
            "Holder: Demo Participant (Synthetic)",
            f"Document Number: {MATCH_NUMBER}",
            "Use with Tesseract-OCR on Windows",
        ],
    )

    print(f"Generated synthetic DEMO documents in: {DEMO_DIR}")


if __name__ == "__main__":
    generate_all()
