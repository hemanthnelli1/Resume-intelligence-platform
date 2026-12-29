> Historical document for the first release. See the [current redesign review](REDESIGN_REVIEW.md) and [test report](TEST_REPORT.md) for current behavior.

# Requirements and verification matrix

The section numbers follow the supplied NEXHEM brief. Each row groups the related acceptance criteria. **Checked** means the stated workflow was exercised. **Partial** identifies narrower implementation or verification. Neither label certifies a production release. B = [backend tests](tests/test_platform.py), W = [browser tests](tests/workspace.spec.ts), D = [container smoke](tests/smoke.py), L = live integration, V = visual or code review. [Test report](TEST_REPORT.md) records the evidence and outstanding work.

| ID | Requirement and implementation | Verification and limits |
| --- | --- | --- |
| 01 | NEXHEM, HEMIX AI, tagline, creator, functioning connected workspaces in `src` and Flask | Checked W, V. Product quality remains a design judgment. |
| 02 | Baseline inspection, feature branch, retained legacy data, implementation, real empty/error states and tracking | Checked V, B, W. No claim of universal interaction coverage. |
| 03 | Inspect existing scores, forms, provider, dependencies, UX, validation, data and deployment before replacement | Checked V in [audit](AUDIT.md). Production logs unavailable. |
| 04 | Link education, work, skills, projects, certifications, achievements, roles, repositories, learning and interviews | Partial B, W. Resume evidence plus workspace overlays in DNA. Associations are explicit rules and mentions, not verified qualifications. |
| 05 | React/TypeScript, Flask, SQLAlchemy, PostgreSQL/SQLite, worker pool, SSE, optional local encoder, document and provider services | Checked B, W, D, L. Native CSS, SVG, Canvas and React context keep the build lean. No mandatory Redis, pgvector, WebSockets, Three.js, component framework or separate model host. |
| 06 | Dark and light palette, local fonts, custom NH node mark, neural core, layered responsive panels, icon states | Checked W, V. Individual contrast combinations still need formal audit. |
| 07 | Landing, sample Career DNA, animated particles, interactive sample edit, feature tour, architecture, privacy, creator and verified links | Checked W, V. Explore demo invokes actual analysis. Hero category examples use labeled fixture data. |
| 08 | Collapsible navigation, profile, search and command palette, breadcrumbs, version switcher, AI status, review queue, mobile drawer and persistent assistant entry | Checked W, V. Single personal workspace per account with selectable snapshots. |
| 09 | Readiness, ATS, role and skill fit, evidence, interview, versions, next actions, activity, progress, radar, rings, heatmap and history | Checked W, V. Deterministic metrics and missing states. Practice measures response signals only. |
| 10 | PDF, DOCX, TXT, paste, drag/drop, validation, retry, cancellation, document previews and nine server processing stages | Partial B, W, D. Scanned and encrypted errors tested. Image-only English OCR verified in Docker. Native Flask needs installed language data. Abort is best effort during a running operation. DOCX preview uses extracted text. |
| 11 | X-Ray review of verbs, repetition, unsupported claims, outcomes, style, sections, gaps, strengths, vague terms and parsing risks, severity selection, line evidence, advice and confidence | Checked B, W, V. Highlighting is on extracted text. Keyword gaps link to role evidence where detectable. Other findings show the selected target by name. |
| 12 | Configurable weighted, explainable ATS estimate separate from job signals, limitations, missing data and score comparison | Checked B, W. [Formula](ARCHITECTURE.md). Years alignment uses explicit durations only. |
| 13 | Category graph, project/experience/certification evidence, related technologies, job needs, gaps and prerequisites, drag, pan, zoom, search, clusters, layouts, inspector and export | Partial B, W, V. Interactive SVG 2D with up to 120 visible nodes. Dense graphs may need filtering. Optional 3D omitted. |
| 14 | Eight role presets, custom descriptions, hypothetical skills from projects/certifications, existing and projected fit, transferable evidence and priorities | Checked B, W. Compares up to eight scenarios in the open view. No salary or employment forecasts. |
| 15 | Paste/upload, requirement categories, skill/keyword/cosine matching, resume evidence, partial matches, saved opportunities and recommendations | Checked B, W, L. English rules are approximate. Local MiniLM verified separately. No protected-site scraping. |
| 16 | Editable draft, two templates, live preview, line suggestions, word diffs, accept/edit/reject, reordering, undo/redo, autosave, snapshot, DOCX, TXT and print-to-PDF | Partial B, W, L. Structured rewrite and fact checks tested. No comprehensive grammar checker or pixel-perfect source editing. |
| 17 | Stored named versions, changes, score trend, paired snapshot views and same-job comparison, restore and export | Checked B, W. Restore creates a new text version and leaves originals intact. |
| 18 | Public repository metadata, tree, README, manifests, languages, activity, tests, CI, deployment and documentation signals, four evidence classes, optional token, cache and rate handling | Partial L, B, V. Tree is a bounded structure view, not an inferred runtime architecture. Private, incomplete or unavailable repositories cannot establish dishonesty. |
| 19 | Eight modes, four difficulties, five-turn adaptive practice, transcript, timer, follow-ups, comparison and feedback, optional voice and technical review | Partial W, V. Coding uses a monospace text area without execution. No Monaco. Device speech untested. Local scoring cannot verify correctness. |
| 20 | HEMIX context, read-only tool dispatcher, navigation, Markdown, highlighted code, streaming, history, stop, retry, copy, clear, speech and stateful orb | Partial B, W, L. User-selected tools, not autonomous model actions. Speech, clipboard and each animation state were not independently certified. |
| 21 | Replace hardcoded Groq model with discovery and configured choices, provider health, timeout, retry selection, fallback, sanitized diagnostics and usage | Partial B, W, L. Gemini live. Groq mocked. Historical account access remains unknown. |
| 22 | Section chunks, embeddings by owned version, bounded retrieval and source references, re-indexing, privacy controls and erasure | Checked B, L. Local sparse vectors by default. Optional semantic encoder. Source labels identify context, not proof of every AI statement. |
| 23 | Goal-based roadmap, prerequisites, milestone exercises, suggested demos, priority and estimated effort, resource links, evidence, completion and regeneration | Partial B, W, V. Expandable ordered milestones with prerequisite text. Exercises and effort ranges use templates. Eight official resource links checked. |
| 24 | Headline, summary, cover letter, LinkedIn, project copy, introduction, question bank, STAR, gap analysis, JD decoder, keyword explorer, achievement, portfolio, recruiter email, applications and journal | Partial W, V. Shared local drafts and optional AI. Portfolio review uses pasted material. Individual output quality for all templates has not been evaluated. |
| 25 | Page, card, chart, graph, upload, orb, streaming, feedback, focus, theme, loading, sidebar, ambient and reduced-motion states | Partial W, V. Canvas visibility handling. Some controls rely on native tooltips. No frame-rate benchmark. |
| 26 | Account and guest access, profile, protected persistence, saved records, preferences, export, retention and deletion | Checked B, W, D. Single current login per account. Guest erasure on logout or expiry cleanup. No email verification or recovery. |
| 27 | Normalized tables, ownership paths, indexes, cascade deletes, timestamps, transactions and initial migration | Checked B, D. [Schema](ARCHITECTURE.md). Legacy rows kept apart. Future alterations require new migration scripts. |
| 28 | Input, upload, origin, CSRF, auth, SQL, XSS, SSRF, prompt, key, log, consent, dependency and retention controls | Partial B, W, V. [Security review notes](SECURITY.md). No penetration test or independent audit. Rate limits are process-local. |
| 29 | Route splitting, lazy assets, targeted caches, loading/errors, responsive UI, keyboard shortcuts, dialogs, focus and reduced motion | Partial W, V. No formal assistive-device, load or performance certification. Large workspace collections require future pagination. |
| 30 | JSON logs, IDs, health, readiness, provider, timing, errors, queue and cache metrics, protected developer panel | Partial B, D, V. Process-local cumulative counters. Protected path denial tested. No external telemetry. |
| 31 | Backend, frontend, integration, E2E and failure paths with mocked and live services separated | Checked B, W, D, L for enumerated cases. See [results](TEST_REPORT.md) for omissions. |
| 32 | Production bundle, Docker, Compose, Render, environment sample, migrations, CI, logging and lightweight local alternatives | Partial D, W. Production unchanged. Render rollout and continuous deployment are outside tested scope. |
| 33 | README, working captures, architecture, integration, requirements, security, tests, setup and deployment guides | Checked V. Documents describe this branch. |
| 34 | Shared shell, design, session, candidate context, assistant, persistence, feedback and accessibility patterns | Partial W, V. Some features share broad TypeScript data types. Full quality review pending. |
| 35 | Phases 1–16 from audit through integration, product workflows, persistence, visual refinement, testing and delivery | Checked against the phase map below. Overlapping dependencies were implemented together. |
| 36 | Run service, check UI/API, test real documents, AI, failures, isolation, themes, build and delivery | Partial B, W, D, L, V. Remaining verification listed in [test report](TEST_REPORT.md). No claim that every button or production integration was exercised. |

## Phase map

| Phase | Deliverable | Evidence |
| --- | --- | --- |
| 1 | Baseline, preservation, checklist | 02–03 |
| 2 | Provider transport and backend | 05, 21 |
| 3 | Identity and shell | 06–09 |
| 4 | Ingestion and scoring | 10, 12 |
| 5 | X-Ray and editor | 11, 16 |
| 6 | Evidence graph | 13 |
| 7 | Matching and simulation | 14–15 |
| 8 | Repository checks | 18 |
| 9 | HEMIX retrieval and tools | 20–22 |
| 10 | Adaptive interviews | 19 |
| 11 | Learning and toolkit | 23–24 |
| 12 | Accounts, history and data model | 17, 26–27 |
| 13 | Motion and responsive refinement | 25, 29 |
| 14 | Safeguards and diagnostics | 28–30 |
| 15 | Automated and visual tests | 31 |
| 16 | Packaging, documentation and delivery | 32–36 |
