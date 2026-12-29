# NEXHEM release verification

The live voice and visual update builds on `0a458f0`. All new tests use synthetic data. The following results distinguish production services, local integrations and simulated browser inputs. The [review checklist](REDESIGN_REVIEW.md) maps the brief to implementation and limits.

## Local checks

| Check | Observed result |
| --- | --- |
| `npm run build` | TypeScript and Vite compiled the client. The entry bundle was about 125 kB gzip. The assistant and advanced routes load on demand. |
| `python -m pytest -q` | 54 passed on Python 3.11. Fixtures include graduate, professional and career-switcher resumes, explicit skills, formatting risks, invalid documents, authorization, record isolation, erasure, preview, scoring, matching, simulation, provider behavior and rate limiting. |
| `npm test` | All eleven Chrome workflows passed. The service used a separate local database. See the cases below. |
| `npm audit --audit-level=high` and `python -m pip_audit -r requirements.txt` | No known dependency vulnerabilities reported at the time checked. |
| `ruff check --select F821,F401 app.py nexhem tests` | Passed undefined name and unused import checks. |

## Scoring checks

The [backend suite](tests/test_platform.py) checks identical results on repeated inputs and that category deductions reconcile to the 100-point total. Graduate projects qualify as contribution evidence. The same text with and without a job keeps its ATS estimate. Inline jobs are stored with the version. Removing the current target from a subsequent analysis preserves saved opportunities.

Simulation is isolated to the owner. A preview leaves version count unchanged. Reanalysis of the proposed text yields the same score and dimensions. [The formulas](ARCHITECTURE.md) describe what these checks measure. Agreement with actual employer screening is unknown.

## Browser cases

The [Playwright suite](tests/workspace.spec.ts) exercised these paths.

1. Loaded the interactive sample, inspected the skill map and graph, changed theme, used keyboard search and checked all 14 workspace destinations at 390 × 844. Checked the signature, overflow, page errors, HTTP errors and console errors on the tour.
2. Submitted a text file without a target. Simulated, saved and restored a version. Compared a role, updated learning progress, completed five interview answers, downloaded the report and exercised the no-key error.
3. Created an account, edited applications and journal, signed in again, checked saved data and deleted the synthetic account.
4. Submitted an invalid PDF, removed it, retried with text, exercised undo, redo, draft recovery, template selection and X-Ray severity filtering.
5. Rendered and regenerated a simulated Markdown stream, opened an inline citation at the correct resume line, checked print layout and generated PDF bytes in Chromium.
6. Analyzed a graduate example with a job. Opened requirement evidence, zoomed the X-Ray view, edited a suggestion, verified non-mutating preview, applied the edit and confirmed the export gate.
7. Simulated microphone denial, recognition results and synthesis events. A real Web Audio analyser measured nonzero waveform and spectrum data from an oscillator routed to a test stream. Checked interruption, cancellation and release of both tracks. No physical microphone, remote speech service or speaker was used.
8. Used a real AudioWorklet, WebRTC voice detection and Web Audio with a synthetic input to verify speech detection, silence cutoff, automatic submission and cancellation of delayed transcription. The provider response and TTS events in this case were simulated.
9. Checked the landing layout at 320 and 768 pixels and major tablet destinations for overflow.
10. Generated a PDF and DOCX, previewed both, simulated a delayed transfer for cancellation, retried the real analysis, displayed the rendered PDF page and replaced the selection with DOCX.

11. Opened a direct HEM AI link and verified the idle state, consent gate and voice settings. The overview tour also checks that a role opens its evidence, that the selected title carries through to simulation and that the voice panel opens HEM AI.

## Hands-free release checks

The backend suite also checks consent, audio validation and quota errors, call-scoped follow-ups, canonical citation IDs, invalid IDs and the difference between supplied references and overlapping text. Browser tests verify a second voice turn, clean speech without reference labels, preservation of typed drafts, no duplicate send, interruption, navigation and microphone release. The footer test checks the SVG gradient and creator name.

