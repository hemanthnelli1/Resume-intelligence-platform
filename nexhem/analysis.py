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
    "Python Developer": "Python Flask SQL Git REST API Testing",
    "Java Developer": "Java Spring Boot SQL Git JUnit REST API",
    "Data Analyst": "SQL Excel Data Analysis Tableau Power BI Data Visualization",
    "Data Engineer": "SQL Python ETL Spark Kafka Data Modeling",
    "Android Developer": "Android Kotlin Java Git REST API",
    "iOS Developer": "iOS Swift Git REST API Testing",
    "Test Automation Engineer": "Testing Selenium Pytest Postman Git",
    "AI/ML Engineer": "Python Machine Learning PyTorch SQL Statistics Docker",
    "Full-Stack Developer": "JavaScript React Node.js SQL Git REST API",
    "Backend Engineer": "Python SQL PostgreSQL Docker REST API Redis",
    "Frontend Engineer": "HTML CSS JavaScript TypeScript React Accessibility",
    "Cloud Engineer": "AWS Linux Docker Terraform Kubernetes",
    "DevOps Engineer": "Linux Docker Kubernetes CI/CD Terraform GitHub Actions",
    "Data Scientist": "Python Statistics Machine Learning SQL Pandas Data Visualization",
    "Cybersecurity Engineer": "Computer Networks Linux Python Incident Response Network Security",
}


# Titles need field-specific support. Generic tools alone provide little signal.
ROLE_SIGNALS = {
    "Python Developer": "Python",
    "Java Developer": "Java",
    "Data Analyst": "Data Analysis Tableau Power BI Data Visualization",
    "Data Engineer": "ETL Spark Kafka Data Modeling",
    "Android Developer": "Android Kotlin",
    "iOS Developer": "iOS Swift",
    "Test Automation Engineer": "Selenium Pytest",
    "AI/ML Engineer": "Machine Learning PyTorch",
    "Full-Stack Developer": "React JavaScript",
    "Backend Engineer": "PostgreSQL REST API Redis",
    "Frontend Engineer": "React HTML CSS TypeScript",
    "Cloud Engineer": "AWS Terraform Kubernetes",
    "DevOps Engineer": "CI/CD Kubernetes Terraform GitHub Actions",
    "Data Scientist": "Statistics Machine Learning Pandas",
    "Cybersecurity Engineer": "Incident Response Network Security",
}


@lru_cache(maxsize=1)
def role_profiles():
    return [
        (role, detect(profile), set(detect(ROLE_SIGNALS[role])))
        for role, profile in ROLES.items()
    ]


def recommend_roles(nodes, body):
    """Rank example profiles by skill overlap and show supporting resume lines."""
    evidence = {n["key"]: n["data"] for n in nodes if n["data"]}
    work = {
        e["line"] for e in segment(body) if e["section"] in {"Projects", "Experience"}
    }
    ideas = []
    for title, target, signals in role_profiles():
        matched = [skill for skill in target if skill in evidence]
        if len(matched) < 2 or not signals.intersection(matched):
            continue
        if title == "Full-Stack Developer" and not {
            "Node.js",
            "REST API",
            "SQL",
        }.intersection(matched):
            continue
        counts = Counter(line for skill in matched for line in evidence[skill])
        line = max(counts, key=lambda i: (i in work, counts[i], -i))
        ideas.append(
            dict(
                role=title,
                matched=matched,
                missing=[s for s in target if s not in evidence],
                line=line,
                demonstrated=sum(
                    bool(work.intersection(evidence[skill])) for skill in matched
                ),
            )
        )
    return sorted(
        ideas,
        key=lambda r: (
            -len(r["matched"]) / (len(r["matched"]) + len(r["missing"])),
            -r["demonstrated"],
            r["role"],
        ),
    )[:3]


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


RUBRIC = "ATS-2.0"
DEFAULT_WEIGHTS = {
    "Parsing": 25,
    "Structure": 20,
    "Skills": 20,
    "Evidence": 25,
    "Clarity": 10,
}
WEIGHTS = json.loads(os.getenv("SCORE_WEIGHTS", json.dumps(DEFAULT_WEIGHTS)))
if (
    WEIGHTS.keys() != DEFAULT_WEIGHTS.keys()
    or any(type(n) != int or n <= 0 for n in WEIGHTS.values())
    or sum(WEIGHTS.values()) != 100
):
    raise ValueError(
        "SCORE_WEIGHTS must specify the five positive integer weights totalling 100"
    )
STAGES = ("auto", "graduate", "professional", "switcher")


def pct(a, b):
    return min(100, round(100 * a / b)) if b else None


def readability(entries):
    return {
        e["line"]
        for e in entries
        if re.search(r"\ufffd|\S{65,}|\t.*\t|\|.*\|.*\|", e["text"])
    }


