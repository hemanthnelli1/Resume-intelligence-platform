import re
from .analysis import keywords, pct

MODES = [
    "HR",
    "Technical",
    "Behavioral",
    "Project deep dive",
    "Resume-based",
    "Job-description-based",
    "Mixed",
    "Mock coding",
]
LEVELS = ["Beginner", "Intermediate", "Advanced", "Adaptive"]


def question(mode, level, skills, project, role, previous):
    n = len(previous)
    if mode not in MODES or level not in LEVELS or n >= 5:
        raise ValueError("Check interview settings or finish the session.")
    last = previous[-1] if previous else None
    if level == "Adaptive":
        level = (
            "Intermediate"
            if not last
            else "Advanced"
            if last["data"]["score"] >= 75
            else "Beginner"
        )
    if mode == "Mixed":
        mode = [MODES[i] for i in [0, 1, 3, 2, 4]][n]
    topic = skills[n % len(skills)] if skills else "a tool you have used"
    base = {
        "HR": f"What brings you to {role} and how does your background fit?",
        "Technical": f"How does {topic} work, and when would you choose it?",
        "Behavioral": "Describe a disagreement about a technical decision. How did you resolve it?",
        "Project deep dive": f"Walk me through a design decision behind “{project}”.",
        "Resume-based": f"What evidence best demonstrates your experience with {topic}?",
        "Job-description-based": f"How would you use {topic} to meet the requirements of {role}?",
        "Mock coding": [
            "Write a function returning the first unique item in a list.",
            "How would you handle empty input and duplicate values? Show tests.",
            "Explain the time and space cost of your approach.",
            "How would you adapt the function for a stream?",
            "Write a test for the most difficult edge case.",
        ][n],
    }[mode]
    if last and mode != "Mock coding":
        excerpt = " ".join(last["answer"].split()[:12])
        follow = [
            "",
            "What specifically was your contribution?",
            "Which alternative did you rule out and why?",
            "What could go wrong and how would you detect it?",
            "What evidence would show the outcome?",
        ][n]
        base = (
            f"You mentioned “{excerpt}…”. {follow}"
            if n % 2
            else f"{base} Relate this to “{excerpt}…”."
        )
    return (
        base
        + " "
        + {
            "Beginner": "Use a concrete example.",
            "Intermediate": "Explain your reasoning.",
            "Advanced": "Include constraints and trade-offs.",
        }[level]
    )


def evaluate(q, a):
    related = set(keywords(q)) & set(keywords(a))
    checks = {
        "Topic overlap": bool(related),
        "Explanation": bool(
            re.search(
                r"\b(because|since|so that|therefore|to avoid|in order|instead|why)\b",
                a,
                re.I,
            )
        ),
        "Concrete example": bool(
            re.search(
                r"\d|example|\bI (built|used|tested|led|made|designed|implemented|chose)|return\b",
                a,
                re.I,
            )
        ),
        "Detail": len(a.split()) >= 30,
    }
    return dict(
        score=pct(sum(checks.values()), len(checks)),
        checks=checks,
        topics=[k for k, v in checks.items() if not v],
        shared=sorted(related)[:6],
    )