A separate local Chrome check used a synthetic spoken WAV as the microphone, real Web Audio and PCM encoding, a fixture transcript, live Gemini and native speech synthesis. The browser transitioned through listening, transcription, thinking, speaking and back to listening without a Send click. The estimate matched the original score and its source link opened Overview. This verifies the playback events, without hearing the physical speakers.

The opt-in [live voice check](tests/voice-live.mjs) uses a synthetic WAV and the real production transcription and AI endpoints when run with `--render`. It can consume quota. Set `HEM_TEST_WAV` to an absolute path containing a synthetic, clearly spoken question about the estimated resume score, with a brief leading pause and at least two seconds of trailing silence. Run `node tests/voice-live.mjs --render` with Chrome and at least one installed voice. For the interruption test, set `HEM_INTERRUPT_WAV` to a second synthetic WAV asking how to improve the score. The test feeds both synthetic inputs to one stream and checks that playback was cancelled exactly once, two answers were delivered, the second used recent context and the microphone was released. Both scenarios passed locally with native Chrome synthesis, fixture transcription and live Gemini. The test signs out the disposable guest. Do not use personal recordings.

## AI checks

- Live local Gemini discovery returned 37 compatible candidates. A synthetic Flask session used `gemini-flash-lite-latest`. One early provider stream was interrupted. An independent retry succeeded. After tightening completion checks, the previous release request completed with 13 events and seven supplied sources. The structured rewrite returned HTTP 200 and preserved the number 3. No personal resume was used.
- Simulated provider responses covered missing models, denial, quota limits, server failures, safety blocking, alternate model selection and fabricated numbers or skills. Six completion tests cover normal endings, length limits and early stream closure for Gemini and Groq. Only a completed answer may be saved.
- Render retains its existing Groq configuration. Model discovery, structured editing, costs and operating limits are described in [AI integration](AI_INTEGRATION.md). A successful request does not establish future capacity or account billing terms.

## Linux and deployment checks

[The initial Linux run](https://github.com/hemanthnelli1/Resume-intelligence-platform/actions/runs/52568343403) passed the clean frontend rebuild and bundle comparison, schema initialization, Python and Chromium tests, both dependency audits and the PostgreSQL 16 Compose smoke test. The smoke test checks HTTP assets, PDF ingestion, page preview, persisted job matching and English OCR of an image-only PDF. See [the completion fix run](https://github.com/hemanthnelli1/Resume-intelligence-platform/actions/runs/52569337877) and [main branch runs](https://github.com/hemanthnelli1/Resume-intelligence-platform/actions?query=branch%3Amain) for the exact revision status.

Render follows the same repository. Compare [hosted readiness](https://resume-intelligence-platform.onrender.com/ready) to the first 12 characters of the Git revision. Run `python tests/smoke.py --render` and `npm run test:render` after deployment. The hosted tour uses a disposable guest and signs out. The smoke test also checks the secure session cookie and reports whether storage is temporary. [Deployment](DEPLOYMENT.md) covers the rollback point and persistence requirements.

## Visual evidence and limits

[Landing](screenshots/nexhem-home.png) · [Mobile landing](screenshots/nexhem-landing-mobile.png) · [Upload](screenshots/nexhem-upload.png) · [Overview](screenshots/nexhem-overview.png) · [Phone](screenshots/nexhem-mobile.png) · [X-Ray](screenshots/nexhem-laboratory.png) · [Studio](screenshots/nexhem-studio.png) · [Skills](screenshots/nexhem-dna.png) · [HEM AI](screenshots/nexhem-hem-ai.png) · [Footer](screenshots/nexhem-signature.png)

The captures use the labeled fixture or an empty workspace. Testing covers the named combinations only. Physical audio devices, all browsers and viewports, formal accessibility audits, sustained concurrent load and private hosting logs were outside these checks. Public repository coverage can be partial when GitHub limits requests.
