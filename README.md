# BuildWise — Group 6, Sprint 2

Repository: https://github.com/Mananssehh/BuildWise-Group6

Sprint 2 project: https://github.com/users/Mananssehh/projects/1

A working local PC-parts application with a browser GUI, Python backend, and SQLite database.

## Run without an IDE

Requires Python 3.10+; no third-party Python packages or API keys.

1. Unzip the package and open a terminal inside `BuildWise_Sprint2`.
2. macOS/Linux: `python3 app/server.py` (or `sh run.sh`).
3. Windows: `py -3 app\server.py` (or double-click `run.bat`).
4. Open <http://127.0.0.1:8000> in a browser.
5. Stop with Ctrl+C.

The initial launch creates `app/buildwise.sqlite3` and seeds demo inventory/users. A different port: `python3 app/server.py --port 8080`. Initialize without starting: `python3 app/server.py --init-only`. SQL definitions are in `app/schema.sql`.

## Demo credentials

| Role | Email | Password |
|---|---|---|
| Customer | customer@buildwise.test | BuildWise!2026 |
| Administrator | admin@buildwise.test | BuildWise!2026 |

Create additional customer accounts using Sign Up. These shared credentials are for a local class demo. Public registration cannot create an administrator.

## What works

- Registration, login, logout, two-hour session expiry, customer/admin roles.
- Password hashing, HttpOnly/SameSite cookies, session rotation, CSRF checks, server-side authorization, parameterized SQL.
- Search/filter the seeded component catalog.
- Select and save partial or full PC builds, view saved parts and totals, delete owned builds.
- Check CPU/motherboard sockets and motherboard/RAM type; reject known conflicts.
- Store cart items; change quantities and remove items.
- Administrator product creation and editing, persisted in SQLite.

Payments, AI providers, order processing, curated prebuilt screens, reviews, notifications, comparison metrics, external price feeds, and automated upgrade suggestions are future work. Stock is not reserved by the cart. BIOS, power, cooling, connectors, and physical clearance are not checked. Prices/inventory are sample data.

## Test

`python3 app/test_app.py` (Windows: `py -3 app\test_app.py`).

Eleven integration tests use an isolated temporary database/server. The report also contains ten actual browser screenshots. See `docs/TEST_RESULTS.txt`.

## Demo sequence

1. Show the catalog and CPU filter.
2. Sign up and show the customer navigation.
3. Open PC Builder; select AMD Ryzen 5 7600, MSI B650, and DDR5 RAM.
4. Select ASUS B760 temporarily to demonstrate a socket conflict.
5. Restore MSI B650, name and save the build.
6. Open Saved Builds to show database persistence.
7. Add catalog parts to My Cart; update quantities.
8. Log out; show that personal pages require login.
9. Log in as administrator and create/edit a product.
10. Run the tests.

## Project structure

- `app/server.py` — HTTP API, authentication, persistence, validation.
- `app/index.html` — responsive GUI and navigation.
- `app/schema.sql` — six tables, constraints, foreign keys, indexes.
- `app/test_app.py` — integration tests.
- `docs/diagrams/` — revised context/activity/use-case/database/class diagrams.
- `docs/screenshots/` — implemented pages captured from the running app.
- `docs/SPRINT2_BOARD.html` — local board preview, not a GitHub project.
- `docs/SPRINT2_TASKS.csv` — tasks and proposed assignments.
- `docs/GITHUB_SUBMISSION.md` — publication and final submission steps.
- `docs/Manansseh_Group6_Sprint2.pdf` / `.docx` — report.

## Final information the group must verify

The package is complete for the supplied local implementation scope. The GitHub repository and Sprint 2 project have been created. The group still needs to confirm a rotated Sprint 2 coordinator, actual task assignments, three client requirements, and any instructor feedback. The report explicitly marks these rather than fabricating them.

Sprint 1 listed Goal Setter, AI Nutrition Recommendation, and Period Tracking as client features. They are preserved as unconfirmed scope items; the last two do not clearly fit PC commerce.

## Reset or configure

To reset the demo, stop the server and delete `app/buildwise.sqlite3`; relaunch to reseed. This deletes local demo data. For a separate persistent file, set `BUILDWISE_DB` to its absolute path before starting. If using HTTPS behind a configured deployment, set `BUILDWISE_SECURE_COOKIE=1`.

The default localhost server is a classroom prototype. Public hosting requires production server/security work, including login throttling, email verification, password recovery, proper admin provisioning, and monitoring. No deployment is included.
