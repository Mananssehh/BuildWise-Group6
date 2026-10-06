from pathlib import Path
import sys,json,sqlite3,re
from xml.sax.saxutils import escape
from docx import Document
from docx.shared import Inches,Pt,RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.platypus import SimpleDocTemplate,BaseDocTemplate,PageTemplate,Frame,Paragraph,Spacer,Table,TableStyle,Image,PageBreak,KeepTogether
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY,TA_CENTER
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from report_content import UC,NEXT
ROOT=Path('deliverables/BuildWise_Sprint2'); OUT=ROOT.parent
FONT='/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV',FONT+'DejaVuSans.ttf'));pdfmetrics.registerFont(TTFont('DVB',FONT+'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFontFamily('DV',normal='DV',bold='DVB',italic='DV',boldItalic='DVB')
styles=getSampleStyleSheet(); styles.add(ParagraphStyle('BodyBW',fontName='DV',fontSize=9.5,leading=14,alignment=TA_JUSTIFY,spaceAfter=9));styles.add(ParagraphStyle('H1BW',fontName='DVB',fontSize=17,leading=22,textColor=colors.HexColor('#18343b'),spaceBefore=10,spaceAfter=14));styles.add(ParagraphStyle('H2BW',fontName='DVB',fontSize=12,leading=17,spaceBefore=10,spaceAfter=10));styles.add(ParagraphStyle('CaptionBW',fontName='DV',fontSize=8,leading=11,alignment=TA_CENTER,spaceAfter=10));styles.add(ParagraphStyle('CellBW',fontName='DV',fontSize=8,leading=11));styles.add(ParagraphStyle('TitleBW',fontName='DVB',fontSize=29,leading=38,alignment=TA_CENTER,textColor=colors.HexColor('#18343b'),spaceAfter=18));styles.add(ParagraphStyle('CenterBW',fontName='DV',fontSize=12,leading=19,alignment=TA_CENTER,spaceAfter=12))
doc=Document();sec=doc.sections[0];sec.top_margin=Inches(.75);sec.bottom_margin=Inches(.7);sec.left_margin=sec.right_margin=Inches(.7)
normal=doc.styles['Normal'];normal.font.name='Arial';normal.font.size=Pt(10);normal.paragraph_format.space_after=Pt(7);normal.paragraph_format.line_spacing=1.15
footer=sec.footer.paragraphs[0];footer.alignment=WD_ALIGN_PARAGRAPH.CENTER;footer.add_run('BuildWise · Group 6 · Sprint 2 | Page ')
fld=OxmlElement('w:fldSimple');fld.set(qn('w:instr'),'PAGE');footer._p.append(fld)
header=sec.header.paragraphs[0];header.text='CSC 4350/6350 · Software Engineering';header.alignment=WD_ALIGN_PARAGRAPH.RIGHT
story=[]
def para(s,highlight=False):
 text=escape(s).replace('\n','<br/>');
 if highlight:text='<font backColor="#fff1aa">'+text+'</font>'
 story.append(Paragraph(text,styles['BodyBW']))
 p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY;r=p.add_run(s)
 if highlight:
  from docx.enum.text import WD_COLOR_INDEX
  r.font.highlight_color=WD_COLOR_INDEX.YELLOW
 return p

def heading(s,level=1):story.append(Paragraph(escape(s),styles['H1BW' if level==1 else 'H2BW']));doc.add_heading(s,level=level)
def page():story.append(PageBreak());doc.add_page_break()
def table(headers,rows,widths=None):
 data=[[Paragraph(escape(str(v)),styles['CellBW']) for v in row] for row in [headers]+rows]
 t=Table(data,colWidths=widths,repeatRows=1,hAlign='CENTER');t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#dce8d2')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.4,colors.HexColor('#c9d5cb')),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7)]));story.extend([t,Spacer(1,12)])
 dt=doc.add_table(rows=1, cols=len(headers));dt.style='Table Grid';dt.alignment=WD_TABLE_ALIGNMENT.CENTER
 for c,h in zip(dt.rows[0].cells,headers):c.text=str(h)
 for row in rows:
  for c,v in zip(dt.add_row().cells,row):c.text=str(v)
 doc.add_paragraph()
def figure(file,caption,maxheight=440):
 from PIL import Image as PILImage
 p=ROOT/'docs'/file;w,h=PILImage.open(p).size;scale=min(510/w,maxheight/h)
 story.extend([Image(str(p),width=w*scale,height=h*scale,hAlign='CENTER'),Paragraph(escape(caption),styles['CaptionBW'])]);dp=doc.add_paragraph();dp.alignment=WD_ALIGN_PARAGRAPH.CENTER;dp.add_run().add_picture(str(p),width=Inches(min(6.8,6.8*w*scale/510)));cp=doc.add_paragraph(caption);cp.alignment=WD_ALIGN_PARAGRAPH.CENTER

story.extend([Spacer(1,95),Paragraph('BuildWise',styles['TitleBW']),Paragraph('Sprint 2 Report',styles['TitleBW']),Paragraph('PC Parts E-Commerce and PC Building Application',styles['CenterBW']),Spacer(1,20)])
p=doc.add_paragraph('BuildWise\nSprint 2 Report',style='Title');p.alignment=WD_ALIGN_PARAGRAPH.CENTER
p=doc.add_paragraph('PC Parts E-Commerce and PC Building Application');p.alignment=WD_ALIGN_PARAGRAPH.CENTER
for s in ['CSC 4350/6350 · Software Engineering','Fall 2026 · Group 6 · Client Group 7','Manansseh Addae','Mario Cardenas · Jason Kim · Timothy Kindell\nAntonio Scott · Manansseh Addae','Submission date: October 6, 2026']:
 story.append(Paragraph(escape(s).replace('\n','<br/>'),styles['CenterBW']));p=doc.add_paragraph(s);p.alignment=WD_ALIGN_PARAGRAPH.CENTER
story.append(Spacer(1,30));para('Prepared from the supplied Sprint 1 report and Sprint 2 assignment. This report identifies actual implemented behavior and distinguishes proposed planning, pending client confirmation, and future integrations.')
page();heading('Table of Contents')
toc=TableOfContents();toc.levelStyles=[ParagraphStyle('TOC1',fontName='DV',fontSize=10,leading=16,leftIndent=0,spaceBefore=5),ParagraphStyle('TOC2',fontName='DV',fontSize=9,leading=13,leftIndent=15)];story.append(toc)
p=doc.add_paragraph();field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'TOC \\o "1-2" \\h \\z \\u');p._p.append(field)
for title in ['Submission status and revision log','Section 1: Planning and Scheduling','Section 2: Revised Problem Statement','Section 3: Context Diagram','Section 4: Activity Diagrams','Section 5.1: Use Cases','Section 5.2: Requirements','Section 5.3: Use Case Diagrams','Section 6: Database Management','Section 7: Implementation','Section 8: GitHub and Implementation Screenshots','Appendix A: Demonstration and submission checklist']:
 doc.add_paragraph(title)
page();heading('Submission status and revision log')
para('The prototype implements registration, login, logout, two-hour sessions, customer/admin roles, searchable product inventory, manual saved PC builds, a persistent cart, and administrator product creation/editing. Python standard-library code and SQLite are included; no API keys, paid services, IDE, or third-party Python packages are required to run the application.')
para('No instructor feedback, confirmed client response, team activity history, or previous coordinator identity was supplied. A new private GitHub repository and Sprint 2 project have now been created for this package. Proposed assignments below are planning suggestions, not evidence that named members completed those tasks. Mario Cardenas is a proposed Sprint 2 coordinator only; the group must confirm a different coordinator from Sprint 1. GitHub source publication and project-board evidence are included in Section 8.')
table(['Sprint 1 item','Sprint 2 revision'],[
['Broad features without testable boundaries','Added actors, alternate/exception paths, pre/postconditions, numbered requirements, and implementation status.'],
['Context diagram with unlabeled connections','Added directional data exchanges and email-provider boundary; identified future external services.'],
['Dense end-to-end activity diagram','Separated account/session and build-saving workflows with clear decisions and failure paths.'],
['Client features listed without connection to PC commerce','Preserved all three as pending client confirmation and recorded the scope mismatch.'],
['No database design or working source supplied','Added six implemented tables, keys/constraints, SQL scripts, GUI/API/database code, and executable checks.'],
['No verified implementation evidence','Added backend test results and screenshots from the running application.']],[140,370])
para('Yellow highlighting in Section 2 identifies added or materially refined problem-statement text. These revisions come from analysis of the provided materials; they are not attributed to instructor feedback that was not supplied.')
page();heading('Section 1: Planning and Scheduling')
para('This table covers Sprint 2 only. Tasks and assignees are proposed for group review. Durations are estimates; they are not recorded hours worked. The generated artifacts have been verified separately from these proposed member assignments.')
table(['Proposed assignee','Sprint 2 task','Estimated duration','Dependency','Due / evaluation'],[
['Mario Cardenas (proposed coordinator)','Coordinate Sprint 2 and verify account-management demo','4 hours','Confirm coordinator rotation; application','Oct 6 before class / group review pending'],
['Timothy Kindell','Review revised problem statement and ten use cases','4 hours','Sprint 1 feature list; client response','Oct 6 before class / draft provided'],
['Jason Kim','Review context and use case diagrams','3 hours','Actors; ten use cases','Oct 6 before class / diagrams provided'],
['Antonio Scott','Review activity diagrams and database design','4 hours','Workflow; implementation scope','Oct 6 before class / diagrams and SQL provided'],
['Manansseh Addae','Review ten requirements, assemble report, run demo and upload','4 hours','Code; diagrams; screenshots; group GitHub','Oct 6 before class / source published']],[80,145,60,105,120])
para('Sprint 2 sequence: validate scope and client requirements; refine the problem statement; define use cases and requirements; design diagrams and database; implement and test the selected workflows; capture screenshots; publish code and project board; review and submit. Source publication and project-board setup are complete; client confirmation and final group review remain pending.')
para('The assignment deadline is the 6th before class, with a stated 24-hour late-submission option carrying a 10% deduction. Each member must submit their own named PDF. The coordinator must also print a copy and submit it before class.')
page();heading('Section 2: Revised Problem Statement')
heading('2.1 Product features and client requirements',2)
para('BuildWise retains the twelve product features from Sprint 1: user management; AI-assisted product search; product catalog; PC build suggestions; checkout/payment; prebuilt parts lists; reviews/ratings; admin dashboard; notifications/email; performance comparison; upgrade recommendations; and external lower-price discovery.')
table(['Client feature from Sprint 1','Sprint 2 treatment'],[['Goal Setter','Pending confirmation. A PC budget/savings goal is a proposed domain-aligned interpretation.'],['AI Nutrition Recommendation','Pending confirmation. Nutrition is outside the described PC-commerce domain; do not treat its inclusion as approved scope.'],['Period Tracking','Pending confirmation. This introduces unrelated sensitive health data; requirements and necessity must be confirmed before implementation.']],[170,340])
para('Group 7 must confirm or replace these three requirements. This report does not claim that the client was contacted. Full specifications for the remaining five use cases may be written in Sprint 3, as permitted by the Sprint 2 instructions.')
heading('2.2 Improved problem statement',2)
para('BuildWise is an e-commerce and PC-building application that helps customers find, compare, select, and eventually purchase PC components. Its intended users are first-time PC builders, enthusiasts, and people upgrading existing computers. These users must evaluate cost, component specifications, availability, and compatibility, often by moving between separate stores, comparison tools, and review sites.')
para('BuildWise provides one workspace for searching a component catalog, planning a PC build, saving component selections, and organizing a cart. In Sprint 2, customers can register, log in, log out, and return to database-persisted builds and cart items. Administrators use the same authentication system but receive server-enforced access to product creation and editing.',True)
para('The Sprint 2 compatibility checker is deliberately limited to CPU/motherboard socket matching and motherboard/RAM generation matching. It rejects those known conflicts when a customer saves a build. It does not certify BIOS support, available connectors, PSU capacity, cooling, or physical clearance. Partial builds are allowed and are identified by their actual selected components.',True)
para('The complete product roadmap includes grounded AI-assisted search and build suggestions, curated prebuilt lists, moderated reviews, sourced performance comparisons, order/payment processing, notifications, upgrade recommendations, and permitted external-price discovery. These features are specified or scheduled for later work; the Sprint 2 prototype does not simulate completed payments or claim to use a live AI or retailer service.',True)
para('The proposed architecture uses a browser GUI, a Python HTTP backend, and a relational SQLite database. The database stores customer/admin accounts, hashed passwords, sessions, products, saved builds, build components, and cart items. Parameterized SQL, server-side validation, CSRF checks, session expiration, and ownership restrictions protect the implemented workflows.',True)
para('The Sprint 1 comparison set includes PCPartPicker, Micro Center, Newegg, and Amazon. BuildWise’s project objective is to combine guided parts selection and PC-commerce workflows in one application. This is a project positioning statement, not a verified claim that these services lack particular capabilities. The technical challenge is coordinating account security, relational data, compatibility rules, external data, and future AI/payment integrations.')
para('Client-proposed Goal Setter, AI Nutrition Recommendation, and Period Tracking remain unresolved scope items. The team must obtain three confirmed requirements from Group 7 and assess their relationship to BuildWise before adding final functionality or health-data storage.',True)
page();heading('Section 3: Context Diagram')
para('Figure 1 defines the full planned system boundary. Customers and administrators interact with BuildWise. Payment, AI, external product, and email services are external actors planned for later integration. The internal SQLite database is not shown as an external entity. Directional arrows identify requests and returned information.')
figure('diagrams/context.png','Figure 1. Revised context diagram with explicit data flows.',510)
page();heading('Section 4: Activity Diagrams')
para('The revised activity diagrams isolate two implemented workflows instead of showing the entire roadmap on one dense page. Validation failures return to an actionable correction step; successful paths show persistence and completion.')
figure('diagrams/activity_auth.png','Figure 2. Registration, authentication state, and session termination.',560)
page();heading('4.1 Save-build workflow',2);figure('diagrams/activity_build.png','Figure 3. Build selection, conflict detection, server revalidation, and persistence.',580)
page();heading('Section 5.1: Use Cases')
para('The project inventory contains fifteen use cases. UC-01 through UC-10 are specified fully in this sprint, including user management. UC-11 through UC-15 are identified for later specifications. An implemented feature is not the same as a fully completed future use case; the status column below shows that distinction.')
table(['ID','Use case','Sprint 2 status'],[[u['id'],u['name'],u['status']] for u in UC]+[[i,n,'Future specification; '+s] for i,n,s in NEXT],[48,190,272])
for u in UC:
 page();heading(u['id']+': '+u['name'],2)
 for label,key in [('Use Case no.','id'),('Use Case Name','name'),('Actors','actors'),('Description','description'),('Alternate Path','alternate'),('Exception Path','exception'),('Pre-condition','pre'),('Post-condition','post'),('Implementation status','status')]:
  para(label+': '+u[key])
page();heading('Section 5.2: Requirements')
para('The following ten requirement records map one-to-one to the ten detailed use cases. Each record includes the assignment’s required fields. Numbered subrequirements make behavior testable. Future requirements are design specifications and are not represented as implemented code.')
for n,u in enumerate(UC,1):
 heading('R-'+str(n).zfill(2)+': '+u['name'],2)
 for label,value in [('Requirement number','R-'+str(n).zfill(2)),('Use Case number',u['id']),('Introduction',u['intro']),('Inputs',u['inputs']),('Requirements Description',u['requirements']),('Outputs',u['outputs']),('Implementation status',u['status'])]:para(label+': '+value)
 if n!=len(UC):page()
page();heading('Section 5.3: Use Case Diagrams')
para('Figures 4–7 cover four use cases: UC-01/R-01 user management, UC-02/R-02 catalog search, UC-03/R-03 PC planning, and UC-07/R-07 administration. Actors are outside a rectangular system boundary, use cases are ovals, and dashed dependency arrows label included or optional behavior. The assignment refers to “includes” and “excludes”; the diagrams use UML include and extend relationships. Extend represents optional behavior under a stated condition.')
figure('diagrams/uc_user.png','Figure 4. User registration, login, credential validation, and logout.',380)
page();heading('5.3.1 Catalog and PC planning diagrams',2);figure('diagrams/uc_catalog.png','Figure 5. Browsing includes product retrieval; filtering is an optional extension.',300);figure('diagrams/uc_build.png','Figure 6. Saving includes compatibility checks; deleting is a separate owner action.',300)
page();heading('5.3.2 Product administration diagram',2);figure('diagrams/uc_admin.png','Figure 7. Product management includes validation; editing is an optional specialization.',420)
page();heading('Section 6: Database Management')
heading('6.1 Selected DBMS and implementation scope',2)
para('SQLite is the selected relational DBMS. It is included with Python’s sqlite3 module, creates a portable local database file, and supports the keys, constraints, indexes, and transactions needed for this classroom prototype. Foreign-key enforcement is enabled on each connection. This prototype is intended for local demonstration rather than public production hosting.')
para('The six implemented tables support user management (UC-01), catalog search (UC-02), saved builds (UC-03), cart operations within checkout (UC-04), and product administration (UC-07). Therefore the database covers more than the four selected major use cases requested by the assignment. app/schema.sql contains executable table/index definitions; server.initialize() seeds demonstration records.')
figure('diagrams/database.png','Figure 8. Implemented entities, keys, and relationship cardinalities.',405)
page();heading('6.2 Implemented tables and attributes',2)
table(['Table','Attributes and SQL types','Keys and constraints'],[
['users','id INTEGER; name TEXT; email TEXT; password_hash TEXT; role TEXT; created_at TEXT','PK id; email UNIQUE COLLATE NOCASE; role customer/admin; required fields NOT NULL; timestamp default CURRENT_TIMESTAMP.'],
['sessions','token_hash TEXT; user_id INTEGER (nullable); csrf_token TEXT; expires_at INTEGER','PK token_hash; FK user_id → users.id ON DELETE CASCADE; nullable owner permits pre-login CSRF sessions.'],
['products','id INTEGER; name TEXT; category TEXT; price_cents INTEGER; stock INTEGER; socket TEXT (nullable); memory_type TEXT (nullable); description TEXT; active INTEGER','PK id; price/stock ≥ 0; active 0/1. Backend constrains category; integer-cent prices avoid floating point totals.'],
['builds','id INTEGER; user_id INTEGER; name TEXT; created_at TEXT','PK id; FK user_id → users.id ON DELETE CASCADE; name and owner required.'],
['build_items','build_id INTEGER; product_id INTEGER; category TEXT','Composite PK (build_id, category); FK build_id → builds.id ON DELETE CASCADE; FK product_id → products.id. One component per category.'],
['cart_items','user_id INTEGER; product_id INTEGER; quantity INTEGER','Composite PK (user_id, product_id); FK user_id → users.id ON DELETE CASCADE; FK product_id → products.id; quantity CHECK 1–10.']],[65,245,200])
para('Relationships: a user has zero or more sessions, builds, and cart rows; a build contains one to seven items through application validation; a product may appear in many build items or cart rows. Products referenced by saved data are not hard-deleted through the implemented interface. Indexes on product category, build owner, and session expiry support common queries.')
heading('6.3 Planned database extensions',2)
table(['Future table','Proposed attributes / keys'],[
['orders / order_items','orders: id INTEGER PK, user_id INTEGER FK, status TEXT, total_cents INTEGER, payment_ref TEXT UNIQUE, created_at TEXT. order_items: order_id INTEGER FK, product_id INTEGER FK, quantity INTEGER, unit_price_cents INTEGER; composite PK (order_id, product_id).'],
['prebuilt_lists / prebuilt_items','prebuilt_lists: id INTEGER PK, title TEXT, description TEXT, intended_use TEXT. prebuilt_items: list_id INTEGER FK, product_id INTEGER FK, category TEXT; PK (list_id, category).'],
['reviews','id INTEGER PK, user_id INTEGER FK, product_id INTEGER FK, rating INTEGER CHECK 1–5, body TEXT, moderation_status TEXT, created_at TEXT; UNIQUE(user_id, product_id).'],
['notifications / notification_preferences','notifications: id INTEGER PK, user_id INTEGER FK, event_id TEXT, channel TEXT, message TEXT, delivery_status TEXT, retry_count INTEGER, read_at TEXT; UNIQUE(user_id, event_id, channel). Preferences keyed by user_id.'],
['product_metrics / external_listings','product_metrics: id INTEGER PK, product_id INTEGER FK, metric TEXT, value REAL, unit TEXT, source TEXT, measured_at TEXT. external_listings: id INTEGER PK, product_id INTEGER FK, source_url TEXT, condition TEXT, price_cents INTEGER, shipping_cents INTEGER, fetched_at TEXT.']],[115,395])
para('These future tables are design proposals, not created by the Sprint 2 SQL script. Tables for AI nutrition or period tracking are intentionally not designed until Group 7 confirms their need, boundaries, and sensitive-data requirements. Goal tracking may use a future user-owned budget-goal table after client confirmation.')
page();heading('Section 7: Implementation')
heading('7.1 Architecture and class/module design',2)
para('The GUI uses HTML, CSS, and JavaScript in app/index.html. Its fetch requests send JSON to a Python ThreadingHTTPServer. The Handler class validates requests and runs parameterized SQL with sqlite3. sqlite3 transaction contexts commit successful writes and roll back failed writes. The selected implementation provides frontend, application logic, and database integration for user management, catalog browsing, and saved builds, with additional cart and admin functionality.')
figure('diagrams/classes.png','Figure 9. Actual frontend, request handler, helpers, and database module design.',400)
heading('7.2 Source structure',2)
para('app/server.py — backend, account/session management, API routes, validation, seeding, and compatibility logic. app/index.html — all GUI pages and navigation. app/schema.sql — reproducible database DDL. app/test_app.py — isolated integration tests. run.sh / run.bat — command-line startup. README.md — setup/demo instructions. docs/ — diagrams, screenshots, report support, and task-board material.')
page();heading('7.3 User management and security behavior',2)
para('Registration collects name, email, and password. Public registration always assigns customer role, regardless of any submitted role field. Password hashes use a random 16-byte salt and PBKDF2-HMAC-SHA256. The database stores a hash of each random session token, with a separate CSRF token and two-hour expiration. Login and registration rotate sessions. Logout deletes the authenticated token and starts an anonymous session. Authenticated queries read the user ID from the server-side session, not a caller-supplied owner field.')
para('The administrator account is seeded only for local demonstration. Its credentials are documented below. Administrator endpoints enforce role checks even if a caller bypasses the GUI. When an HTTPS deployment is configured, BUILDWISE_SECURE_COOKIE=1 adds Secure to cookies. The classroom server binds to localhost by default; it is not a hardened public web service. Email verification, password reset, login throttling, session cleanup scheduling, and administrator credential provisioning remain production-hardening work.')
heading('7.4 How to compile and run without an IDE',2)
para('Prerequisite: Python 3.10 or newer installed and available as python3 on macOS/Linux or py -3 on Windows. Python executes the application directly; there is no separate compilation stage and no third-party package installation. Unzip BuildWise_Group6_Sprint2.zip, open a terminal inside BuildWise_Sprint2, and run: python3 app/server.py. Windows equivalent: py -3 app\\server.py. Then open http://127.0.0.1:8000 in a browser. Stop the server with Ctrl+C.')
para('Optional startup scripts: sh run.sh on macOS/Linux; run.bat on Windows. A different port can be selected with python3 app/server.py --port 8080. For database initialization only, run python3 app/server.py --init-only. The initial launch creates app/buildwise.sqlite3 and seeds sample products and demo users. BUILDWISE_DB can select a different database path.')
table(['Local demo role','Username','Password'],[['Customer','customer@buildwise.test','BuildWise!2026'],['Administrator','admin@buildwise.test','BuildWise!2026']],[100,235,175])
para('All seed inventory and prices are demonstration data. The application does not collect payment credentials or execute purchases. No host link is required for the supplied local-run option. If the group later chooses cloud hosting, the report must include its actual host link and demonstration credentials.')
heading('7.5 Database communication evidence',2)
para('Registration writes users and sessions; PC Builder writes builds and build_items; cart controls write cart_items; Admin writes products. Saved Builds and My Cart read persisted owner records from the database. Browser screenshots show successful save/update messages and the resulting records. Integration tests use a separate temporary SQLite file so test changes do not alter the demonstration database.')
page();heading('7.6 Validation results',2)
para('Run the included backend checks with python3 app/test_app.py (Windows: py -3 app\\test_app.py). The test runner launches an isolated local server with a temporary database and shuts it down after the tests. The verification run on October 6, 2026 completed eleven tests successfully.')
table(['Check','Observed result'],[
['Registration, role, password storage','PASS: persisted account has customer role even when admin is submitted; password is stored as a salted hash.'],['Duplicate registration','PASS: duplicate email returns HTTP 409.'],['Input validation and login','PASS: short registration password rejected; incorrect login denied; correct login accepted.'],['Logout and private data','PASS: private build endpoint returns HTTP 401 after logout.'],['CSRF enforcement','PASS: state-changing request without token returns HTTP 403.'],['Catalog filtering / SQL input','PASS: CPU filter returns two demo CPUs; injection-like search is treated as text.'],['Build persistence and ownership','PASS: build and three items persist; another user cannot delete it; owner deletion succeeds.'],['Compatibility and category validation','PASS: mismatched CPU socket, RAM type, and duplicate component category are rejected.'],['Cart update, removal, limits','PASS: correct subtotal, quantity cap rejection, and removal.'],['Admin authorization and product write','PASS: customer denied; administrator creates product and sees persisted result.'],['Session expiry','PASS: expired session denied access to the cart.']],[170,340])
ui=Path('ui_test_result.txt')
if ui.exists():para(ui.read_text().strip())
heading('7.7 Limitations and remaining scope',2)
para('Payments/order processing, AI calls, automated build suggestions, reviews, prebuilt-list screens, notifications, external scraping, performance comparisons, and upgrade suggestions are not implemented in this sprint. Saved builds can be created, viewed, and deleted but not edited. Compatibility covers only socket and memory type. The cart does not reserve stock. The product catalog is seeded sample data, and saved-build totals use current catalog prices rather than a purchase-price snapshot. These boundaries are visible in the GUI and reflected in use-case status.')
page();heading('Section 8: GitHub and Implementation Screenshots')
heading('8.1 Repository and project-board status',2)
para('Actual GitHub repository URL: https://github.com/Mananssehh/BuildWise-Group6. Project board: https://github.com/users/Mananssehh/projects/1/views/1. The application source, SQL, test code, diagrams, screenshots, and reports are committed to main. A private GitHub Project is linked to this repository, with To Do, In Progress, and Done columns. No existing Sprint 1 GitHub Project was supplied, so a new Sprint 2 project was created. The group may link or transfer this work to its earlier project if required by the instructor.')
para('The actual project contains thirteen Sprint 2 cards. At completion, nine artifact/publishing tasks are Done and four group-confirmation/submission tasks remain To Do. In Progress is retained as an available status. Card titles identify proposed reviewers or owners; they do not claim past member contributions. docs/SPRINT2_TASKS.csv mirrors the final task inventory and docs/SPRINT2_BOARD.html is an optional local preview.')
table(['Board column','Tasks'],[['To Do','Confirm three client features; verify coordinator rotation and member assignments; incorporate actual instructor feedback; final group review, individual submissions, and printing.'],['In Progress','No task remains in progress after source/report publication. The evidence-capture task was In Progress during the screenshot shown below.'],['Done','Application source; database SQL; revised diagrams; ten use cases; ten requirement records; verification; screenshots; GitHub source publication; final report and evidence package.']],[95,415])
heading('8.1.1 GitHub evidence',2)
figure('screenshots/github_repository.jpg','GitHub evidence A. Actual private repository with committed source and documentation.',400)
page(); heading('8.1.2 Sprint 2 project evidence',2)
figure('screenshots/github_board_inprogress.jpg','GitHub evidence B. Actual board during report publication: four To Do, one In Progress, eight Done.',480)
finalshot=ROOT/'docs/screenshots/github_board_final.jpg'
if finalshot.exists():
 page(); heading('8.1.3 Final Sprint 2 board',2); figure('screenshots/github_board_final.jpg','GitHub evidence C. Final board: four To Do group-confirmation tasks and nine Done artifacts.',480)
page(); heading('8.2 Screenshot coverage',2)
para('The following screenshots were captured from the running local application, not generated mockups. Header navigation is visible on each page. Pages include the catalog, signup form, successful registration, builder, compatibility error, saved builds, cart, logged-out login screen, admin inventory, and successful admin save. Actual GitHub repository and board screenshots are included above.')
shots=[('01_catalog','Catalog and navigation; sample inventory from SQLite.'),('02_registration','Sign-up form with name, email, and password fields.'),('03_registration_success','Successful account creation and authenticated customer navigation.'),('04_builder','PC builder with selected components and computed parts total.'),('05_compatibility_error','CPU/motherboard socket conflict displayed before saving.'),('06_saved_builds','Saved build and component records read from the database.'),('07_cart','Persistent cart with quantity update and recalculated subtotal.'),('08_logout_login','Logout confirmation and returned login screen.'),('09_admin','Administrator navigation and product-management form.'),('10_admin_saved','Successful persisted administrator product update.')]
for i,(name,caption) in enumerate(shots,10):
 p=ROOT/'docs/screenshots'/ (name+'.png')
 if p.exists():page();heading('8.2.'+str(i-9)+' '+caption.split(';')[0],2);figure('screenshots/'+name+'.png','Figure '+str(i)+'. '+caption,580)
page();heading('Appendix A: Demonstration and submission checklist')
heading('A.1 Classroom demonstration',2)
para('1. Run the application from a terminal and open its local URL. 2. Show the catalog and filter it to CPU. 3. Create a customer account and show authenticated navigation. 4. Open PC Builder; select the AMD CPU, AM5 motherboard, and DDR5 RAM. 5. Temporarily select the Intel motherboard to demonstrate a conflict; restore AM5 and save. 6. Open Saved Builds and show the persisted parts. 7. Add a product to the cart, change quantity, and show the subtotal. 8. Log out and show that private pages require login. 9. Log in as the demo administrator, edit product stock, and show the saved change. 10. Run the integration tests.')
heading('A.2 Final submission steps',2)
para('Before uploading the PDF: confirm the Sprint 2 coordinator differs from Sprint 1; replace proposed assignments with the group’s real plan if needed; obtain Group 7’s three requirements; incorporate any actual instructor feedback; review the included GitHub repository and project evidence. The remaining group/client facts cannot be established from the supplied files alone.')
para('Submit Manansseh_Group6_Sprint2.pdf for Manansseh’s individual upload. Other members should use their own name in the filename, as required. Every member must submit. The coordinator should print the final report and bring it before class. The editable Word document is included for last-mile changes; refresh its table of contents after edits.')
heading('A.3 Source materials',2)
para('1. Supplied “Sprint 2.html.zip”: assignment instructions and grading categories. 2. Supplied “Manansseh_Group6_Sprint1 (1).docx”: project identity, team members, twelve product features, three listed client features, and existing context/activity diagrams. 3. Included BuildWise source, SQL, executed test output, and local browser screenshots: implementation evidence for this sprint.')

class Report(BaseDocTemplate):
 def __init__(self,path):
  super().__init__(str(path),pagesize=(612,792),leftMargin=51,rightMargin=51,topMargin=54,bottomMargin=48,title='BuildWise Group 6 Sprint 2',author='Manansseh Addae')
  self.addPageTemplates(PageTemplate(id='main',frames=[Frame(51,48,510,690,id='f',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0)],onPage=self.decorate))
 def decorate(self,c,d):
  c.setFont('DV',8);c.setFillColor(colors.HexColor('#63756b'));c.drawString(51,764,'CSC 4350/6350 · Software Engineering');c.drawRightString(561,764,'BuildWise · Group 6');c.line(51,40,561,40);c.drawString(51,27,'Fall 2026 · Sprint 2');c.drawRightString(561,27,f'Page {d.page}')
 def afterFlowable(self,f):
  if isinstance(f,Paragraph) and f.style.name in ['H1BW','H2BW']:
   text=f.getPlainText()
   if text=='Table of Contents':return
   level=0 if f.style.name=='H1BW' else 1
   # Keep TOC short: include section/subsection headings, not ten UC/R record headings.
   if text.startswith(('UC-','R-')):return
   key='h'+str(self.seq.nextf('heading'));self.canv.bookmarkPage(key);self.notify('TOCEntry',(level,text,self.page,key))
Report(OUT/'Manansseh_Group6_Sprint2.pdf').multiBuild(story)
settings=doc.settings.element;update=OxmlElement('w:updateFields');update.set(qn('w:val'),'true');settings.append(update)
doc.save(OUT/'Manansseh_Group6_Sprint2.docx')
print('Created PDF and DOCX')
