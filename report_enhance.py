from pathlib import Path
from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont


SOURCE_REPORT = Path(r"C:\Users\OGS\Downloads\AstroStocks_IROP_Project_Report.docx")
REPORT = Path(r"C:\Users\OGS\Downloads\AstroStocks_IROP_Project_Report_Expanded.docx")
TEMP = Path(r"C:\Users\OGS\Downloads\AstroStocks-main\AstroStocks-main\.playwright-mcp")
INK = "#122535"
NAVY = "#0B1C2A"
TEAL = "#167C79"
MINT = "#D9F0E9"
GOLD = "#D9A441"
CREAM = "#F5F2E9"
SLATE = "#506575"
WHITE = "#FFFFFF"
LINE = "#CBD8D5"
FONT_REG = r"C:\Windows\Fonts\segoeui.ttf"
FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"


def image_font(size, bold=False):
    path = FONT_BOLD if bold else FONT_REG
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def rounded(draw, box, fill, outline=None, radius=20, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def centered(draw, box, text, font, fill, gap=7):
    x1, y1, x2, y2 = box
    lines = []
    for source_line in text.split("\n"):
        words = source_line.split()
        if not words:
            lines.append("")
            continue
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if current and draw.textbbox((0, 0), candidate, font=font)[2] > x2 - x1 - 32:
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
    line_heights = [draw.textbbox((0, 0), line, font=font)[3] for line in lines]
    total_height = sum(line_heights) + gap * max(0, len(lines) - 1)
    y = (y1 + y2 - total_height) / 2
    for line, height in zip(lines, line_heights):
        bounds = draw.textbbox((0, 0), line, font=font)
        x = (x1 + x2 - (bounds[2] - bounds[0])) / 2
        draw.text((x, y), line, font=font, fill=fill)
        y += height + gap


def arrow(draw, start, end, color=TEAL, width=5):
    import math

    draw.line((start, end), fill=color, width=width)
    angle = math.atan2(end[1] - start[1], end[0] - start[0])
    length = 17
    points = [
        end,
        (end[0] - length * math.cos(angle - 0.5), end[1] - length * math.sin(angle - 0.5)),
        (end[0] - length * math.cos(angle + 0.5), end[1] - length * math.sin(angle + 0.5)),
    ]
    draw.polygon(points, fill=color)


def canvas(title, subtitle):
    image = Image.new("RGB", (1600, 650), CREAM)
    draw = ImageDraw.Draw(image)
    draw.text((58, 38), title, font=image_font(34, True), fill=INK)
    draw.text((60, 88), subtitle, font=image_font(20), fill=SLATE)
    draw.line((58, 128, 1542, 128), fill=LINE, width=2)
    return image, draw


def lifecycle_graphic(path):
    image, draw = canvas(
        "From request to research result",
        "Each stage has a visible boundary; failed evidence is not silently replaced.",
    )
    labels = [
        ("01", "Request", "Supported symbol\nor birth inputs", NAVY),
        ("02", "Validate", "Schema, bounds,\ntime and candles", TEAL),
        ("03", "Calculate", "Indicators or\nchart facts", NAVY),
        ("04", "Assess", "Evidence, confidence\nand availability", TEAL),
        ("05", "Explain", "Result, provenance\nand limitations", NAVY),
    ]
    left, top, width, height, gap = 48, 205, 278, 235, 27
    for index, (number, title, detail, color) in enumerate(labels):
        x = left + index * (width + gap)
        rounded(draw, (x, top, x + width, top + height), WHITE, LINE, 22)
        rounded(draw, (x + 18, top + 18, x + 72, top + 72), color, color, 18)
        centered(draw, (x + 18, top + 18, x + 72, top + 72), number, image_font(18, True), WHITE)
        draw.text((x + 20, top + 91), title, font=image_font(25, True), fill=INK)
        for line_index, line in enumerate(detail.split("\n")):
            draw.text((x + 20, top + 137 + line_index * 30), line, font=image_font(19), fill=SLATE)
        if index < len(labels) - 1:
            arrow(draw, (x + width + 3, top + 117), (x + width + gap - 4, top + 117))
    rounded(draw, (170, 500, 1430, 596), MINT, None, 18)
    centered(
        draw,
        (190, 506, 1410, 590),
        "No signal / unavailable data  →  return a clear limitation, not a fabricated value",
        image_font(22, True),
        TEAL,
    )
    image.save(path)


def math_graphic(path):
    image, draw = canvas(
        "A small, transparent calculation example",
        "Synthetic closes only — this is a formula illustration, not a live stock result.",
    )
    prices = [97, 98, 99, 100, 101, 102]
    chart = (76, 182, 810, 535)
    rounded(draw, chart, WHITE, LINE, 22)
    draw.text((104, 202), "Six illustrative closing values", font=image_font(22, True), fill=INK)
    x0, y0, x1, y1 = 120, 470, 770, 275
    points = []
    low, high = min(prices) - 1, max(prices) + 1
    for index, value in enumerate(prices):
        x = x0 + index * (x1 - x0) / (len(prices) - 1)
        y = y0 - (value - low) * (y0 - y1) / (high - low)
        points.append((x, y))
        draw.ellipse((x - 8, y - 8, x + 8, y + 8), fill=TEAL, outline=WHITE, width=2)
        draw.text((x - 14, y + 16), str(value), font=image_font(18, True), fill=INK)
    draw.line(points, fill=TEAL, width=6, joint="curve")
    draw.text((116, 491), "Earlier", font=image_font(16), fill=SLATE)
    draw.text((692, 491), "Latest", font=image_font(16), fill=SLATE)

    cards = [
        ("5-session momentum", "102 / 97 − 1", "+5.15%", MINT, TEAL),
        ("Latest 5-value SMA", "(98+99+100+101+102) / 5", "100.00", "#E9EEF7", NAVY),
        ("RSI formula example", "Average gain = 1; loss = 0.5", "66.7", "#F8EBD0", "#94640D"),
    ]
    for index, (title, formula, result, fill, accent) in enumerate(cards):
        y = 177 + index * 137
        rounded(draw, (860, y, 1520, y + 112), fill, None, 20)
        draw.text((890, y + 16), title, font=image_font(21, True), fill=INK)
        draw.text((890, y + 50), formula, font=image_font(16), fill=SLATE)
        draw.text((1298, y + 45), result, font=image_font(25, True), fill=accent)
    draw.text(
        (862, 603),
        "The RSI row demonstrates the formula only; production RSI uses Wilder smoothing.",
        font=image_font(15),
        fill=SLATE,
    )
    image.save(path)


def privacy_graphic(path):
    image, draw = canvas(
        "Where profile information travels",
        "Browser storage is local, but calculation inputs are sent to the application services.",
    )
    cards = [
        (60, "Browser", "Saved profile:\nlocal storage", NAVY),
        (455, "Express API", "Routes request;\nreturns response", TEAL),
        (850, "Research engine", "Calculates chart\nand derived facts", NAVY),
        (1245, "Browser view", "Shows results;\nkeeps provenance", TEAL),
    ]
    for x, title, detail, color in cards:
        rounded(draw, (x, 240, x + 295, 430), WHITE, LINE, 22)
        rounded(draw, (x + 18, 258, x + 277, 306), color, color, 15)
        centered(draw, (x + 20, 258, x + 275, 306), title, image_font(21, True), WHITE)
        centered(draw, (x + 22, 323, x + 273, 413), detail, image_font(19), INK)
    for x in (365, 760, 1155):
        arrow(draw, (x, 335), (x + 78, 335))
    rounded(draw, (130, 490, 1470, 592), "#F8EBD0", None, 18)
    centered(
        draw,
        (150, 496, 1450, 586),
        "No project account database is described. Local storage does not mean birth inputs stay only on the device.",
        image_font(20, True),
        "#76520E",
    )
    image.save(path)


def shade(cell, fill):
    props = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), fill.lstrip("#"))
    props.append(shading)


