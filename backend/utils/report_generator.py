import os
from datetime import datetime

def generate_pdf(report_data: dict) -> str:
    """Generate a professional PDF attendance report using ReportLab"""
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

    output_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "reports")
    os.makedirs(output_dir, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    pdf_path  = os.path.join(output_dir, f"attendance_{timestamp}.pdf")

    doc    = SimpleDocTemplate(pdf_path, pagesize=landscape(A4), topMargin=1*cm, bottomMargin=1*cm)
    styles = getSampleStyleSheet()
    story  = []

    # Title
    title_style = ParagraphStyle("Title", parent=styles["Title"], fontSize=18, spaceAfter=6)
    story.append(Paragraph("Smart Attendance System — Report", title_style))

    # Metadata
    meta_style = ParagraphStyle("Meta", parent=styles["Normal"], fontSize=10, spaceAfter=4)
    story.append(Paragraph(f"Report Type: {report_data.get('report_type', '').upper()}", meta_style))
    story.append(Paragraph(
        f"Date Range: {report_data['date_range']['from']} to {report_data['date_range']['to']}", meta_style
    ))
    story.append(Paragraph(f"Total Lectures: {report_data.get('total_lectures', 0)}", meta_style))
    story.append(Paragraph(f"Generated At: {datetime.now().strftime('%d-%m-%Y %H:%M')}", meta_style))
    story.append(Spacer(1, 0.5*cm))

    # Table
    records = report_data.get("records", [])
    if records:
        headers = ["#", "Name", "Roll No", "Branch", "Year", "Total Lectures", "Present", "Absent", "Percentage", "Status"]
        data    = [headers]

        for i, row in enumerate(records, 1):
            data.append([
                str(i),
                row["name"],
                row["roll_no"],
                row["branch"],
                row["year"],
                str(row["total_lectures"]),
                str(row["present"]),
                str(row["absent"]),
                f"{row['percentage']}%",
                row["status"]
            ])

        col_widths = [1*cm, 4*cm, 2.5*cm, 4*cm, 3*cm, 2.5*cm, 2*cm, 2*cm, 2.5*cm, 3*cm]
        table      = Table(data, colWidths=col_widths, repeatRows=1)

        table.setStyle(TableStyle([
            ("BACKGROUND",   (0, 0), (-1, 0),  colors.HexColor("#2563EB")),
            ("TEXTCOLOR",    (0, 0), (-1, 0),  colors.white),
            ("FONTNAME",     (0, 0), (-1, 0),  "Helvetica-Bold"),
            ("FONTSIZE",     (0, 0), (-1, 0),  10),
            ("ALIGN",        (0, 0), (-1, -1), "CENTER"),
            ("VALIGN",       (0, 0), (-1, -1), "MIDDLE"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#EFF6FF")]),
            ("GRID",         (0, 0), (-1, -1), 0.5, colors.HexColor("#BFDBFE")),
            ("FONTSIZE",     (0, 1), (-1, -1), 9),
            ("ROWHEIGHT",    (0, 0), (-1, -1), 0.7*cm),
        ]))
        story.append(table)
    else:
        story.append(Paragraph("No records found for the selected filters.", styles["Normal"]))

    doc.build(story)
    return pdf_path


def generate_excel(report_data: dict) -> str:
    """Generate a professional Excel attendance report using OpenPyXL"""
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

    output_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "reports")
    os.makedirs(output_dir, exist_ok=True)

    timestamp  = datetime.now().strftime("%Y%m%d_%H%M%S")
    excel_path = os.path.join(output_dir, f"attendance_{timestamp}.xlsx")

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Attendance Report"

    # Header styling
    blue_fill  = PatternFill(start_color="2563EB", end_color="2563EB", fill_type="solid")
    light_fill = PatternFill(start_color="EFF6FF", end_color="EFF6FF", fill_type="solid")
    header_font= Font(bold=True, color="FFFFFF", size=11)
    thin_border= Border(
        left=Side(style="thin", color="BFDBFE"),
        right=Side(style="thin", color="BFDBFE"),
        top=Side(style="thin", color="BFDBFE"),
        bottom=Side(style="thin", color="BFDBFE")
    )
    center_align = Alignment(horizontal="center", vertical="center")

    # Title rows
    ws.merge_cells("A1:J1")
    ws["A1"] = "Smart Attendance System — Attendance Report"
    ws["A1"].font      = Font(bold=True, size=14, color="1E40AF")
    ws["A1"].alignment = center_align

    ws.merge_cells("A2:J2")
    ws["A2"] = f"Report: {report_data.get('report_type','').upper()} | From: {report_data['date_range']['from']} To: {report_data['date_range']['to']} | Generated: {datetime.now().strftime('%d-%m-%Y %H:%M')}"
    ws["A2"].font      = Font(size=9, italic=True)
    ws["A2"].alignment = center_align

    # Column headers (row 4)
    headers = ["#", "Name", "Roll No", "Branch", "Year", "Total Lectures", "Present", "Absent", "Percentage", "Status"]
    for col, header in enumerate(headers, 1):
        cell            = ws.cell(row=4, column=col, value=header)
        cell.font       = header_font
        cell.fill       = blue_fill
        cell.alignment  = center_align
        cell.border     = thin_border

    # Data rows
    records = report_data.get("records", [])
    for i, row in enumerate(records, 1):
        data = [i, row["name"], row["roll_no"], row["branch"], row["year"],
                row["total_lectures"], row["present"], row["absent"],
                f"{row['percentage']}%", row["status"]]
        for col, value in enumerate(data, 1):
            cell           = ws.cell(row=4 + i, column=col, value=value)
            cell.alignment = center_align
            cell.border    = thin_border
            if i % 2 == 0:
                cell.fill  = light_fill

            # Color code percentage column
            if col == 9:
                pct = row["percentage"]
                if pct >= 75:
                    cell.font = Font(color="15803D", bold=True)   # Green
                elif pct >= 60:
                    cell.font = Font(color="D97706", bold=True)   # Orange
                else:
                    cell.font = Font(color="DC2626", bold=True)   # Red

    # Column widths
    col_widths = [4, 20, 12, 20, 15, 14, 10, 10, 12, 14]
    for col, width in enumerate(col_widths, 1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(col)].width = width

    ws.row_dimensions[4].height = 20

    wb.save(excel_path)
    return excel_path
