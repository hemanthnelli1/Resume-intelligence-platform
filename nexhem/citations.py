"""Resolve provider references against only the evidence actually sent."""

import re

LABEL = re.compile(r"\[([^\[\]\n]{1,85})\]")
LINE = re.compile(r"\bL(\d+)$")
COMMON = set(
    "a an and at be by for from has have how i in is it me my of on or the this that their to use with you your resume experience project projects skills work score ats line section improve example".split()
)


def normalize(reply, sources):
    """Canonicalize known references. Never turn arbitrary output into a link."""
    labels = list(sources)
    aliases = {}
    for i, name in enumerate(labels, 1):
        aliases[name.casefold()] = name
        aliases[f"s{i}"] = name
        if match := LINE.search(name):
            aliases["l" + match[1]] = name
            aliases["line " + match[1]] = name

    cited = set()

    def resolve(match):
        raw = match[1].strip()
        found = []
        for value in re.split(r"\s*[,;|]\s*", raw):
            clean = re.sub(r"^(?:sources?|citation)\s*:?\s*", "", value, flags=re.I)
            key = re.sub(r"\s+", " ", clean.strip("* `")).casefold()
            if key in aliases:
                name = aliases[key]
                if name not in found:
                    found.append(name)
                    cited.add(name)
        if found:
            return " ".join(f"[{key}]" for key in found)
        if re.fullmatch(
            r"(?:sources?[: ]*)?(?:S\d+|[\w &/-]*\bL\d+|line \d+|resume v\d+)",
            raw,
            re.I,
        ):
            return "(unverified reference)"
        return match[0]

    text = LABEL.sub(resolve, reply)
    # Keep machine matches distinct from the model's citations. Never attach
    # unsupported sources to a claim solely because they were in its prompt.
    related = []
    plain = LABEL.sub("", text).casefold()
    words = set(re.findall(r"[\w+#.]+", plain.replace(".", " "))) - COMMON
    for name, item in sources.items():
        if name in cited:
            continue
        if LINE.search(name) and isinstance(item, str):
            terms = set(re.findall(r"[\w+#]+", item.casefold())) - COMMON
            shared = {word for word in words & terms if len(word) >= 3}
            if len(shared) >= 2 or any(
                len(word) >= 6 and word in plain for word in shared
            ):
                related.append((len(shared), name))
        if name.startswith("Resume v") and isinstance(item, dict):
            score = item.get("estimatedATS")
            if ("ats" in plain or "score" in plain) and re.search(
                rf"\b{score}\b", plain
            ):
                related.append((8, name))
        if name == "Job fit" and isinstance(item, dict):
            score = item.get("weightedSkills")
            if ("job" in plain or "match" in plain) and re.search(
                rf"\b{score}\s*%", plain
            ):
                related.append((7, name))
    related.sort(key=lambda pair: -pair[0])
    return text, [label for _, label in related[:2]]