def cell_margins(cell, top=90, start=95, bottom=90, end=95):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    margins = tc_pr.first_child_found_in("w:tcMar")
    if margins is None:
        margins = OxmlElement("w:tcMar")
        tc_pr.append(margins)
    for edge, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = margins.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            margins.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def add_table(doc, caption, headers, rows):
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    run = p.add_run(caption)
    run.bold = True
    run.font.name = "Times New Roman"
    run.font.size = Pt(10)
    run.font.color.rgb = RGBColor(22, 74, 83)

    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.text = header
        shade(cell, NAVY)
    for row_index, row in enumerate(rows):
        cells = table.add_row().cells
        for index, text in enumerate(row):
            cells[index].text = text
            if row_index % 2 == 0:
                shade(cells[index], "#F1F6F4")
    for row_index, row in enumerate(table.rows):
        tr_pr = row._tr.get_or_add_trPr()
        tr_pr.append(OxmlElement("w:cantSplit"))
        for cell in row.cells:
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            cell_margins(cell)
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(0)
                paragraph.paragraph_format.line_spacing = 1.0
                for run in paragraph.runs:
                    run.font.name = "Times New Roman"
                    run.font.size = Pt(8.5)
                    run.font.color.rgb = RGBColor(24, 48, 61)
                    if row_index == 0:
                        run.bold = True
                        run.font.color.rgb = RGBColor(255, 255, 255)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def add_section_title(doc, title, kicker):
    p = doc.add_paragraph(style="Heading 1")
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(title)
    run.font.color.rgb = RGBColor(18, 55, 73)
    kicker_p = doc.add_paragraph()
    kicker_p.paragraph_format.space_after = Pt(7)
    kicker_p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = kicker_p.add_run(kicker.upper())
    run.bold = True
    run.font.name = "Arial"
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor(22, 124, 121)