def diagnose(entries, body, stage="auto", parsing_flags=None):
    if stage not in STAGES:
        raise ValueError("Select a valid career stage.")
    groups = {e["section"] for e in entries}
    inferred = stage == "auto"
    if inferred:
        stage = (
            "graduate"
            if "Experience" not in groups
            and groups & {"Projects", "Education", "Internships"}
            else "professional"
        )
    work = {"Experience", "Projects", "Internships", "Achievements"}
    demonstrated = bool(groups & work)
    skills = list(dict.fromkeys(k for e in entries for k in detect(e["text"])))
    examples = [e for e in entries if e["section"] in work and detect(e["text"])]
    contact = bool(re.search(r"[\w.+-]+@[\w.-]+\.\w+|(?:\+?\d[ .()-]*){9,14}", body))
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

    for section, present, fix in [
        (
            "contact details",
            contact,
            "Include a working email or phone number in plain text.",
        ),
        (
            "Skills",
            "Skills" in groups,
            "Group relevant tools you can demonstrate under Skills.",
        ),
        (
            "Education",
            bool(groups & {"Education", "Certifications"}),
            "Include applicable education, training or certificates.",
        ),
        (
            "experience or projects",
            demonstrated,
            "Describe an academic project, internship, volunteer contribution or employment you can verify.",
        ),
    ]:
        if not present:
            issue(
                {},
                "Missing " + section,
                "No recognizable " + section + " found in extracted text.",
                fix,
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
    bad = readability(entries) if parsing_flags is None else parsing_flags
    claim_lines = {e["line"] for e in claims}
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
        if e["line"] in bad:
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
        if e["line"] in claim_lines:
            if re.search(
                r"\b\d+([.,]\d+)?\s*(%|x\b|ms\b|users|tests|requests|hours|minutes|seconds|teams|records|customers|days|services|projects|endpoints)",
                s,
                re.I,
            ):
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
    n = max(len(entries), 1)
    for e in entries:
        if len(e["text"].split()) > 40 and e["section"] != "Skills":
            issue(
                e,
                "Long sentence",
                "Dense lines can bury your contribution.",
                "Split this into shorter statements while preserving the original meaning.",
            )
            poor.add(e["line"])
        if e["section"] == "Projects" and len(e["text"].split()) < 4:
            issue(
                e,
                "Unclear project description",
                "A title alone does not show your contribution.",
                "Describe the problem, your action and the verified result.",
            )
            poor.add(e["line"])
    if not skills:
        issue(
            {},
            "No recognized skill terms",
            "The local vocabulary did not identify named tools. It may miss terms from other fields.",
            "Use specific, accurate names for tools and methods in your field.",
        )
    elif not examples:
        issue(
            {},
            "Skills lack context",
            "No recognized skill appears in an experience or project section.",
            "Connect an existing skill to work you actually performed.",
        )
    if not claims:
        issue(
            {},
            "No detailed contribution",
            "No work or project statement with at least four words was found.",
            "Write a clear action, the object of your work and a verified result.",
            "High",
        )
    measurable = {x["line"] for x in issues if x["severity"] == "Strength"}
    action = re.compile(
        r"^(?:[•*–-]\s*)?(?:built|created|led|implemented|coordinated|managed|wrote|reduced|increased|developed|designed|delivered|improved|analyzed|maintained|tested|resolved|organized|supported|designed|launched|trained|automated|deployed|facilitated|researched|produced|evaluated|taught|collaborated)\b",
        re.I,
    )
    actions = [e for e in claims if action.search(e["text"])]
    if claims and not actions:
        issue(
            claims[0],
            "Unclear ownership",
            "No recognized action verb starts a contribution. This is an English-language heuristic.",
            "Lead with a verb that accurately describes your role.",
        )
    if not groups - {"Contact"}:
        issue(
            {},
            "No standard headings",
            "The text could not be grouped into recognized sections.",
            "Use plain headings such as Skills, Projects and Education.",
            "High",
        )
    if n < 3:
        issue(
            {},
            "Limited readable text",
            "Very few separate content lines were extracted.",
            "Use separate lines for contact details, skills and contributions.",
            "High",
        )
    dimensions = {}

    # Every loss is assigned once. Multiple examples share the deduction.
    def rule(category, fraction, titles, description):
        maximum = WEIGHTS[category]
        earned = round(maximum * fraction)
        dimensions[category] = dict(
            score=round(100 * earned / maximum),
            weight=maximum,
            points=earned,
            evidence=description,
        )
        for loss, names in titles:
            related = [x for x in issues if x["title"] in names]
            if not related:
                continue
            for index, item in enumerate(related):
                item["category"] = category
                item["deduction"] = (
                    item.get("deduction", 0)
                    + loss // len(related)
                    + int(index < loss % len(related))
                )

    # Allocate exact integer points by criterion with a final rounding reconciliation.
    def category_score(name, criteria):
        maximum = WEIGHTS[name]
        earned = round(
            sum(n * p for n, p, _, _ in criteria)
            * maximum
            / sum(n for n, _, _, _ in criteria)
        )
        loss = maximum - earned
        raw = [n * (1 - p) for n, p, _, _ in criteria]
        used = 0
        allocated = []
        for i, (_, _, names, _) in enumerate(criteria):
            cumulative = round(loss * sum(raw[: i + 1]) / sum(raw)) if sum(raw) else 0
            allocated.append((cumulative - used, names))
            used = cumulative
        rule(
            name,
            earned / maximum,
            allocated,
            " · ".join(description for _, _, _, description in criteria),
        )

    category_score(
        "Parsing",
        [
            (
                12,
                1 - min(1, len(bad) * 4 / n),
                {"Parsing risk"},
                f"{n - len(bad)}/{n} readable lines",
            ),
            (
                8,
                bool(groups - {"Contact"}),
                {"No standard headings"},
                "Headings recognized"
                if groups - {"Contact"}
                else "No standard headings",
            ),
            (5, n >= 3, {"Limited readable text"}, f"{n} content lines"),
        ],
    )
    category_score(
        "Structure",
        [
            (
                5,
                contact,
                {"Missing contact details"},
                "Contact found" if contact else "Contact unverified",
            ),
            (
                5,
                "Skills" in groups,
                {"Missing Skills"},
                "Skills section" if "Skills" in groups else "Skills heading absent",
            ),
            (
                4,
                bool(groups & {"Education", "Certifications"}),
                {"Missing Education"},
                "Training found"
                if groups & {"Education", "Certifications"}
                else "No education or training heading",
            ),
            (
                6,
                demonstrated,
                {"Missing experience or projects"},
                "Work or projects found" if demonstrated else "No work examples",
            ),
        ],
    )
    category_score(
        "Skills",
        [
            (
                10,
                bool(skills),
                {"No recognized skill terms"},
                f"{len(skills)} recognized skills",
            ),
            (
                10,
                bool(examples),
                {"Skills lack context"} if skills else {"No recognized skill terms"},
                f"{len(examples)} lines demonstrating tools",
            ),
        ],
    )
    goal = 1 if stage in ("graduate", "switcher") else 2
    outcomes = len(measurable)
    if 0 < outcomes < goal and outcomes == len(claims):
        issue(
            {},
            "Limited outcome evidence",
            "The professional rubric checks for two statements showing scale.",
            "If applicable, describe a second verified result. Never invent a number.",
        )
    category_score(
        "Evidence",
        [
            (
                10,
                bool(claims),
                {"No detailed contribution"},
                f"{len(claims)} project or work statements",
            ),
            (
                5,
                bool(actions),
                {"Unclear ownership"} if claims else {"No detailed contribution"},
                f"{len(actions)} action-led",
            ),
            (
                10,
                min(1, outcomes / goal),
                {"Limited outcome evidence", "Missing measurable outcome"}
                if claims
                else {"No detailed contribution"},
                f"{outcomes} measured · target {goal}",
            ),
        ],
    )
    category_score(
        "Clarity",
        [
            (
                10,
                1 - min(1, len(poor) * 2 / n),
                {
                    "Weak verb",
                    "Repeated word",
                    "Unsupported claim",
                    "Ambiguous description",
                    "Mixed bullet styles",
                    "Repeated statement",
                    "Unclear project description",
                    "Long sentence",
                },
                f"{n - len(poor)}/{n} lines without style flags",
            )
        ],
    )
    sections_by_line = {e["line"]: e["section"] for e in entries}
    source_lines = body.splitlines()
    for item in issues:
        item.setdefault("category", "Evidence")
        item.setdefault("deduction", 0)
        item["basis"] = (
            "Explicit text"
            if item["severity"] == "Strength"
            else "Inferred from text"
            if item["line"] >= 0
            else "Unverified in extracted text"
        )
        item["section"] = sections_by_line.get(item["line"], "Whole resume")
        if item["line"] >= 0:
            item["text"] = source_lines[item["line"]]
        else:
            item["text"] = (
                "Detected sections: " + ", ".join(sorted(groups - {"Contact"}))
                if groups - {"Contact"}
                else "No recognizable section headings."
            )
    issues.sort(
        key=lambda x: (
            x["severity"] == "Strength",
            -x["deduction"],
            x["severity"] != "High",
        )
    )
    return dict(
        score=sum(d["points"] for d in dimensions.values()),
        dimensions=dimensions,
        issues=issues,
        sections=sorted(groups),
        rubric=RUBRIC,
        stage=stage,
        inferred=inferred,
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
        "Eligibility": r"eligib|clearance|work authori|citizen|visa|permit|sponsor|right to work|residen",
        "Tools and technologies": r"tools?|technolog|framework|platform|stack|languages?",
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
    checks = []
    lines = resume.splitlines()
    tokenized = [set(keywords(line)) for line in lines]
    for field, requirements in d["fields"].items():
        for requirement in requirements:
            tokens = set(keywords(requirement))
            candidate = max(
                enumerate(tokenized),
                key=lambda line: len(tokens & line[1]),
                default=(-1, set()),
            )
            overlap = tokens & candidate[1]
            checks.append(
                {
                    "field": field,
                    "requirement": requirement,
                    "line": candidate[0] if overlap else -1,
                    "basis": "Possible overlap · verify manually"
                    if overlap
                    else "Unverified",
                    "terms": sorted(overlap)[:6],
                }
            )
    return dict(
        checks=checks,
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
