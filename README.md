# NEXHEM · Career Intelligence OS

**Understand. Evolve. Outperform.** Built by [Nelli Hemanth](https://hemanthnelliportfolio.vercel.app/).

[Open NEXHEM on Render](https://resume-intelligence-platform.onrender.com/) · [Check deployment readiness](https://resume-intelligence-platform.onrender.com/ready)

NEXHEM connects resume lines to projects, skills and target roles. Compare a job against a saved snapshot, test a hypothetical change, then decide which evidence to improve or practice. Resume analysis runs without an external AI key. HEM AI adds optional explanations and rewriting.

![NEXHEM sample profile in dark mode](screenshots/nexhem-overview.png)

## Find roles to apply for

Open **Overview** after analyzing a resume. **Roles to explore** lists up to three technology roles, shared skills and terms missing from the resume. Select **See example** to inspect a supporting line or **Explore** to try a new skill in the role comparison. **Check a job description** compares an actual posting. These suggestions depend on example skill profiles and do not establish eligibility or current vacancies.

## Talk to HEM AI

Open [HEM AI](https://resume-intelligence-platform.onrender.com/#hem-ai). Use **Test speaker** to check the reply voice. Enable external AI, choose your input and press **Start voice**. Allow the mic and speak. Pause to send automatically. The assistant replies aloud and listens for your next question. Speak during a reply to interrupt. Say “end call” or press **Esc** to stop. For quieter voices, longer pauses, microphone selection or a different language, open **Voice settings** before you start. For a resume-specific answer, open a saved report or the full sample first.

Groq Whisper sends short recordings to Groq through the application server. Browser speech may use its own remote recognition provider. Review [voice privacy, limits and citation behavior](AI_INTEGRATION.md) before starting.

## Try it locally

Use Python 3.11 and Node 24. The first build and development startup retrieve four free Aceternity UI registry items and verify pinned content digests. Their source files stay local and ignored. Only the compiled application ships. From the project directory in PowerShell, run the following.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm ci
npm run build
.venv\Scripts\python migrate.py
.venv\Scripts\python app.py
```

On Linux and macOS substitute `.venv/bin/python`. Open [localhost:5000](http://127.0.0.1:5000). Select **Explore full sample** for a temporary sample resume and job processed by the actual pipeline. **Analyze my resume** starts an empty guest workspace. Choose **Sign in → Create account** for persistence. Guest records expire after 24 hours. Signing out erases a guest. Use Ctrl+K or Cmd+K to navigate, search resume lines or upload a new version.

For live frontend development, leave Flask running and start `npm run dev` in another terminal. With Docker and Compose, use `docker compose up --build` and open [localhost:8075](http://127.0.0.1:8075). Compose uses PostgreSQL. Standalone Flask uses a new SQLite file by default.

## Workspace

| Destination | Start here |
| --- | --- |
| Overview | Review the estimated ATS score, up to three priorities, missing information and strengths. Expand a category to reconcile the points. Inspect source lines in Resume Review or export the JSON report. |
| Resume Analyzer | Browse, drop or paste a resume. Preview PDF, DOCX and TXT extraction. Optionally enter a job description and specify career stage. |
| Job Match | Check stated requirements, related foundations and unverified skills. The separate weighted job score counts required and unspecified skills twice. |
| Resume Studio | Move sections, edit and undo, inspect a proposed rewrite and preview its effect using the saved rubric. Save a fresh analysis. Confirm facts before TXT, DOCX or browser PDF export. |
| Career Intelligence | Expand the skill map or use its list. Explore roles and projects, build a roadmap, practice interviews, inspect public project files and track applications. |
| HEM AI | Ask questions in a full conversation view. Opt in to external processing, choose context and chat retention, then type or start a hands-free call. Speech features depend on browser support. |
| Analysis History | Compare or restore text from previous snapshots. Older reports keep their original scores. |
| Settings | Manage theme, profile, consent, diagnostics, exports and deletion. |
| Help and Feedback | Read guidance and open an issue without disclosing personal information. |

[Landing](screenshots/nexhem-home.png) · [Upload](screenshots/nexhem-upload.png) · [X-Ray](screenshots/nexhem-laboratory.png) · [Studio](screenshots/nexhem-studio.png) · [Skill map](screenshots/nexhem-dna.png) · [Mobile](screenshots/nexhem-mobile.png)

![HEM AI with the audio visualization](screenshots/nexhem-hem-ai.png)

See the [29-section review](REDESIGN_REVIEW.md) for decisions, evidence and outstanding limits. The [component notices](dist/assets/component-notices.txt) and [dependency notices](dist/assets/third-party-licenses.md) ship with the client.

![Creator signature](screenshots/nexhem-signature.png)

## Architecture

```mermaid
flowchart LR
    Browser[React + TypeScript] -->|Same-origin JSON and SSE| Flask
    Flask --> Documents[PyMuPDF + python-docx]
    Documents --> Local[Sections, skills, scoring and vectors]
    Local --> DB[(SQLAlchemy / SQLite or PostgreSQL)]
    Flask --> DB
    Flask -->|Public metadata| GitHub
    DB -->|Owned evidence| Retrieval
    Retrieval -->|Opt-in context| HEM
    HEM --> Gemini
    HEM --> Groq
```

Copy [.env.example](.env.example) to `.env` for local overrides. Set a stable random `SECRET_KEY` to preserve sessions across restarts. Provider keys belong only on the server. [AI integration](AI_INTEGRATION.md) covers discovery, retrieval and the old model error. [Architecture](ARCHITECTURE.md) describes endpoints, tables, matching, graph semantics and scoring. [Deployment](DEPLOYMENT.md) covers Docker, Render, persistence and migration. Read [Security](SECURITY.md) before exposing the service.

## Verification

```powershell
.venv\Scripts\python -m pip install pytest pip-audit
.venv\Scripts\python -m pytest -q
npm run build
npm test
npm audit --audit-level=high
.venv\Scripts\python -m pip_audit -r requirements.txt
```

Playwright starts an isolated service on port 5076, uses installed Chrome locally and bundled Chromium in CI. With the local Compose stack running, execute `.venv\Scripts\python tests/smoke.py`. Tests use synthetic data. See [test report](TEST_REPORT.md), [audit](AUDIT.md) and [requirements review](REDESIGN_REVIEW.md).

## Limits and next work

The ATS estimate measures text quality. It cannot predict hiring. Skill matching depends on a finite vocabulary. Default vectors measure lexical similarity. Advanced semantic encoding needs an installed local model. The container includes English OCR. The native Render service verifies a pinned language file on its first scan. Standalone Flask needs local Tesseract language data. The practice rubric checks explanation signals. Only an optional AI review considers technical correctness. Review every generated statement. Large profiles and additional workers will need pagination, shared quotas and a durable job queue. Full accessibility certification, formal security review and multi-user load tests remain separate work.
