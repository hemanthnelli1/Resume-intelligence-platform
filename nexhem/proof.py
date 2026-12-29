"""Read-only, bounded public GitHub metadata. No clones or build steps."""

import os, re, time, json
from urllib.parse import quote
import requests
from .analysis import detect

cache = {}
stats = {"hits": 0, "misses": 0}
api_reset = 0


class MetadataLimited(Exception):
    pass


def public_files(repo):
    """Read a small fixed set of public files without API credentials."""
    files = {}
    for name in ("README.md", "requirements.txt", "package.json", "pyproject.toml"):
        try:
            with requests.get(
                f"https://raw.githubusercontent.com/{repo}/HEAD/{name}",
                timeout=(3, 5),
                stream=True,
                allow_redirects=False,
            ) as response:
                if response.status_code in (403, 429):
                    break
                if response.status_code != 200:
                    continue
                content = next(response.iter_content(32768), b"")
                if content:
                    files[name] = content.decode("utf-8", "replace")
        except requests.RequestException:
            break
    if not files:
        raise ValueError(
            "GitHub metadata is rate limited and no public project files were available. Retry later."
        )
    readme = files.pop("README.md", "")
    docs = ["README.md"] if readme else []
    return dict(
        repo=repo,
        languages={},
        activity=[],
        truncated=True,
        description="Partial review from public files. GitHub's API limit prevented a full tree, language and commit check.",
        signals={"Docs": docs, "Manifests": list(files)},
        structure=docs + list(files),
        code=detect("\n".join(files.values())),
        docs=detect(readme),
    )


def inspect(repo, claim):
    repo = re.sub(r"^https://github.com/", "", repo.strip().rstrip("/")).removesuffix(
        ".git"
    )
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,39}/[\w.-]{1,100}", repo) or repo.split("/")[
        1
    ] in (".", ".."):
        raise ValueError(
            "Enter a public github.com/owner/repository link or owner/repository."
        )
    if cache.get(repo, (0,))[0] > time.monotonic():
        stats["hits"] += 1
        result = cache[repo][1]
    else:
        stats["misses"] += 1

        def get(path, raw=False):
            global api_reset
            if time.time() < api_reset:
                raise MetadataLimited()
            h = {
                "Accept": "application/vnd.github.raw+json"
                if raw
                else "application/vnd.github+json"
            }
            if os.getenv("GITHUB_TOKEN"):
                h["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
            try:
                with requests.get(
                    "https://api.github.com/repos/" + repo + path,
                    headers=h,
                    timeout=(4, 10),
                    stream=True,
                    allow_redirects=False,
                ) as r:
                    if r.status_code == 429 or (
                        r.status_code == 403
                        and (
                            r.headers.get("X-RateLimit-Remaining") == "0"
                            or r.headers.get("Retry-After")
                        )
                    ):
                        reset = r.headers.get("X-RateLimit-Reset", "")
                        retry = r.headers.get("Retry-After", "")
                        api_reset = max(
                            time.time() + (int(retry) if retry.isdigit() else 60),
                            int(reset) if reset.isdigit() else 0,
                        )
                        raise MetadataLimited()
                    if r.status_code == 403:
                        raise ValueError(
                            "GitHub access denied. Check the repository visibility."
                        )
                    if r.status_code != 200:
                        return None
                    body = bytearray()
                    for chunk in r.iter_content(32768):
                        body.extend(chunk)
                        if len(body) > 1500000:
                            return None
                    return (
                        body.decode("utf-8", "replace")[:32000]
                        if raw
                        else json.loads(body)
                    )
            except requests.RequestException:
                raise ValueError("GitHub is unavailable. Retry later.")

        try:
            result = metadata(repo, get)
        except MetadataLimited:
            result = public_files(repo)
        if len(cache) > 128:
            cache.clear()
        cache[repo] = (time.monotonic() + (120 if result["truncated"] else 600), result)
    skills = detect(claim)
    verdicts = {
        s: "Supported by available evidence"
        if s in result["code"]
        else "Partially supported"
        if s in result["docs"]
        else "Insufficient information"
        if result["truncated"]
        else "Not independently verified"
        for s in skills
    }
    return dict(**result, claim=claim, verdicts=verdicts)


def metadata(repo, get):
    meta = get("")
    if not meta or meta.get("private", True) or meta.get("visibility") != "public":
        raise ValueError("Insufficient information. Repository unavailable or private.")
    tree = (
        get("/git/trees/" + quote(meta["default_branch"], safe="") + "?recursive=1")
        or {}
    )
    paths = [f["path"] for f in tree.get("tree", [])]
    langs = get("/languages") or {}
    commits = get("/commits?per_page=10") or []
    readme = get("/readme", True) or ""
    manifest = [
        p
        for p in paths
        if p.split("/")[-1]
        in (
            "requirements.txt",
            "pyproject.toml",
            "package.json",
            "go.mod",
            "Cargo.toml",
            "pom.xml",
        )
    ][:3]
    dependencies = "\n".join(get("/contents/" + quote(m), True) or "" for m in manifest)
    signals = {
        k: [p for p in paths if re.search(pattern, p, re.I)][:8]
        for k, pattern in {
            "Tests": r"(^|/)(tests?|spec|pytest)|\.(spec|test)\.",
            "CI": r"^\.github/workflows/.*\.ya?ml$",
            "Deployment": r"dockerfile|compose\.ya?ml|render.yaml|vercel.json|procfile|netlify.toml",
            "Docs": r"readme|^docs/",
        }.items()
    }
    signals["Manifests"] = manifest
    return dict(
        repo=repo,
        languages=langs,
        description=(meta.get("description") or "")[:240],
        activity=[
            x["commit"]["author"]["date"]
            for x in commits
            if x.get("commit", {}).get("author")
        ],
        signals=signals,
        structure=list(dict.fromkeys(p.split("/")[0] for p in paths))[:15],
        code=detect(
            " ".join(langs)
            + " "
            + dependencies
            + " "
            + " ".join(sum(signals.values(), []))
        ),
        docs=detect(readme),
        truncated=tree.get("truncated", not paths),
    )
