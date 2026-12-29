"""Explainable diagnostics shared by ingestion, matching, scenarios and retrieval."""

import json, math, os, re
from collections import Counter
from functools import lru_cache
from pathlib import Path

WORDS = json.loads((Path(__file__).parents[1] / "skills.json").read_text())
ALIASES = {
    "react.js": "react",
    "reactjs": "react",
    "nextjs": "next.js",
    "vuejs": "vue.js",
    "nodejs": "node.js",
    "golang": "go",
    "gcp": "google cloud",
    "restful api": "rest api",
    "express.js": "express",
    "nlp": "natural language processing",
    "tailwindcss": "tailwind",
    "k8s": "kubernetes",
    "ml": "machine learning",
    "ai": "artificial intelligence",
    "js": "javascript",
    "ts": "typescript",
    "postgres": "postgresql",
    "html5": "html",
    "css3": "css",
    "cicd": "ci/cd",
    "dotnet": ".net",
    "object oriented programming": "oop",
}
DISPLAY = "JavaScript TypeScript Node.js Vue.js Next.js SQL MySQL PostgreSQL HTML CSS API GitHub GitLab DevOps C++ C# AWS PHP CI/CD FastAPI MongoDB PyTorch GCP NumPy scikit-learn TensorFlow GraphQL JWT OAuth Figma OOP LLM RAG iOS OpenCV JSON XML YAML ETL DBMS ASP.NET .NET NoSQL".split()
LABELS = {w.lower(): w for w in DISPLAY} | {
    "rest api": "REST API",
    "github actions": "GitHub Actions",
    "google cloud": "Google Cloud",
}
PATTERN = re.compile(
    r"(?<![\w+#])(?:"
    + "|".join(map(re.escape, sorted(set(WORDS), key=len, reverse=True)))
    + r")(?![\w+#])",
    re.I,
)


def detect(text):
    out = []
    for m in PATTERN.finditer(text):
        k = m[0].lower()
        if (
            k in ("r", "c", "go", "ai", "ml", "ts", "js")
            and m[0].islower()
            and re.search(r"\w\s+$", text[: m.start()])
        ):
            continue
        k = ALIASES.get(k, k)
        out.append(LABELS.get(k, k.title()))
    return list(dict.fromkeys(out))


def category(skill):
    if (
        skill
        in "Java Python JavaScript TypeScript Go C C++ C# Rust Bash PHP Ruby SQL Kotlin Swift R HTML CSS".split()
    ):
        return "Language"
    if (
        skill
        in "React Express Node.js Flask Django Angular Vue.js Next.js FastAPI Svelte PyTorch TensorFlow Tailwind".split()
    ):
        return "Framework"
    if skill in (
        "AWS",
        "Azure",
        "Google Cloud",
        "Vercel",
        "Heroku",
        "Render",
        "Netlify",
        "Firebase",
    ):
        return "Cloud"
    return "Tool / skill"


GROUPS = {
    "Summary": "summary|objective|profile|professional summary|career objective|about me|professional profile",
    "Education": "education|academic background|academics|educational qualifications",
    "Experience": "work history|experience|professional experience|employment|employment history|work experience|relevant experience",
    "Skills": "skills|skill set|technical skills|technologies|key skills|core competencies|technical expertise",
    "Projects": "project|projects|key projects|personal projects|selected projects|academic projects|technical projects",
    "Certifications": "certificates|certifications|licenses|certification",
    "Achievements": "awards|achievements|honors|accomplishments",
    "Internships": "internships|internship|internship experience",
}
HEADINGS = {k: g for g, s in GROUPS.items() for k in s.split("|")}
ASSOCIATIONS = {
    "Kubernetes": ["Docker"],
    "React": ["JavaScript"],
    "TypeScript": ["JavaScript"],
    "Next.js": ["React"],
    "Flask": ["Python"],
    "Django": ["Python"],
    "FastAPI": ["Python"],
    "PyTorch": ["Python", "Machine Learning"],
    "Machine Learning": ["Python", "Statistics"],
    "PostgreSQL": ["SQL"],
    "Terraform": ["Linux"],
    "Node.js": ["JavaScript"],
    "Network Security": ["Computer Networks"],
}
ROLES = {
    "AI/ML Engineer": "Python Machine Learning PyTorch SQL Statistics Docker",
    "Full-Stack Developer": "JavaScript React Node.js SQL Git REST API",
    "Backend Engineer": "Python SQL PostgreSQL Docker REST API Redis",
    "Frontend Engineer": "HTML CSS JavaScript TypeScript React Accessibility",
    "Cloud Engineer": "AWS Linux Docker Terraform Kubernetes",
    "DevOps Engineer": "Linux Docker Kubernetes CI/CD Terraform GitHub Actions",
    "Data Scientist": "Python Statistics Machine Learning SQL Pandas Data Visualization",
    "Cybersecurity Engineer": "Computer Networks Linux Python Incident Response Network Security",
}


