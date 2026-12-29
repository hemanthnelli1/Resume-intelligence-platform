> Historical document for the first release. See the [current redesign review](REDESIGN_REVIEW.md) and [test report](TEST_REPORT.md) for current behavior.

# Baseline audit · 806c531

Inspected before the rebuild on feature/nexhem-career-os. The original Flask entry point, both inline Jinja templates, taxonomy, SQLite schema, dependency list, Render blueprint, Procfile and README were reviewed. screenshots/ holds four legacy captures. static/ and uploads/ have no application files.

- The PDF path trusts extensions and lacks size, parser, encryption and scan handling. The loader masks a blocking provider call. No cancellation, versioning, saved jobs, accounts, or authorization.
- The score adds named-project bonuses and caps at 98. Semantic match, confidence and strength start from invented baselines. Skill gaps are dictionary order, regex boundaries lose C++ and C#, and substring tests count headings as projects. The job field has no input. The template displays a fixed positive summary, ignores provider output and references an absent label.
- Groq alone is initialized on import using GROQ_API_KEY and llama-3.3-70b-versatile. No availability check, fallback or safe error mapping. /status always claims online. The reported 404 is consistent with a model unavailable to the configured account. No production logs or account permissions in this checkout establish why. Only GEMINI_API_KEY is present locally. The README describes other providers.
- Oversized serif headings, padded two-column grids and a clipped watermark crowd phones. Chat and filenames use innerHTML. Raw exceptions, debug mode, unbounded requests and an unowned tracked database need attention. Dependencies are unpinned, including legacy PyPDF2. No lock, tests, CI or environment example.
- Keep Flask, Gunicorn, Render, skills.json and the document-to-interview workflow. Replace the two coupled templates with a built client. Leave all 46 legacy analyses untouched locally and outside the new service. Never infer identity from a name or publish fresh workspace data. Removing the database from the branch cannot erase older Git history. Review historical exposure separately with the owner.
