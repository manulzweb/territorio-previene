#!/usr/bin/env python3
"""Build deliverables/integration.pdf (deliverable 4) from docs/sdd/25-documento-integracion.md.

Requires reportlab. Uses Liberation Sans and DejaVu Sans Mono when installed (needed for the arrows and accents
to embed), otherwise falls back to the built-in Helvetica and Courier.

    python3 scripts/build-integration-pdf.py [--output deliverables/integration.pdf]
"""
import argparse
import re
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "sdd" / "25-documento-integracion.md"
MAX_PAGES = 3
TEAL, NAVY, INK, MUTED = colors.HexColor("#0f766e"), colors.HexColor("#0f2237"), colors.HexColor("#1e293b"), colors.HexColor("#64748b")
ROW_ALT, RULE = colors.HexColor("#f1f5f9"), colors.HexColor("#e2e8f0")


def register_fonts():
    candidates = {
        "Body": "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "Body-Bold": "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "Mono": "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    }
    if all(Path(path).exists() for path in candidates.values()):
        for name, path in candidates.items():
            pdfmetrics.registerFont(TTFont(name, path))
        pdfmetrics.registerFontFamily("Body", normal="Body", bold="Body-Bold", italic="Body", boldItalic="Body-Bold")
        return "Body", "Body-Bold", "Mono"
    return "Helvetica", "Helvetica-Bold", "Courier"


BODY, BOLD, MONO = register_fonts()


def inline(text):
    """Markdown inline (**bold**, `code`) to ReportLab markup."""
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = re.sub(r"`([^`]+)`", lambda m: f'<font name="{MONO}" size="8">{m.group(1)}</font>', text)
    text = re.sub(r"\*\*([^*]+)\*\*", lambda m: f'<font name="{BOLD}">{m.group(1)}</font>', text)
    return re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)


STYLES = {
    "kicker": ParagraphStyle("kicker", fontName=BOLD, fontSize=8, textColor=TEAL, leading=10),
    "title": ParagraphStyle("title", fontName=BOLD, fontSize=26, textColor=NAVY, leading=30, spaceBefore=8, spaceAfter=5),
    "subtitle": ParagraphStyle("subtitle", fontName=BODY, fontSize=9, textColor=MUTED, leading=12, spaceAfter=4),
    "h2": ParagraphStyle("h2", fontName=BOLD, fontSize=12.5, textColor=TEAL, leading=15, spaceBefore=13, spaceAfter=4, keepWithNext=True),
    "body": ParagraphStyle("body", fontName=BODY, fontSize=9.2, textColor=INK, leading=13, alignment=TA_LEFT),
    "cell": ParagraphStyle("cell", fontName=BODY, fontSize=8, textColor=INK, leading=10.5),
    "cellbold": ParagraphStyle("cellbold", fontName=BOLD, fontSize=8, textColor=INK, leading=10.5),
    "head": ParagraphStyle("head", fontName=BOLD, fontSize=8, textColor=colors.white, leading=10),
}


def parse(markdown):
    """Returns the sections as (heading, blocks); a block is ("p", text) or ("table", rows)."""
    sections, current, table = [], None, []
    for line in markdown.splitlines():
        if line.startswith("## "):
            current = (line[3:].strip(), [])
            sections.append(current)
        elif current is None:
            continue
        elif line.startswith("|"):
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if not all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
                table.append(cells)
        else:
            if table:
                current[1].append(("table", table))
                table = []
            if line.strip():
                current[1].append(("p", line.strip()))
    if table:
        current[1].append(("table", table))
    return sections


def build_table(rows, width):
    widths = [0.15, 0.2, 0.37, 0.28][: len(rows[0])]
    data = [[Paragraph(inline(c), STYLES["head"]) for c in rows[0]]]
    for row in rows[1:]:
        data.append([Paragraph(inline(c), STYLES["cellbold" if i == 0 else "cell"]) for i, c in enumerate(row)])
    table = Table(data, colWidths=[w * width for w in widths], repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, RULE),
    ]
    style += [("BACKGROUND", (0, i), (-1, i), ROW_ALT) for i in range(2, len(rows), 2)]
    table.setStyle(TableStyle(style))
    return table


def decorate(canvas, doc):
    canvas.saveState()
    width, _ = A4
    canvas.setFillColor(TEAL)
    canvas.rect(0, A4[1] - 4 * mm, width, 4 * mm, stroke=0, fill=1)
    canvas.setStrokeColor(RULE)
    canvas.line(18 * mm, 16 * mm, width - 18 * mm, 16 * mm)
    canvas.setFont(BODY, 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 11.5 * mm, "Territorio Previene  /  Hackatón Territorios Inteligentes")
    canvas.drawRightString(width - 18 * mm, 11.5 * mm, f"Entregable 4  /  {doc.page}")
    canvas.restoreState()


def build(output):
    sections = parse(SOURCE.read_text(encoding="utf-8"))
    doc = BaseDocTemplate(
        str(output), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=20 * mm,
        title="Territorio Previene - Integración institucional", author="Equipo Territorio Previene",
    )
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=decorate)])
    story = [
        Spacer(1, 6 * mm),
        Paragraph("PREVIA / PROPUESTA TÉCNICA", STYLES["kicker"]),
        Paragraph("Integración institucional", STYLES["title"]),
        Paragraph("Territorio Previene · Documento para el jurado", STYLES["subtitle"]),
    ]
    for heading, blocks in sections:
        story.append(Paragraph(inline(heading), STYLES["h2"]))
        for kind, content in blocks:
            if kind == "table":
                story.append(build_table(content, doc.width))
            else:
                story += [Paragraph(inline(content), STYLES["body"]), Spacer(1, 3)]
    doc.build(story)
    return doc.page


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--output", type=Path, default=ROOT / "deliverables" / "integration.pdf")
    args = parser.parse_args()
    pages = build(args.output)
    if pages > MAX_PAGES:
        parser.exit(1, f"{args.output} has {pages} pages; the challenge allows {MAX_PAGES}.\n")
    print(f"Wrote {args.output} ({pages} pages).")


if __name__ == "__main__":
    main()