def segment(body):
    section = "Contact"
    entries = []
    for index, line in enumerate(body.splitlines()):
        value = line.strip()
        if not value:
            continue
        heading, sep, rest = value.partition(":")
        group = HEADINGS.get(heading.strip().lower())
        if group:
            section = group
            if not rest.strip():
                continue
            value = rest.strip()
        entries.append(dict(line=index, text=value, section=section))
    return entries


STOP = set(
    "the and with or a for of we to in you as from have on experience skills our is an are be will work this that required years your".split()
)


def keywords(s):
    return [
        w
        for w in re.findall(r"[\w+#.]+", s.lower().replace(". ", " "))
        if len(w) > 1 and w not in STOP
    ]


def sparse(s):
    v = Counter(keywords(s))
    for k in detect(s):
        v["@" + k] += 2
    d = math.sqrt(sum(x * x for x in v.values())) or 1
    return {k: round(x / d, 5) for k, x in v.items()}


@lru_cache(maxsize=1)
def encoder():
    if os.getenv("SEMANTIC_MODEL"):
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(
            os.environ["SEMANTIC_MODEL"], local_files_only=True, device="cpu"
        )


def vectors(texts):
    if encoder() is not None and texts:
        return encoder().encode(texts, normalize_embeddings=True).tolist()
    return [sparse(s) for s in texts]


def similarity(a, b):
    if isinstance(a, dict) and isinstance(b, dict):
        return sum(x * b.get(k, 0) for k, x in a.items())
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return sum(x * y for x, y in zip(a, b))
    return 0


def index(entries):
    pieces = []
    for e in entries:
        if e["section"] == "Contact" and not e["skills"]:
            continue
        for pos in range(0, len(e["text"]), 600):
            pieces.append(
                (e["section"] + " L" + str(e["line"] + 1), e["text"][pos : pos + 600])
            )
    if not pieces:
        pieces = [("Text", e["text"][:600]) for e in entries[:5]]
    return [
        dict(source=s, body=b, embedding=v)
        for (s, b), v in zip(pieces, vectors([p[1] for p in pieces]))
    ]


DEFAULT_WEIGHTS = {"Structure": 30, "Parsing": 20, "Evidence": 30, "Clarity": 20}
WEIGHTS = json.loads(os.getenv("SCORE_WEIGHTS", json.dumps(DEFAULT_WEIGHTS)))
if WEIGHTS.keys() != DEFAULT_WEIGHTS.keys() or min(WEIGHTS.values()) <= 0:
    raise ValueError("Invalid SCORE_WEIGHTS")


def pct(a, b):
    return min(100, round(100 * a / b)) if b else None


def diagnose(entries, body):
    issues = []

    def issue(e, title, why, fix, severity="Review", confidence="Medium"):
        issues.append(
            dict(
                line=e.get("line", -1),
                text=e.get("text", ""),
                title=title,
                why=why,
                fix=fix,
                severity=severity,
                confidence=confidence,
            )
        )

    groups = {e["section"] for e in entries}
    for section in ["Education", "Skills", "Experience", "Projects"]:
        if section not in groups and not (
            section == "Experience" and "Internships" in groups
        ):
            issue(
                {},
                "Missing " + section,
                "No populated heading detected.",
                "Use a standard heading if applicable. Omit sections you cannot substantiate.",
                "High",
            )
    claims = [
        e
        for e in entries
        if e["section"] in ("Projects", "Experience", "Internships", "Achievements")
        and len(e["text"].split()) >= 4
        and not re.match(r"^[^•*-]{1,60} [·|] ", e["text"])
    ]
    seen = set()
    bullets = set()
    poor = set()
    bad = set()
    strong = 0
    for e in entries:
        s = e["text"]
        normalized = s.lower().strip(" •*-–.")
        if normalized in seen:
            issue(
                e,
                "Repeated statement",
                "Duplicate text takes space.",
                "Merge the repeated lines.",
                "Review",
                "High",
            )
            poor.add(e["line"])
        seen.add(normalized)
        if re.search(r"\ufffd|\S{65,}|\t.*\t|\|.*\|.*\|", s):
            bad.add(e["line"])
            issue(
                e,
                "Parsing risk",
                "Unbroken text or multiple columns can disrupt reading order.",
                "Review extracted text and use a single column.",
                "High",
            )
        if s[0] in "-•*–":
            bullets.add(s[0])
            if len(bullets) > 1 and s[0] != next(
                x["text"][0] for x in entries if x["text"][0] in bullets
            ):
                issue(
                    e,
                    "Mixed bullet styles",
                    "Inconsistent list markers.",
                    "Use one bullet style throughout.",
                )
                poor.add(e["line"])
        for pattern, title, why, fix in [
            (
                r"^(helped|worked on|assisted|responsible for|involved in)\b",
                "Weak verb",
                "Your contribution is unclear.",
                "Describe your specific action and its object.",
            ),
            (
                r"\b(expert|world.class|best|exceptional)\b",
                "Unsupported claim",
                "A superlative needs support.",
                "Point to a concrete demonstration.",
            ),
            (
                r"\b(various|stuff|things|etc|cutting.edge|several technologies)\b",
                "Ambiguous description",
                "The technical scope is vague.",
                "Name the system, method and outcome.",
            ),
            (
                r"\b(\w+)\s+\1\b",
                "Repeated word",
                "Possible grammar error.",
                "Remove the duplicate word.",
            ),
        ]:
            if re.search(pattern, normalized):
                issue(e, title, why, fix)
                poor.add(e["line"])
        if e in claims:
            if re.search(
                r"\b\d+([.,]\d+)?\s*(%|x\b|ms\b|users|tests|requests|hours|minutes|seconds|teams|records|customers|days|services|projects|endpoints)",
                s,
                re.I,
            ):
                strong += 1
                issue(
                    e,
                    "Measurable result",
                    "A quantity gives scale.",
                    "Check that the unit and baseline are defensible.",
                    "Strength",
                )
            else:
                issue(
                    e,
                    "Missing measurable outcome",
                    "No recognized result or scale on this line.",
                    "Add a verified measure if available, or a concrete qualitative result.",
                )
    n = len(entries)
    present = [
        "Skills" in groups,
        "Education" in groups,
        bool(groups & {"Experience", "Internships"}),
        "Projects" in groups,
    ]
    dimensions = {}
    for k, count, total, why in [
        ("Structure", sum(present), 4, "core sections populated"),
        ("Parsing", n - len(bad), n, "lines without parsing flags"),
        ("Evidence", strong, len(claims), "claim lines with a recognized measure"),
        ("Clarity", n - len(poor), n, "lines without style flags"),
    ]:
        dimensions[k] = dict(
            score=pct(count, total),
            weight=WEIGHTS[k],
            evidence=f"{count}/{total} {why}",
        )
    score = round(
        sum((v["score"] or 0) * v["weight"] for v in dimensions.values())
        / sum(WEIGHTS.values())
    )
    return dict(
        score=score,
        dimensions=dimensions,
        issues=issues,
        sections=sorted(groups),
        years=re.findall(r"\b\d+\+? years?\b", body, re.I),
    )


