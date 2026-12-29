# Architecture

One Flask service serves the Vite production build and same-origin APIs. React loads features on demand. The context in `src/main.tsx` tracks session metadata, active version and target job. The database holds the authoritative records. Custom SVG charts, a draggable 2D graph and Canvas animation avoid large runtime dependencies. Motion pauses offscreen for the canvas, and reduced-motion mode renders a static frame.

## Document lifecycle

`POST /api/analyze` accepts multipart `name` plus `file` or `body`. It also accepts `stage` (auto, graduate, professional, switcher), optional `jobDescription` and `jobTitle`. In standalone mode without a job description it clears the selected target while keeping saved opportunities. An inline job and the analyzed version share a database transaction. The request reads a bounded buffer before Werkzeug closes the multipart stream. Server-sent JSON events precede validation, extraction, heading detection, entity detection, skill normalization, indexing, scoring, graph construction and storage. The terminal event contains `version` or `error`. A pending event is a worker heartbeat. There are no fabricated progress delays.

A two-thread executor handles extraction and indexing. A semaphore allows six running or queued tasks. A lock serializes PyMuPDF calls. The request owns its transaction. Storage occurs only after the pipeline has computed results. Cancel closes the stream and cancels queued work where possible. A running parser or request already committing may finish. Check history before retrying. This queue is process-local and restarts lose in-flight work.

PDFs support up to 30 pages. PDF previews are JPEG renders, with analysis highlights on the separately extracted text. DOCX parsing reads body paragraphs and table cells, without preserving Word layout. Scans need local OCR. The service retains extracted text and PDF previews, discarding original upload bytes. Hard limits are 5 MiB per file and 20–50,000 text characters. Each snapshot reindexes evidence. Restoring copies text and rescoring creates a new snapshot.

## Calculations

The current scoring version is `ATS-2.0`. The following rules evaluate the readable text, independently of any job or AI provider. Each category rounds its earned points once. The final estimate is the sum of the earned points.

| Category | Default points | Checks |
| --- | ---: | --- |
| Parsing | 25 | 12 times the fraction remaining after subtracting four times the flagged line fraction, floored at zero. Award 8 for recognizable sections and 5 for at least three content lines. Risk signals include broken characters, very long tokens and column markers. |
| Structure | 20 | Award 5 for contact details, 5 for a populated skills heading, 4 for education or certification and 6 for work, projects, internships or achievements. |
| Skills | 20 | Award 10 for vocabulary matches and 10 for a skill mentioned in work or project evidence. These are mentions. Proficiency requires independent review. |
| Evidence | 25 | Award 10 for a contribution with four or more words, 5 for a recognized action opening and up to 10 proportionally for statements with recognized measures. Graduates and career changers have a target of one measured example. Experienced professionals have a target of two. |
| Clarity | 10 | Multiply 10 by the remaining fraction after subtracting twice the flagged line fraction, floored at zero. Flags include duplicate text, weak openings, vague claims, repeated words, mixed bullets and long sentences. |

An automatic stage is a labeled inference. With an education, project or internship section and no work history, the default is graduate. Otherwise it is professional. A user can override that choice. The weighted deductions for each rule are divided among matching issues with cumulative rounding so they reconcile to the category loss. An issue can be advisory with zero points. A deduction describes the current score. Only rescoring can measure the effect of an edit.

`SCORE_WEIGHTS` can override the five positive integer weights if they total 100. Saved analyses include their rubric, stage, weights, reasons and affected lines. The simulator runs the very same `diagnose` function without writes. For a legacy snapshot it recalculates the baseline using the same new rubric as the preview and leaves the saved record untouched. Restore always creates a new text snapshot.

The vocabulary, headings, action verbs and grammar checks are English-centric heuristics. The report cannot predict an employer's screening decision. A missing term means that the current extraction did not substantiate it.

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

- `POST /api/preview` validates and extracts one multipart file without saving it. It requires a signed session.
- `POST /api/simulate` accepts a version ID and candidate text. It checks ownership and returns the comparable original and preview scores.
- `POST /api/example` accepts bounded synthetic resume and job text with CSRF protection. It runs the production rules without creating a record.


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
| POST | ai/transcribe | Authenticated, consent-gated 16 kHz mono PCM WAV for up to 30 seconds. Legacy audio/webm, audio/ogg and audio/mp4 inputs have a 1.5 MiB limit. Returns transcript text. |
| POST | ai, ai/check, ai/rewrite | Stream chat, test provider or validate a single-line rewrite |
| GET | export, diagnostics | Owned data as JSON excluding preview images and vector internals, or protected operational counters |
| DELETE | remove/KIND/ID | Single versions, jobs, interviews, proofs, journal, applications or roadmaps. Use ID 0 for documents, messages or account. Registered account deletion requires a password. |

Public `/health` and `/status` report service state. `/ready` queries the database. The old templates and `/ask`, `/rewrite` and multipart POST to `/` have been superseded by the new client and API.


## Role suggestions

On each version read, match the saved skill graph against 15 built-in role profiles. Require at least two matched skills and one role-specific signal. Full-stack suggestions also require a server or database skill. Sort by the fraction of listed skills present, then the number seen in work or project lines. Break ties by title. Link to a work example if available, prioritizing the line with the most supporting skills. The top three suggestions use the saved snapshot and do not change the resume score. Role questions can include these profiles as a separate HEM AI source when context sharing is enabled.