def add_figure(doc, image_path, caption):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(image_path), width=Inches(6.25))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(5)
    run = cap.add_run(caption)
    run.italic = True
    run.font.name = "Times New Roman"
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(75, 96, 108)


def insert_list_lines(anchor, lines):
    current = anchor
    for text in lines:
        p = OxmlElement("w:p")
        current._p.addnext(p)
        from docx.text.paragraph import Paragraph

        paragraph = Paragraph(p, current._parent)
        paragraph.style = anchor.style
        paragraph.paragraph_format.space_after = Pt(5)
        paragraph.paragraph_format.tab_stops.add_tab_stop(Inches(6.15))
        run = paragraph.add_run(text)
        run.bold = True
        run.font.name = "Times New Roman"
        run.font.size = Pt(10)
        current = paragraph


def add_appendices(doc):
    images = {
        "lifecycle": TEMP / "enhanced-lifecycle.png",
        "math": TEMP / "enhanced-math-example.png",
        "privacy": TEMP / "enhanced-privacy-flow.png",
    }
    lifecycle_graphic(images["lifecycle"])
    math_graphic(images["math"])
    privacy_graphic(images["privacy"])

    doc.add_page_break()
    add_section_title(doc, "Appendix D. Data Quality and Request Lifecycle", "How evidence becomes a displayed result")
    p = doc.add_paragraph(
        "A request moves through the web client, Express API, and research engine. Market data is normalized before calculation; personal chart inputs are validated before ephemeris work. Each response can carry provenance and limitations so that users can tell what was calculated and what was unavailable."
    )
    p.paragraph_format.space_after = Pt(5)
    add_figure(doc, images["lifecycle"], "Figure 10. AstroStocks request and evidence lifecycle")
    p = doc.add_paragraph(
        "The lifecycle makes failure a first-class outcome: invalid or insufficient evidence should stop or qualify the calculation instead of being presented as a confident result."
    )
    p.paragraph_format.space_after = Pt(3)
    add_table(
        doc,
        "Table 15. Data-quality gates and expected handling",
        ["Stage", "Example check", "Expected handling"],
        [
            ("Request", "Supported symbol and valid input schema", "Reject invalid requests"),
            ("Candles", "Finite prices; valid OHLC bounds; unique times", "Clean data and disclose limits"),
            ("History", "Minimum usable sample for the calculation", "Return insufficient evidence"),
            ("Calculation", "Required indicators and model inputs available", "Exclude unavailable component"),
            ("Response", "Timestamp, source, confidence and limitations", "Return context with the result"),
        ],
    )

    doc.add_page_break()
    add_section_title(doc, "Appendix E. Worked Indicator Example", "A transparent calculation with synthetic values")
    p = doc.add_paragraph(
        "The example below uses six made-up closing values: 97, 98, 99, 100, 101, and 102. It shows the shape of the arithmetic only. It is not a quote, a backtest, or a recommendation."
    )
    p.paragraph_format.space_after = Pt(5)
    add_figure(doc, images["math"], "Figure 11. Illustrative price sequence and indicator arithmetic")
    p = doc.add_paragraph(
        "AstroStocks derives several features from a longer candle window. For example, five-session momentum compares the latest close with the close five sessions earlier; the latest five-value simple average uses the final five closes. Production RSI uses Wilder smoothing over 14 periods, not the standalone formula demonstration in the graphic."
    )
    p.paragraph_format.space_after = Pt(4)
    add_table(
        doc,
        "Table 16. Worked example and interpretation",
        ["Measure", "Illustrative result", "Interpretation and limit"],
        [
            ("5-session momentum", "102 / 97 − 1 = 5.15%", "Historical change; not a forecast"),
            ("Latest 5-value SMA", "(98 + 99 + 100 + 101 + 102) / 5 = 100", "Smoothing; does not imply support"),
            ("RSI formula illustration", "RS = 1 / 0.5; RSI = 66.7", "Formula example only; app uses Wilder RSI"),
        ],
    )

    doc.add_page_break()
    add_section_title(doc, "Appendix F. Personal Data and Safe Use", "What stays local and what is sent")
    p = doc.add_paragraph(
        "A saved personal profile is kept in browser local storage. When a chart or personal alignment is calculated, the birth inputs are submitted through the application to the research engine. The project does not describe an account database; this does not mean calculation inputs remain only on the device."
    )
    p.paragraph_format.space_after = Pt(5)
    add_figure(doc, images["privacy"], "Figure 12. Personal profile calculation and response path")
    p = doc.add_paragraph(
        "The implementation gives the agent derived chart facts rather than raw birth date, exact time, or place. Users should still avoid entering information they do not want processed by the application, clear browser storage on shared devices, and review optional provider configuration before enabling integrations."
    )
    p.paragraph_format.space_after = Pt(4)
    add_table(
        doc,
        "Table 17. Personal-data boundaries and user actions",
        ["Data or service", "Project boundary", "Practical user action"],
        [
            ("Saved birth profile", "Browser local storage", "Clear it on shared devices"),
            ("Chart calculation", "Inputs travel through API to engine", "Use only details you intend to submit"),
            ("Agent explanation", "Uses derived chart facts, not raw birth inputs", "Treat optional integrations as provider-dependent"),
            ("Market/news feeds", "External Yahoo and Google News sources", "Check freshness and original sources"),
        ],
    )