def graph(entries, skills):
    nodes = []
    edges = []

    def add(key, name, kind, lines):
        nodes.append(dict(key=key, name=name[:150], kind=kind, data=lines))

    for s in skills:
        add(s, s, category(s), [e["line"] for e in entries if s in e["skills"]])
        for prereq in ASSOCIATIONS.get(s, []):
            if prereq in skills:
                edges.append(
                    dict(source=s, target=prereq, relation="Related foundation")
                )
    for e in entries:
        group = e["section"]
        if group in (
            "Projects",
            "Experience",
            "Education",
            "Certifications",
            "Achievements",
            "Internships",
        ):
            key = "line-" + str(e["line"])
            add(key, e["text"], group, [e["line"]])
            for s in e["skills"]:
                edges.append(
                    dict(source=key, target=s, relation="Mentions in " + group.lower())
                )
    return nodes, edges


def decode(body):
    req = []
    preferred = []
    pref = False
    for line in body.splitlines():
        if re.search(r"preferred|nice.to.have|bonus|optional", line, re.I):
            pref = True
        elif re.search(r"required|must|minimum|responsibilit", line, re.I):
            pref = False
        (preferred if pref else req).extend(detect(line))
    fields = {
        "Experience": r"\d+\+?\s*(?:years?|yrs?)",
        "Education": r"bachelor|master|degree|ph\.?d|b\.?tech",
        "Location / mode": r"remote|on.site|hybrid|location|based in",
        "Responsibilities": r"build|design|implement|manage|maintain|responsib|develop|collaborate|lead|deliver|test\b",
        "Domain": r"cloud|security|data|frontend|backend|machine learning|mobile|devops",
    }
    return dict(
        required=list(dict.fromkeys(req)),
        preferred=[s for s in dict.fromkeys(preferred) if s not in req],
        fields={
            k: [s for s in body.splitlines() if re.search(p, s, re.I)][:8]
            for k, p in fields.items()
        },
    )


def match(body, resume, skills, extra=()):
    d = decode(body)
    allskills = d["required"] + d["preferred"]
    known = set(skills) | set(extra)
    found = [s for s in allskills if s in known]
    missing = [s for s in allskills if s not in known]
    partial = {s: [k for k in ASSOCIATIONS.get(s, []) if k in known] for s in missing}
    a, b = vectors([body, resume])
    keys = set(keywords(body))
    present = keys & set(keywords(resume))
    coverage = pct(len(found), len(allskills))
    req = set(d["required"])
    weighted = pct(len(found) + len(req.intersection(found)), len(allskills) + len(req))
    years = lambda s: max(
        [int(m) for m in re.findall(r"(\d+)\+?\s*years?", s, re.I)], default=0
    )
    return dict(
        **d,
        matched=found,
        missing=missing,
        partial={s: v for s, v in partial.items() if v},
        coverage=coverage,
        compatibility=weighted,
        keyword=pct(len(present), len(keys)),
        gaps=sorted(keys - present)[:25],
        similarity=round(max(0, min(1, similarity(a, b))) * 100),
        method="Semantic cosine" if isinstance(a, list) else "Lexical cosine",
        experience=pct(years(resume), years(body))
        if years(resume) and years(body)
        else None,
    )
