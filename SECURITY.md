# Security and privacy

## Controls in this branch

- Passwords use Werkzeug password hashing. A signed HTTP-only SameSite cookie contains a random server-checked session identifier. Login rotates it and invalidates the previous login. The production flag requires a strong secret length and enables HTTPS-only cookies and HSTS.
- State-changing API requests require a session-bound CSRF header. No cross-origin API access is enabled. SQLAlchemy binds parameters. Parent records are checked against the current owner before reading derived rows.
- The app constrains file sizes, MIME type, extension, signatures, ZIP expansion, page count and text size. It never stores a user filename as a filesystem path. PDF page previews are rasterized locally. DOCX input is read as document content. Untrusted repository code and interview answers are never executed.
- GitHub inspection accepts only owner/repository paths at a fixed API host. It checks public visibility, refuses redirects and limits response sizes. An unavailable repository supplies insufficient evidence. Public signal metadata may be cached in memory for ten minutes.
- External AI requires an explicit preference. Context sharing is separately controlled. Full resumes are not automatically sent to a model. Review the text you submit. Redaction is best-effort. Browser dictation or speech synthesis may use a browser vendor's service. Groq Whisper mode forwards short recordings to Groq through an authenticated, CSRF-protected endpoint. A voice call keeps the microphone open through spoken replies so you can interrupt. It auto-sends each detected turn. The browser can misclassify background speech. End the call before a private conversation or switch tabs to stop capture. Nothing is captured until the user starts a call. No audio is stored by Flask. The provider may apply its own retention policy.
- CSP limits scripts and resources to the app. React escapes content. Chat strips raw HTML and disables remote links and images. Model output cannot invoke mutations. Suggestions require user review.
- Per-process minute windows apply to authentication, provider/repository and other API requests. Structured logs record route name, request ID, duration and error type. No prompts, responses, file contents or credential values are intentionally logged. Operator metrics require the configured account and a separate header token.

## Retention

Guest records are removed on explicit sign-out or at bootstrap cleanup after 24 hours. Run scheduled cleanup separately if a hard deletion deadline is required. Registered records remain until deleted. Document deletion removes versions, drafts, previews, vectors, graph and match rows. Separate job records, project claims, journal entries, interview answers and chat copies can still contain document text. Delete those separately or erase the account. Account deletion cascades through owned tables. Workspace JSON omits rendered previews, password hashes, session secrets and internal vector representations.

## Before a public launch

- The baseline included `resume_ai.db` in Git. This branch stops tracking it. Prior commits and clones remain. Review past access and coordinate any history cleanup with the repository owner. Never share extracts publicly.
- Require HTTPS, database and backup encryption, least-privilege service credentials, an approved retention schedule and verified backup restores. The app does not encrypt individual text fields.
- Add verified email ownership and recovery before relying on email identity. There is no password reset, MFA or device management. Keep admin tokens independent from email ownership. Configure a trusted proxy and shared quotas before scaling. Local process limits alone cannot prevent quota exhaustion.
- Isolate parsers further for high-risk uploads, apply resource limits, monitor patched dependencies and review provider retention. File validation and prompt boundaries cannot eliminate malicious input risks. Use a security and accessibility review before processing real applicants at scale.

Report concerns privately to the repository owner. Exclude candidate data and credentials from issues and screenshots.
