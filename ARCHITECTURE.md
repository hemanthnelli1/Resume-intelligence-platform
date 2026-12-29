# Architecture

One Flask service serves the Vite production build and same-origin APIs. React loads features on demand. The context in `src/main.tsx` tracks session metadata, active version and target job. The database holds the authoritative records. Custom SVG charts, a draggable 2D graph and Canvas animation avoid large runtime dependencies. Motion pauses offscreen for the canvas, and reduced-motion mode renders a static frame.

## Document lifecycle

`POST /api/analyze` accepts multipart `name` plus `file` or `body`. The request reads a bounded buffer before Werkzeug closes the multipart stream. Server-sent JSON events precede validation, extraction, heading detection, entity detection, skill normalization, indexing, scoring, graph construction and storage. The terminal event contains `version` or `error`. A pending event is a worker heartbeat. There are no fabricated progress delays.

A two-thread executor handles extraction and indexing. A semaphore allows six running or queued tasks. A lock serializes PyMuPDF calls. The request owns its transaction. Storage occurs only after the pipeline has computed results. Cancel closes the stream and cancels queued work where possible. A running parser or request already committing may finish. Check history before retrying. This queue is process-local and restarts lose in-flight work.

PDFs support up to 30 pages. PDF previews are JPEG renders, with analysis highlights on the separately extracted text. DOCX parsing reads body paragraphs and table cells, without preserving Word layout. Scans need local OCR. The service retains extracted text and PDF previews, discarding original upload bytes. Hard limits are 5 MiB per file and 20–50,000 text characters. Each snapshot reindexes evidence. Restoring copies text and rescoring creates a new snapshot.

## Calculations

The resume estimate is the rounded weighted mean of four rounded 0–100 subscores. `SCORE_WEIGHTS` accepts a JSON object with the four names and positive weights. Each snapshot records its own weights.

| Dimension | Default weight | Measurement |
| --- | ---: | --- |
| Structure | 30 | Fraction of education, skills, experience or internships, and projects with content |
| Parsing | 20 | Fraction of extracted content lines without replacement characters, lengthy unbroken strings or column markers |
| Evidence | 30 | Fraction of eligible experience, achievement and project statements with recognized units or scale. No eligible lines earn zero points and display a dash. |
| Clarity | 20 | Fraction of lines without repetition, vague wording, weak openings, unsupported superlatives or bullet-style issues |

A project line is a claim, not a count of independent projects. Section and language heuristics are English-centric. X-Ray confidence is categorical rule confidence. The estimate does not reproduce an employer's screening process.

Job relevance uses matched skill weight divided by total detected job skill weight. Required or unspecified terms count twice and preferred terms once. Coverage uses unweighted unique skills. No recognized skills yields a missing value. Keyword overlap, vector cosine and the capped ratio of explicitly stated years are separate. The years signal uses the largest stated duration on each side and can misread unrelated durations. A suggested prerequisite never counts as a match. What-if calculations use additional detected skills only for the scenario.

The local interview rubric awards one point each for question-word overlap, a reasoning marker, an example marker and at least 30 words. The report averages per-answer percentages. It cannot judge technical accuracy or employability.

## Relationships and storage

`nexhem/db.py` defines schema revision 1, installed idempotently by `python migrate.py`. All tables have integer identifiers and UTC creation timestamps. Indexed foreign keys cascade on deletion. A profile owns one evolving resume document with multiple versions. Account ownership is established through joins and verified again before processing user-supplied IDs.

| Parent | Related records |
| --- | --- |
| users | profiles, preferences, documents, jobs, proofs, interviews, conversations, roadmaps, applications, journal |
| documents | versions with text, weight breakdown and issue locations |
| versions | drafts, page_previews, sections, skills, projects, evidence with vectors, graph_nodes, graph_relationships |
| versions and jobs | matches with one comparison per pair |
| interviews | answers with prompts, answer text and computed checks |
| conversations | messages with tool, page and returned evidence labels |
| roadmaps | milestones with completion and user-entered proof |

Resume graph nodes reference source line numbers. Curves connect same-line skill mentions to claims and connect named technology foundations. The frontend overlays the selected job, gaps, known prerequisites, goal, repository evidence, learning progress and recent practice. Colored category spokes are view controls. User progress, repository signals and practice never silently increase resume scores. Positions are transient. JSON export includes node and edge records.

Legacy `resume_ai.db` has no account references and is neither served nor read by the new app. Keep a private backup. A later schema revision requiring column changes needs a new explicit migration before deployment.

## API reference

All API paths below start with `/api/`. First GET `bootstrap` and keep the session cookie. Echo the returned `csrf` value in `X-CSRF` on every mutation. Authentication rotates the token. JSON is the default input. Streaming POSTs use fetch and `text/event-stream`. Check the final event even for HTTP 200.

| Verb | Path | Contract |
| --- | --- | --- |
| GET | bootstrap | CSRF token and session presence |
| POST | auth/guest, auth/register, auth/login, logout | Guest accepts theme. Register accepts name, email and password. Login accepts email and password. |
| GET | state?version=ID, version/ID, version/ID/preview/N | Workspace, individual snapshot or rendered PDF page |
| POST | profile, draft | Name and goal, external consent, theme or job selection. Draft takes version and body. |
| POST | analyze, jobs | Multipart file or body and optional snapshot name or required job name |
| POST | docx | Text body and modern template boolean. Returns attachment. |
| POST | scenario | Version, role, optional requirements body and hypothetical extra text |
| POST | proof | Public GitHub repo and claim |
| POST | interview | Mode, level, optional version and job, answer history, elapsed seconds, end flag |
| POST | records/applications, records/journal | Name plus stage and notes, or name and body |
| POST | records/roadmap, records/milestone | Name and ordered steps, or id, done and proof |
| POST | ai, ai/check, ai/rewrite | Stream chat, test provider or validate a single-line rewrite |
| GET | export, diagnostics | Owned data as JSON excluding preview images and vector internals, or protected operational counters |
| DELETE | remove/KIND/ID | Single versions, jobs, interviews, proofs, journal, applications or roadmaps. Use ID 0 for documents, messages or account. Registered account deletion requires a password. |

Public `/health` and `/status` report service state. `/ready` queries the database. The old templates and `/ask`, `/rewrite` and multipart POST to `/` have been superseded by the new client and API.
