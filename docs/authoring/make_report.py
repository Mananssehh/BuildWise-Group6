from pathlib import Path
import shutil

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from report_content import UC, NEXT


ROOT = Path("deliverables/BuildWise_Sprint2")
OUT = ROOT.parent


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    repeat = OxmlElement("w:tblHeader")
    repeat.set(qn("w:val"), "true")
    tr_pr.append(repeat)


doc = Document()
section = doc.sections[0]
section.top_margin = Inches(1)
section.bottom_margin = Inches(1)
section.left_margin = Inches(1)
section.right_margin = Inches(1)

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)
normal.paragraph_format.space_after = Pt(8)
normal.paragraph_format.line_spacing = 1.08

for style_name in ["Heading 1", "Heading 2", "Heading 3"]:
    style = doc.styles[style_name]
    style.font.name = "Calibri"
    style.font.color.rgb = RGBColor(0, 0, 0)


def paragraph(text="", *, bold=False, center=False, highlight=False, after=8, keep=False):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.keep_with_next = keep
    r = p.add_run(text)
    r.bold = bold
    if highlight:
        r.font.highlight_color = 7  # yellow
    return p


def labeled(label, text, *, highlight=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    p.add_run(label + ": ").bold = True
    r = p.add_run(text)
    if highlight:
        r.font.highlight_color = 7
    return p


def section_title(number, title):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.keep_with_next = True
    p.add_run(f"Section {number}: ").bold = True
    p.add_run(title).bold = True
    return p


def subsection(number, title):
    return paragraph(f"{number} {title}", bold=True, after=6, keep=True)


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    p.add_run(text)
    return p


def table(headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0]
    set_repeat_table_header(hdr)
    for i, h in enumerate(headers):
        cell = hdr.cells[i]
        cell.text = h
        set_cell_shading(cell, "D9EAD3")
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        for run in cell.paragraphs[0].runs:
            run.bold = True
    for row in rows:
        cells = t.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = str(value)
            cells[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            for p in cells[i].paragraphs:
                p.paragraph_format.space_after = Pt(2)
                for r in p.runs:
                    r.font.size = Pt(9)
    if widths:
        for row in t.rows:
            for i, width in enumerate(widths):
                row.cells[i].width = Inches(width)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return t


def figure(relative_path, caption, width=6.25):
    path = ROOT / "docs" / relative_path
    if not path.exists():
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(3)
    p.add_run().add_picture(str(path), width=Inches(width))
    c = doc.add_paragraph(caption)
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraph_format.space_after = Pt(10)
    for r in c.runs:
        r.italic = True
        r.font.size = Pt(9)


def page_break():
    doc.add_page_break()


def humanize(text):
    """Keep the required detail while using the same plain wording as Sprint 1."""
    replacements = {
        "role-aware session": "session for the correct user role",
        "establishes": "starts",
        "persisted": "saved",
        "persist": "save",
        "invokes": "opens",
        "invoke": "open",
        "atomic": "completed as one database change",
        "idempotent by payment reference": "processed only once for each payment reference",
        "bounded retry": "retry attempt",
        "qualifying event": "matching event",
        "grounded product suggestions": "product suggestions based on the BuildWise catalog",
        "Grounded recommendations": "Catalog-based recommendations",
        "ordinary catalog search": "regular catalog search",
        "ordinary search": "regular search",
        "data provenance": "the source and date of the data",
        "malformed output": "an invalid response",
        "nonexistent product IDs": "product IDs that are not in the catalog",
        "provider credentials": "the AI service key",
        "authenticated customer ID": "signed-in customer ID",
        "authenticated session": "signed-in session",
        "authenticated customer": "signed-in customer",
        "authenticated administrator": "signed-in administrator",
        "unauthenticated": "not signed in",
        "actor": "user",
        "Actor": "User",
        "deferred": "planned for later",
        "constrained product data": "a limited list of catalog products",
    }
    for old, new in replacements.items():
        text = text.replace(old, new)
    return text


# Match the simple opening used in Sprint 1.
paragraph("CSC 4350/6350 Software Engineering", bold=True, center=True, after=3)
paragraph("Assignment #2 – Sprint 2", bold=True, center=True, after=12)

section_title("1", "Project Information")
labeled("Project Name", "BuildWise")
labeled("Project Topic", "PC Parts E-Commerce and PC Building Application")
labeled("Domain", "E-Commerce")
labeled("Application Type", "Web Application")
labeled("Semester", "Fall 2026")
labeled("Group Number", "6")
labeled("Client Group", "Group 7")
labeled("Team Members", "Mario Cardenas, Jason Kim, Timothy Kindell, Antonio Scott, and Manansseh Addae")
labeled("Submitted By", "Manansseh Addae")
labeled("Submission Date", "October 6, 2026")

section_title("2", "Planning and Scheduling")
paragraph("The table below shows the Sprint 2 work plan. The assignments can be adjusted by the group if the coordinator or member roles are different.")
table(
    ["Assignee", "Task", "Estimated Time", "Dependency", "Status"],
    [
        ["Mario Cardenas", "User management review and authentication testing", "5 hrs", "Sprint 1 features", "Completed in prototype"],
        ["Jason Kim", "Context and use case diagrams", "5 hrs", "Use cases", "Completed in report"],
        ["Timothy Kindell", "Problem statement and use cases", "5 hrs", "Client requirements", "Completed in report"],
        ["Antonio Scott", "Activity diagrams and database design", "5 hrs", "System workflow", "Completed in report"],
        ["Manansseh Addae", "Requirements, implementation, testing, GitHub, and final report", "8 hrs", "All Sprint 2 sections", "Completed"],
    ],
    [1.15, 2.35, 0.85, 1.15, 1.0],
)
paragraph("The remaining group items are confirming the three client features with Group 7, confirming the Sprint 2 coordinator, adding any instructor feedback, and having every member submit the final PDF.")

section_title("3", "Revised Problem Statement")
subsection("3.1", "Product Features")
features = [
    ("User Management", "Users can create an account, log in, log out, and use pages based on their role."),
    ("AI Product Search", "A future AI search tool will help users find parts based on their needs and budget."),
    ("Product Catalog", "The application stores PC components, prices, descriptions, specifications, and stock."),
    ("PC Builder", "Users can select parts, check basic compatibility, and save a build."),
    ("Checkout and Payment", "The cart is included in Sprint 2. Payment and order processing are planned for a later sprint."),
    ("Prebuilt Lists", "Users will be able to view complete PC part lists made for common needs."),
    ("Reviews and Ratings", "Customers will be able to review products after moderation is added."),
    ("Admin Dashboard", "Administrators can add and update products."),
    ("Notifications", "The future system will send account and order updates."),
    ("Performance Comparison", "Users will be able to compare parts in the same category."),
    ("Upgrade Recommendations", "The future system will suggest possible upgrades for an existing PC."),
    ("Lower Price Search", "The future system will show lower-priced listings from approved outside sources."),
]
for name, text in features:
    labeled(name, text)

subsection("3.2", "Client Features")
paragraph("Sprint 1 listed Goal Setter, AI Nutrition Recommendation, and Period Tracking as the three client features from Group 7. These do not clearly match the BuildWise PC project, so the group should confirm them with the client before treating them as final requirements.", highlight=True)

subsection("3.3", "Problem Statement")
paragraph("BuildWise is an e-commerce and PC building application for people who want help choosing computer parts. New builders often have to visit several websites to compare prices, check whether parts work together, and keep track of a build. This can be confusing, especially when product names and technical specifications are unfamiliar.", highlight=True)
paragraph("BuildWise puts the main steps in one place. A user can browse PC parts, search the catalog, add products to a cart, and save a custom build. The current compatibility check covers CPU and motherboard sockets and motherboard and RAM type. The application warns the user when one of those basic matches fails.", highlight=True)
paragraph("The Sprint 2 prototype includes working account registration, login, logout, customer and administrator roles, a searchable catalog, saved builds, a shopping cart, and an admin product form. The application uses a Python server and a SQLite database. Passwords are hashed, sessions expire, and the server checks access before changing private data.", highlight=True)
paragraph("Later sprints can add payments, product reviews, prebuilt PCs, notifications, full performance comparisons, outside price searches, upgrade suggestions, and AI-assisted recommendations. Those features are part of the project plan but are not presented as finished work in this sprint.", highlight=True)

section_title("4", "Context Diagram")
paragraph("The context diagram shows the people and outside services that exchange information with BuildWise. The customer and administrator use the application directly. Payment, AI, product, and email services are planned connections for later versions.")
figure("diagrams/context.png", "Figure 1: BuildWise Context Diagram", 6.2)

section_title("5", "Activity Diagrams")
paragraph("The first activity diagram shows how a user registers, logs in, and logs out. The second shows how a customer selects parts and saves a PC build.")
figure("diagrams/activity_auth.png", "Figure 2: User Registration and Login Activity Diagram", 5.7)
figure("diagrams/activity_build.png", "Figure 3: Save PC Build Activity Diagram", 5.7)

page_break()
section_title("6", "Use Cases")
paragraph("The project has fifteen use cases. The first ten are written out in this report. The last five are listed for future work.")

for i, u in enumerate(UC, 1):
    subsection(u["id"], u["name"])
    labeled("Use Case No.", u["id"])
    labeled("Use Case Name", u["name"])
    labeled("Actors", humanize(u["actors"]))
    labeled("Description", humanize(u["description"]))
    labeled("Alternate Path", humanize(u["alternate"]))
    labeled("Exception Path", humanize(u["exception"]))
    labeled("Pre-condition", humanize(u["pre"]))
    labeled("Post-condition", humanize(u["post"]))
    labeled("Status", humanize(u["status"]))
    if i in (3, 6, 8):
        page_break()

subsection("6.11", "Additional Use Cases for Later Sprints")
for uc_id, name, description in NEXT:
    labeled(f"{uc_id} – {name}", description)

page_break()
section_title("7", "System Requirements")
paragraph("Each requirement below matches one of the ten detailed use cases. The word “shall” is used because these statements describe what the system is required to do.")
for i, u in enumerate(UC, 1):
    req_id = f"R-{i:02d}"
    subsection(req_id, u["name"])
    labeled("Requirement Number", req_id)
    labeled("Use Case Number", u["id"])
    labeled("Introduction", humanize(u["intro"]))
    labeled("Inputs", humanize(u["inputs"]))
    labeled("Requirements Description", humanize(u["requirements"]))
    labeled("Outputs", humanize(u["outputs"]))
    labeled("Status", humanize(u["status"]))
    if i in (3, 6, 8):
        page_break()

page_break()
section_title("8", "Use Case Diagrams")
paragraph("The following four diagrams cover user management, product searching, PC building, and product administration. The dashed arrows show included or optional actions.")
figure("diagrams/uc_user.png", "Figure 4: User Management Use Case Diagram", 6.1)
figure("diagrams/uc_catalog.png", "Figure 5: Product Catalog Use Case Diagram", 6.1)
figure("diagrams/uc_build.png", "Figure 6: PC Builder Use Case Diagram", 6.1)
figure("diagrams/uc_admin.png", "Figure 7: Administrator Use Case Diagram", 6.1)

page_break()
section_title("9", "Database Management")
subsection("9.1", "Database Choice")
paragraph("BuildWise uses SQLite for the Sprint 2 prototype. SQLite works with Python without installing another database program, and the database can be recreated from app/schema.sql. Foreign keys are turned on when the application connects to the database.")
figure("diagrams/database.png", "Figure 8: BuildWise Database Diagram", 6.2)

subsection("9.2", "Implemented Tables")
table(
    ["Table", "Main Fields", "Purpose"],
    [
        ["users", "id, name, email, password_hash, role, created_at", "Stores customer and administrator accounts."],
        ["sessions", "token_hash, user_id, csrf_token, expires_at", "Stores login sessions and request protection."],
        ["products", "id, name, category, price_cents, stock, socket, memory_type, description, active", "Stores the PC component catalog."],
        ["builds", "id, user_id, name, created_at", "Stores the owner and name of each saved build."],
        ["build_items", "build_id, product_id, category", "Connects products to a saved build."],
        ["cart_items", "user_id, product_id, quantity", "Stores each customer’s cart."],
    ],
    [1.0, 3.0, 2.5],
)
paragraph("These tables support user management, catalog searching, saved PC builds, cart management, and product administration. Planned features such as orders, reviews, notifications, and prebuilt lists will need more tables in later sprints.")

section_title("10", "Implementation")
subsection("10.1", "Program Structure")
paragraph("The frontend is in app/index.html. It contains the pages, forms, navigation, and JavaScript used by the browser. The backend is in app/server.py. It handles requests, checks user access, validates data, and runs SQL queries. The database setup is in app/schema.sql. The automated checks are in app/test_app.py.")
figure("diagrams/classes.png", "Figure 9: BuildWise Program Structure", 6.0)

subsection("10.2", "User Management")
paragraph("A visitor can create a customer account, log in, and log out. Passwords are stored as salted PBKDF2 hashes instead of plain text. Sessions last two hours. Public sign-up cannot create an administrator account, and admin routes check the user’s role on the server.")

subsection("10.3", "How to Run Without an IDE")
paragraph("Python 3.10 or newer is required. Unzip BuildWise_Group6_Sprint2.zip, open a terminal inside the BuildWise_Sprint2 folder, and run one of the following commands:")
labeled("macOS or Linux", "python3 app/server.py")
labeled("Windows", "py -3 app\\server.py")
paragraph("Open http://127.0.0.1:8000 in a web browser. Press Ctrl+C in the terminal to stop the server. The first run creates the SQLite database and adds sample products and two demo accounts.")
table(
    ["Role", "Email", "Password"],
    [
        ["Customer", "customer@buildwise.test", "BuildWise!2026"],
        ["Administrator", "admin@buildwise.test", "BuildWise!2026"],
    ],
    [1.3, 3.0, 2.2],
)

subsection("10.4", "Testing")
paragraph("The test command is python3 app/test_app.py on macOS/Linux or py -3 app\\test_app.py on Windows. Eleven tests passed. The tests covered registration, duplicate emails, login, logout, expired sessions, CSRF protection, catalog filters, build compatibility, saved-build ownership, cart limits, and administrator product changes.")

subsection("10.5", "Current Limits")
paragraph("The cart does not process payments or reserve stock. Saved builds can be created, viewed, and deleted, but they cannot be edited. Compatibility checking only covers CPU socket and RAM type. The catalog uses sample products. AI search, reviews, notifications, prebuilt lists, outside price searches, and upgrade recommendations are planned for later work.")

page_break()
section_title("11", "GitHub and Sprint 2 Board")
labeled("Repository", "https://github.com/Mananssehh/BuildWise-Group6")
labeled("Sprint 2 Board", "https://github.com/users/Mananssehh/projects/1/views/1")
paragraph("The repository contains the application, SQL file, tests, diagrams, screenshots, report files, and run instructions. The project board has the finished Sprint 2 work in Done. Items that require the group, client, or instructor are left in To Do.")
figure("screenshots/github_repository.jpg", "Figure 10: BuildWise GitHub Repository", 6.2)
figure("screenshots/github_board_final.jpg", "Figure 11: Final Sprint 2 Project Board", 6.2)

page_break()
section_title("12", "Application Screenshots")
shots = [
    ("01_catalog.png", "Figure 12: Product Catalog"),
    ("02_registration.png", "Figure 13: User Registration"),
    ("04_builder.png", "Figure 14: PC Builder"),
    ("05_compatibility_error.png", "Figure 15: Compatibility Warning"),
    ("06_saved_builds.png", "Figure 16: Saved Builds"),
    ("07_cart.png", "Figure 17: Shopping Cart"),
    ("09_admin.png", "Figure 18: Administrator Product Form"),
    ("10_admin_saved.png", "Figure 19: Saved Administrator Change"),
]
for name, caption in shots:
    figure("screenshots/" + name, caption, 6.25)

section_title("13", "Final Submission Check")
paragraph("Before the group submits, confirm the Sprint 2 coordinator, confirm the three client requirements with Group 7, and add any real instructor feedback. Every group member should submit a PDF with their own name in the file name. The coordinator should print the final report and bring it to class.")

# Add page numbers without changing the simple Sprint 1 body format.
footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = footer.add_run()
fld_begin = OxmlElement("w:fldChar")
fld_begin.set(qn("w:fldCharType"), "begin")
instr = OxmlElement("w:instrText")
instr.set(qn("xml:space"), "preserve")
instr.text = " PAGE "
fld_end = OxmlElement("w:fldChar")
fld_end.set(qn("w:fldCharType"), "end")
run._r.append(fld_begin)
run._r.append(instr)
run._r.append(fld_end)

docx_path = OUT / "Manansseh_Group6_Sprint2.docx"
doc.save(docx_path)
print(docx_path)