def main():
    if not SOURCE_REPORT.is_file():
        raise FileNotFoundError(f"Report not found: {SOURCE_REPORT}")
    TEMP.mkdir(parents=True, exist_ok=True)
    doc = Document(str(SOURCE_REPORT))

    fig_lines = [p for p in doc.paragraphs if p.text.startswith("Figure 9. Kundli profile page screenshot")]
    if not fig_lines:
        raise RuntimeError("Could not locate the figure list insertion point.")
    insert_list_lines(fig_lines[0], [
        "Figure 10. AstroStocks request and evidence lifecycle\t40",
        "Figure 11. Illustrative price sequence and indicator arithmetic\t41",
        "Figure 12. Personal profile calculation and response path\t42",
    ])

    table_lines = [p for p in doc.paragraphs if p.text.startswith("Table 14. Selected regression cases")]
    if not table_lines:
        raise RuntimeError("Could not locate the table list insertion point.")
    insert_list_lines(table_lines[0], [
        "Table 15. Data-quality gates and expected handling\t40",
        "Table 16. Worked example and interpretation\t41",
        "Table 17. Personal-data boundaries and user actions\t42",
    ])

    contents_table = next(
        table for table in doc.tables
        if len(table.rows) > 1 and any(cell.text.strip() == "Appendices" for cell in table.rows[-1].cells)
    )
    for row in contents_table.rows:
        if any(cell.text.strip() == "Appendices" for cell in row.cells):
            for cell in row.cells:
                if cell.text.strip() == "Appendices":
                    cell.text = "Appendices A–F"
                    break
            break

    if any(p.text.startswith("Appendix D. Data Quality") for p in doc.paragraphs):
        raise RuntimeError("Appendices D–F already exist; refusing to duplicate them.")
    add_appendices(doc)
    doc.core_properties.comments = (
        "Expanded with project-specific technical appendices, illustrative calculations, and custom figures. "
        "Student identity and declaration still require review."
    )
    doc.save(str(REPORT))
    print(f"UPDATED={REPORT}")
    print(f"BYTES={REPORT.stat().st_size}")


if __name__ == "__main__":
    main()
