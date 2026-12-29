# NEXHEM · Career Intelligence OS

**Understand. Evolve. Outperform.** Built by [Nelli Hemanth](https://hemanthnelliportfolio.vercel.app/).

[Open NEXHEM on Render](https://resume-intelligence-platform.onrender.com/) · [Check deployment readiness](https://resume-intelligence-platform.onrender.com/ready)

NEXHEM connects resume lines to projects, skills and target roles. Compare a job against a saved snapshot, test a hypothetical change, then decide which evidence to improve or practice. Resume analysis runs without an external AI key. HEMIX AI adds optional explanations and rewriting.

![NEXHEM sample profile in dark mode](screenshots/nexhem-overview.png)

## Try it locally

Use Python 3.11 and Node 24. From the project directory in PowerShell, run the following.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
npm ci
npm run build
.venv\Scripts\python migrate.py
.venv\Scripts\python app.py
```

On Linux and macOS substitute `.venv/bin/python`. Open [localhost:5000](http://127.0.0.1:5000). Select **Explore demo** for a temporary sample resume and job processed by the actual pipeline. **Launch workspace** starts an empty guest workspace. Choose **Sign in → Create account** for persistence. Guest records expire after 24 hours. Signing out erases a guest. Use Ctrl+K or Cmd+K to navigate, search resume lines or upload a new version.

For live frontend development, leave Flask running and start `npm run dev` in another terminal. With Docker and Compose, use `docker compose up --build` and open [localhost:8075](http://127.0.0.1:8075). Compose uses PostgreSQL. Standalone Flask uses a new SQLite file by default.

## Workspace

| Area | Workflow |
| --- | --- |
| Overview and Reports | Follow the weighted score, review actual evidence and export a JSON report or print to PDF. Missing values appear as dashes. |
| Resume Laboratory | Drop a PDF, DOCX or UTF-8 text file up to 5 MB, or paste text. Inspect X-Ray flags and original PDF pages. Edit, reorder, undo, review an optional AI rewrite and save snapshots. Export TXT, DOCX or browser PDF. |
| Career DNA | Filter, drag, inspect and export the evidence graph. Compare resume mentions with gaps, project signals, practice and learning. |
| Job Intelligence and Career Multiverse | Save job descriptions, compare recognized requirements and simulate skills on eight example paths or a custom role. Scenarios never change stored qualifications. |
| Project Proof | Inspect public GitHub metadata, languages, manifests, documentation and recent activity without executing code. |
| Interview Arena | Practice five questions or end early. Review transcripts, explanation signals and previous scores. Use supported browser speech features or text. |
| Skill Evolution and Toolkit | Create a roadmap, attach progress notes, prepare career materials, track applications and keep a journal. |
| Resume Time Machine | Compare two snapshots against one role. Restore by creating a fresh text version. |
| HEMIX AI and Settings | Opt into external assistance, choose whether to share context, check model availability, manage your profile and erase or export records. |

[Landing](screenshots/nexhem-home.png) · [Resume Laboratory](screenshots/nexhem-laboratory.png) · [Light mode on mobile](screenshots/nexhem-mobile.png)

![Career DNA showing sample evidence](screenshots/nexhem-dna.png)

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
    Retrieval -->|Opt-in context| HEMIX
    HEMIX --> Gemini
    HEMIX --> Groq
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

Playwright starts an isolated service on port 5076, uses installed Chrome locally and bundled Chromium in CI. With the local Compose stack running, execute `.venv\Scripts\python tests/smoke.py`. Tests use synthetic data. See [test report](TEST_REPORT.md), [audit](AUDIT.md) and [requirements matrix](REQUIREMENTS.md).

## Limits and next work

The ATS estimate measures text quality. It cannot predict hiring. Skill matching depends on a finite vocabulary. Default vectors measure lexical similarity. Advanced semantic encoding needs an installed local model. The container includes English OCR. Native Flask requires local Tesseract language data. The practice rubric checks explanation signals. Only an optional AI review considers technical correctness. Review every generated statement. Large profiles and additional workers will need pagination, shared quotas and a durable job queue. A full accessibility assessment, security review and staging rollout remain separate release tasks.
