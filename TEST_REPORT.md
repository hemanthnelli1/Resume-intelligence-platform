# Delivery and verification

The baseline was commit `806c531`. The new application replaces the upload and result templates with a React client while retaining Flask, the original skill vocabulary, Gunicorn and a Render path. Local development defaults to SQLite. Docker Compose and the Render deployment use PostgreSQL.

## Local results

| Check | Observed result |
| --- | --- |
| TypeScript and Vite production build | Passed using Node 24. Frontend routes and the Markdown renderer load as separate chunks. |
| Python 3.11, Pytest | 33 passed. Includes generated PDF, DOCX and text fixtures, previews, bad MIME, mismatched content, encrypted and empty scans, size limits, skill aliases, heading detection, weighted scoring, job gaps, CSRF, rate limiting, accounts, cross-user denial, deletion, draft isolation, provider faults, rewrite validation, Render readiness and OCR download integrity. |
| Native Render preflight | Started Gunicorn via `python app.py` on the assigned port under Linux. Readiness reported the expected revision and the pinned OCR download passed checksum verification. The Linux and Windows frontend builds matched. |
| Playwright, local Chrome | Five passed. The overview tour checked console and network errors, all twelve workspace pages at 390 × 844, desktop at 1440 × 960, graph inspection and layouts, theme and search. |
| End-to-end workspace | Passed text upload, processing, saved snapshot, version comparison and restore, job save, simulation, roadmap progress, full five-answer interview, report download and missing-key fallback. |
| Account and editor workflows | Passed registration, journal and application saved across sign-out and login, account deletion, invalid upload and retry, undo/redo, draft reload, template switching, severity filters, print layout and generated PDF buffer. |
| Assistant in browser | Mocked streaming response rendered as Markdown and regenerated. Separate real no-key service test displayed an error. |
| Gemini live | Discovered generation-capable models and streamed a synthetic response via gemini-flash-lite-latest. A second Flask session used synthetic Python and Flask evidence, returned source labels, saved one message and returned a validated single-line rewrite. No candidate records were sent. |
| Groq | Mocked transport, automatic selection and error tests locally. Initial Render smoke testing streamed an evidence-based response but the alphabetically selected model failed strict rewrite validation. The selector now ranks general-purpose models first. See [cause and mitigation](AI_INTEGRATION.md). |
| Semantic mode | A separate Python environment with the existing all-MiniLM-L6-v2 cache produced a semantic cosine result for two synthetic strings. The lightweight container uses sparse lexical vectors. |
| GitHub | Live read-only check of hemanthnelli1/resume-intelligence-platform returned Python and Flask evidence. The portfolio URL returned the creator's site. |
| Packaging | Compose config, Docker image build, Gunicorn and PostgreSQL health checks passed. The smoke test submitted a generated PDF over HTTP, verified a JPEG preview, persisted a match, read state, extracted text from a compressed image-only English PDF using OCR and erased the guest. |
| Dependency checks | npm installation audits and pip-audit reported no known vulnerabilities at the time checked. Ruff undefined-name and unused-import checks passed. |

## Render smoke test

The first release on Render served the expected Git revision and assets. The test verified secure session cookies, PostgreSQL-backed accounts, PDF and scan uploads, previews, DOCX export and reimport, version comparison, scenario changes, roadmap updates, interviews, fresh login, JSON export and account deletion. Shared GitHub API limits prevented a full public repository inspection. A follow-up deployed test confirmed the partial review identified Python and Flask from public project files. The public browser tour passed across all 12 pages. A signed-in session and saved synthetic resume survived the rollout between releases. Test accounts were removed. Groq streamed a response from the general-purpose model. A subsequent change protects numeric values during edits after one numeric example failed validation.

## Evidence and scope

The [home](screenshots/nexhem-home.png), [overview](screenshots/nexhem-overview.png), [graph](screenshots/nexhem-dna.png), [laboratory](screenshots/nexhem-laboratory.png) and [mobile](screenshots/nexhem-mobile.png) captures use the labeled demo fixture. No user screenshots were repurposed as product evidence. The baseline database remains on the original workstation. Its historical rows are excluded from active user profiles.

Changed files include `app.py`, `skills.json`, `.gitignore`, `requirements.txt`, `Procfile`, `render.yaml` and `README.md`. The retired templates and tracked copy of the SQLite file are removed from this branch. New files include `nexhem/` backend modules, `src/` client, `public/mark.svg`, Vite and TypeScript configuration, package manifests, test suites and configuration, screenshots, migration entry point, container files, CI workflow, environment example and engineering guides.

## Release limits

These local checks exclude live provider permissions, real microphone and TTS sessions, exhaustive button or animation review, penetration testing, formal accessibility audits and multi-user load testing. Run `python tests/smoke.py --render` after deployment for the public service check. Additional coverage and operational requirements are tracked in [REQUIREMENTS.md](REQUIREMENTS.md), [SECURITY.md](SECURITY.md) and [DEPLOYMENT.md](DEPLOYMENT.md).
