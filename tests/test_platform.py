import io, json
import pytest
import pymupdf
from sqlalchemy import select, func
import app
from nexhem import providers as ai, analysis as a, db, documents, proof

BODY = """Candidate
Skills: Python React.js C++ C# Docker
Education
University
Experience
Built a Python API supporting 20 users
Projects
Worked on various Flask tools"""
JOB = "Required: Python, Docker, SQL\nPreferred: Kubernetes\nRemote\nMinimum 3 years experience"


@pytest.fixture(autouse=True)
def isolate(monkeypatch, tmp_path):
    e = db.migrate("sqlite:///" + str(tmp_path / "data.db"))
    monkeypatch.setattr(app, "engine", e)
    app.limits.clear()
    app.app.config.update(TESTING=True)
    for k in (
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "GEMINI_MODEL",
        "GROQ_MODEL",
        "FALLBACK_MODEL",
        "SEMANTIC_MODEL",
        "TESSDATA_PREFIX",
        "GITHUB_TOKEN",
    ):
        monkeypatch.delenv(k, raising=False)
    ai.CACHE.clear()
    a.encoder.cache_clear()
    yield
    e.dispose()


def login(action="guest", client=None, **fields):
    c = client or app.app.test_client()
    c.environ_base["HTTP_X_CSRF"] = c.get("/api/bootstrap").json["csrf"]
    r = c.post("/api/auth/" + action, json=fields)
    assert r.status_code == 200, r.data
    c.environ_base["HTTP_X_CSRF"] = r.json["csrf"]
    return c


def events(r):
    assert r.status_code == 200, r.data
    return [
        json.loads(x[6:])
        for x in r.get_data(as_text=True).splitlines()
        if x.startswith("data: ")
    ]


def analyze(c, body=BODY):
    rows = events(c.post("/api/analyze", data={"body": body}))
    assert len(rows) == 10, rows
    return rows[-1]["version"]


def test_aliases_and_boundaries():
    assert a.detect("C++, C#, ReactJS react.js NodeJS TypeScript") == [
        "C++",
        "C#",
        "React",
        "Node.js",
        "TypeScript",
    ]
    assert "Java" not in a.detect("JavaScript")
    assert "Python" not in a.detect("pythonic")
    assert a.segment(BODY)[1]["section"] == "Skills"


def test_render_readiness_and_temporary_storage(monkeypatch):
    monkeypatch.setattr(app, "render_host", True)
    monkeypatch.setenv("RENDER_GIT_COMMIT", "1234567890abcd")
    c = app.app.test_client()
    assert c.get("/api/bootstrap").json["temporaryStorage"]
    assert c.get("/ready").json["revision"] == "1234567890ab"
    monkeypatch.setenv("SQLITE_PERSISTENT_DISK", "true")
    assert not c.get("/api/bootstrap").json["temporaryStorage"]


def test_ocr_rejects_incorrect_download(monkeypatch):
    from urllib3.response import HTTPResponse

    class Response:
        status_code = 200
        raw = HTTPResponse(body=io.BytesIO(b"wrong file"), preload_content=False)

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

    monkeypatch.setenv("RENDER", "true")
    monkeypatch.setattr(documents.requests, "get", lambda *_a, **_kw: Response())
    assert documents.ocr_data() is None


def test_score_independent_of_job():
    d = a.diagnose(a.segment(BODY), BODY)
    assert d["dimensions"]["Evidence"]["points"] == 20
    assert d["dimensions"]["Structure"]["points"] == 15  # Missing contact details
    assert sum(i["deduction"] for i in d["issues"]) == 100 - d["score"]
    assert d["score"] == round(
        sum(x["score"] * x["weight"] for x in d["dimensions"].values()) / 100
    )
    assert {"Weak verb", "Ambiguous description"} <= {i["title"] for i in d["issues"]}
    m = a.match(JOB, BODY, a.detect(BODY))
    assert m["matched"] == ["Python", "Docker"] and m["missing"] == [
        "SQL",
        "Kubernetes",
    ]
    assert m["coverage"] == 50 and m["compatibility"] == 57
    assert m["partial"] == {"Kubernetes": ["Docker"]}
    assert a.match("Needs a relevant degree", BODY, [])["coverage"] is None


def pdf(text="", password=False):
    with pymupdf.open() as d:
        p = d.new_page()
        if text:
            p.insert_text((40, 40), text)
        if password:
            return d.tobytes(
                encryption=pymupdf.PDF_ENCRYPT_AES_256,
                owner_pw="owner",
                user_pw="reader",
            )
        return d.tobytes()


@pytest.mark.parametrize("ext", ["pdf", "docx", "txt"])
def test_documents(ext):
    c = login()
    raw = {
        "pdf": pdf(BODY),
        "docx": documents.docx(BODY, a.HEADINGS, True).read(),
        "txt": BODY.encode(),
    }[ext]
    result = events(
        c.post("/api/analyze", data={"file": (io.BytesIO(raw), "resume." + ext)})
    )
    assert result[-1].get("version"), result
    v = c.get("/api/state").json["active"]
    if ext == "pdf":
        path = f"/api/version/{v['id']}/preview/1"
        assert c.get(path).mimetype == "image/jpeg"
        assert login().get(path).status_code == 404
    assert "Python" in [x["name"] for x in v["skills"]]
    assert any(e["target"] == "Flask" for e in v["graph_relationships"])
    assert c.post("/api/docx", json={"body": v["body"]}).data.startswith(b"PK")


@pytest.mark.parametrize(
    "raw,name,mime,why",
    [
        (pdf(), "blank.pdf", "application/pdf", "Scanned"),
        (pdf(BODY, True), "locked.pdf", "application/pdf", "encrypted"),
        (b"%PDF-broken", "bad.pdf", "application/pdf", "document"),
        (b"x" * 60, "bad.pdf", "application/pdf", "match"),
        (b"x" * 60, "x.exe", "text/plain", "Choose"),
        (b"\0" * 25, "a.txt", "text/plain", "readable"),
        (b"x" * 32, "x.txt", "text/html", "matching"),
        (b"x" * 5300000, "x.txt", "text/plain", "5 MB"),
    ],
)
def test_invalid(raw, name, mime, why):
    c = login()
    r = events(c.post("/api/analyze", data={"file": (io.BytesIO(raw), name, mime)}))
    assert why in r[-1]["error"]
    assert not c.get("/api/state").json["versions"]


def test_auth_ownership_and_persistence():
    c = app.app.test_client()
    assert c.get("/api/state").status_code == 401
    assert c.post("/api/auth/guest", json={}).status_code == 403
    credentials = dict(email="synthetic@example.invalid", password="test-only-password")
    c = login("register", name="Fixture", **credentials)
    v = analyze(c)
    j = c.post("/api/jobs", data={"name": "Engineer", "body": JOB}).json["id"]
    assert c.post("/api/draft", json={"body": "draft"}).status_code == 200
    other = login()
    assert other.get("/api/version/" + str(v)).status_code == 404
    assert other.get("/api/state?version=" + str(v)).status_code == 404
    assert other.post("/api/profile", json={"job": j}).status_code == 404
    assert other.delete("/api/remove/versions/" + str(v)).status_code == 404
    assert (
        other.post(
            "/api/scenario", json={"version": v, "role": "Backend Engineer"}
        ).status_code
        == 404
    )
    assert other.get("/api/diagnostics").status_code == 403
    assert c.post("/api/logout", json={}).status_code == 200
    assert c.get("/api/state").status_code == 401
    c = login("login", **credentials)
    state = c.get("/api/export").json
    assert state["draft"] == "draft" and state["versions"][0]["body"] == BODY
    assert "password" not in str(state)
    assert (
        c.delete("/api/remove/account/0", json={"password": "wrong"}).status_code == 403
    )
    assert c.delete("/api/remove/account/0", json=credentials).status_code == 200
    with app.engine.connect() as dbconn:
        for t in [db.evidence, db.matches, db.jobs, db.versions, db.edges]:
            assert dbconn.scalar(select(func.count()).select_from(t)) == 0


def test_draft_and_interview_validation():
    c = login()
    assert c.post("/api/draft", json={"body": "x" * 50001}).status_code == 400
    assert (
        c.post("/api/jobs", data={"name": "Test", "body": "short"}).status_code == 400
    )
    assert (
        c.post(
            "/api/interview", json={"mode": "invalid", "level": "Adaptive"}
        ).status_code
        == 400
    )
    assert c.post("/api/profile", json=[]).status_code == 400
    assert c.get("/health").json["ai_engine"] == "Local only"
    assert c.get("/ready").status_code == 200
    assert c.get("/status").headers["X-Content-Type-Options"] == "nosniff"


def test_ai_consent_retrieval_and_clear(monkeypatch):
    seen = []

    def fake(prompt):
        seen.append(prompt)
        yield "Response"
        yield " text"

    monkeypatch.setattr(ai, "stream", fake)
    c = login()
    d = dict(
        tool="resume",
        question="How is Python used?",
        page="Overview",
        version=analyze(c),
        save=True,
    )
    assert c.post("/api/ai", json=d).status_code == 400
    c.post("/api/profile", json={"external": True})
    assert events(c.post("/api/ai", json=d))[-1]["sources"] == []
    assert "Flask" not in seen[-1]
    assert events(c.post("/api/ai", json=dict(d, context=True)))[-1]["done"]
    assert "Flask" in seen[-1]
    assert c.get("/api/state").json["messages"][0]["answer"] == "Response text"
    other = login()
    other.post("/api/profile", json={"external": True})
    assert other.post("/api/ai", json=dict(d, context=True)).status_code == 404
    assert other.get("/api/state").json["messages"] == []
    assert c.post("/api/ai", json=dict(d, tool="delete")).status_code == 400
    c.delete("/api/remove/messages/0")
    assert c.get("/api/state").json["messages"] == []


@pytest.mark.parametrize("code", [401, 403, 404, 429, 503])
def test_provider_error_is_sanitized(monkeypatch, code):
    calls = []

    class Response:
        status_code = code

        def close(self):
            pass

    monkeypatch.setenv("GROQ_API_KEY", "fixture-secret")
    monkeypatch.setattr(
        ai.requests, "request", lambda *args, **kwargs: calls.append(1) or Response()
    )
    monkeypatch.setattr(ai.time, "sleep", lambda _: None)
    with pytest.raises(ai.Unavailable) as err:
        list(ai.stream("question"))
    assert len(calls) == (3 if code == 503 else 1)
    assert "fixture-secret" not in str(err)
    c = login()
    assert analyze(c)
    assert c.get("/api/state").json["active"]["score"] > 0


def test_model_fallback(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "fixture")
    monkeypatch.setenv("GEMINI_MODEL", "absent")
    monkeypatch.setenv("FALLBACK_MODEL", "allowed")
    monkeypatch.setattr(ai, "models", lambda *_: ["allowed"])
    monkeypatch.setattr(ai, "chunks", lambda p, m, q: iter([m]))
    assert list(ai.stream("request")) == ["allowed"]


def test_reject_external_hosts():
    with pytest.raises(ValueError):
        proof.inspect("https://example.invalid/a/b", "description")


def test_no_ai_local_fallback():
    c = login()
    c.post("/api/profile", json={"external": True})
    assert (
        "No AI key"
        in events(
            c.post(
                "/api/ai", json=dict(question="Hello", page="Overview", tool="general")
            )
        )[-1]["error"]
    )
    assert not c.get("/api/state").json["messages"]
    assert analyze(c)


def test_scoped_drafts_and_deletion():
    c = login()
    first = analyze(c)
    second = analyze(c, BODY + "\nSQL")
    assert (
        c.post(
            "/api/draft", json={"version": first, "body": "Working copy"}
        ).status_code
        == 200
    )
    assert c.get("/api/state").json["draft"] is None
    assert c.get(f"/api/state?version={first}").json["draft"] == "Working copy"
    assert c.delete(f"/api/remove/versions/{first}").status_code == 200
    assert c.get("/api/export").json["drafts"] == []
    assert c.get(f"/api/version/{second}").status_code == 200


def test_rewrite_rejects_invented_facts(monkeypatch):
    c = login()
    payload = {"line": "Built Python services for 50 teams"}
    assert c.post("/api/ai/rewrite", json=payload).status_code == 403
    c.post("/api/profile", json={"external": True})
    for text, code in [
        ("Created Python services for [[N0]] teams", 200),
        ("Led 500 teams", 503),
        ("Created Redis for [[N0]] teams", 503),
    ]:
        monkeypatch.setattr(
            ai, "stream", lambda *_, **kw: iter([json.dumps(dict(revision=text))])
        )
        assert c.post("/api/ai/rewrite", json=payload).status_code == code


def test_rewrite_restores_only_original_metrics(monkeypatch):
    c = login()
    c.post("/api/profile", json={"external": True})
    payload = {"line": "Built 3 Python services for 1,200 uploads at 99.5% uptime."}
    for answer in [
        "Developed [[N0]] Python services for [[N1]] uploads at [[N2]] uptime.",
        "Developed [[N0]] Python services with [[N1]] uploads.",
        "Developed [[N1]] Python services for [[N0]] uploads at [[N2]] uptime.",
        "Built [[N0]] Python services for [[N1]] uploads at [[N2]] uptime in 2 days.",
    ]:

        def generate(prompt, **kw):
            assert "1,200" not in prompt and "99.5%" not in prompt
            yield json.dumps({"revision": answer})

        monkeypatch.setattr(ai, "stream", generate)
        response = c.post("/api/ai/rewrite", json=payload)
        if answer.startswith("Developed [[N0]] Python services for"):
            assert (
                response.json["revision"]
                == "Developed 3 Python services for 1,200 uploads at 99.5% uptime."
            )
        else:
            assert response.status_code == 503


def test_rate_limit():
    c = login()
    for _ in range(15):
        c.post("/api/ai/check", json={})
    assert c.post("/api/ai/check", json={}).status_code == 429


def test_groq_stream_response(monkeypatch):
    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            pass

        def iter_lines(self, **kwargs):
            yield b'data: {"choices":[{"delta":{"content":"hello"}}]}'
            yield b"data: [DONE]"

    monkeypatch.setattr(ai, "call", lambda *_args, **_kw: Reply())
    assert list(ai.chunks("groq", "test", "prompt")) == ["hello"]


def test_groq_prefers_general_text_and_tries_available_alternate(monkeypatch):
    class Models:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def json(self):
            return {
                "data": [
                    {"id": name}
                    for name in (
                        "allam-2-7b",
                        "openai/gpt-oss-120b",
                        "groq/compound",
                        "openai/gpt-oss-20b",
                        "openai/gpt-oss-safeguard-20b",
                    )
                ]
            }

    attempts = []

    def generate(p, name, prompt):
        attempts.append(name)
        if len(attempts) == 1:
            raise ai.Unavailable("Model or endpoint unavailable for this account.")
        yield "ok"

    monkeypatch.setenv("GROQ_API_KEY", "fixture")
    monkeypatch.setattr(ai, "call", lambda *_args, **_kw: Models())
    monkeypatch.setattr(ai, "chunks", generate)
    assert list(ai.stream("hello")) == ["ok"]
    assert attempts == ["openai/gpt-oss-20b", "openai/gpt-oss-120b"]
    assert ai.status()["fallback"] == attempts[1]


def test_limited_github_reports_partial_evidence(monkeypatch):
    calls = []

    class Reply:
        def __init__(self, url):
            self.headers = {"X-RateLimit-Remaining": "0"}
            self.status_code = (
                403
                if "api.github.com" in url
                else 200
                if url.endswith("README.md")
                else 404
            )

        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def iter_content(self, size):
            yield b"We use Python."

    def respond(url, **opts):
        assert not opts["allow_redirects"]
        if "raw.githubusercontent.com" in url:
            assert "headers" not in opts
        calls.append(url)
        return Reply(url)

    monkeypatch.setenv("GITHUB_TOKEN", "test")
    monkeypatch.setattr(proof, "api_reset", 0)
    monkeypatch.setattr(proof, "cache", {})
    monkeypatch.setattr(proof.requests, "get", respond)
    report = proof.inspect("sample/example", "Python Java")
    assert report["truncated"] and not report["activity"]
    assert report["verdicts"] == {
        "Python": "Partially supported",
        "Java": "Insufficient information",
    }
    assert proof.inspect("sample/example", "SQL")["verdicts"] == {
        "SQL": "Insufficient information"
    }
    assert len(calls) == 5


GRADUATE = """Sample Student
graduate@example.invalid
Education
BSc in Computer Science
Skills
Python, SQL
Academic projects
Built a Python search tool for 24 users."""
PROFESSIONAL = """Example Professional
professional@example.invalid
Skills
Flask, Python, Docker
Education
BSc Software Engineering
Work Experience
Built Flask tools supporting 120 users.
Reduced service latency by 12% using Docker."""
SWITCHER = """Example Analyst
switcher@example.invalid
Skills
SQL, Python
Education
Diploma in accounting
Employment
Coordinated a team to reconcile financial data.
Projects
Created a SQL dashboard for 5 teams."""


@pytest.mark.parametrize(
    "body,stage",
    [
        (GRADUATE, "graduate"),
        (PROFESSIONAL, "professional"),
        (SWITCHER, "switcher"),
        (BODY, "auto"),
        ("Candidate with a nonstandard paragraph only", "auto"),
        ("Contact\nSkills: SQL\nProjects\nTest\nSQL", "graduate"),
    ],
)
def test_rubric_accounting_and_repeatability(body, stage):
    result = a.diagnose(a.segment(body), body, stage)
    assert result == a.diagnose(a.segment(body), body, stage)
    assert result["rubric"] == "ATS-2.0"
    assert result["score"] == sum(x["points"] for x in result["dimensions"].values())
    assert sum(x["weight"] for x in result["dimensions"].values()) == 100
    for category, dimension in result["dimensions"].items():
        rows = [x for x in result["issues"] if x["category"] == category]
        assert (
            sum(x["deduction"] for x in rows)
            == dimension["weight"] - dimension["points"]
        )
        assert all(x["text"] and x["fix"] and x["why"] and x["basis"] for x in rows)
    if stage == "graduate":
        assert not any("Missing experience" in x["title"] for x in result["issues"])
    if body == GRADUATE:
        assert result["dimensions"]["Evidence"]["points"] == 25


def test_preview_does_not_save_and_optional_job_is_separate():
    c = login()
    for ext, raw in [
        ("docx", documents.docx(GRADUATE, a.HEADINGS, True).read()),
        ("pdf", pdf(GRADUATE)),
        ("txt", GRADUATE.encode()),
    ]:
        res = c.post("/api/preview", data={"file": (io.BytesIO(raw), "resume." + ext)})
        assert "Python" in res.json["body"]
    assert not c.get("/api/state").json["versions"]
    payload = {
        "body": GRADUATE,
        "stage": "graduate",
        "standalone": "true",
        "jobDescription": JOB
        + "\nEligible to work in Oregon\nBachelor degree\nBuild APIs",
    }
    rows = events(c.post("/api/analyze", data=payload))
    assert "Matching job requirements" in [x.get("stage") for x in rows]
    state = c.get("/api/state").json
    v = state["active"]
    assert state["preferences"]["job"] == state["jobs"][0]["id"]
    assert {"Eligibility", "Education", "Responsibilities"} <= {
        x["field"] for x in state["jobs"][0]["match"]["checks"]
    }
    events(c.post("/api/analyze", data={**payload, "jobDescription": ""}))
    state = c.get("/api/state").json
    assert state["active"]["score"] == v["score"]
    assert state["preferences"]["job"] is None
    assert len(state["jobs"]) == 1


def test_simulation_is_owned_non_persistent_and_equals_saved_revision():
    c = login()
    vid = analyze(c, GRADUATE)
    payload = {"version": vid, "body": GRADUATE.replace("24 users", "people")}
    assert login().post("/api/simulate", json=payload).status_code == 404
    preview = c.post("/api/simulate", json=payload).json
    assert preview["original"]["score"] > preview["preview"]["score"]
    assert len(c.get("/api/state").json["versions"]) == 1
    events(c.post("/api/analyze", data={"body": payload["body"], "stage": "graduate"}))
    actual = c.get("/api/state").json["active"]
    assert preview["preview"]["score"] == actual["score"]
    assert preview["preview"]["dimensions"] == actual["data"]["dimensions"]


def test_safety_response_and_schema(monkeypatch):
    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def iter_lines(self, **kwargs):
            yield b'data: {"promptFeedback":{"blockReason":"SAFETY"}}'

    def respond(*args, **kwargs):
        config = kwargs["json"]["generationConfig"]
        assert config["responseMimeType"] == "application/json"
        assert config["responseSchema"]["required"] == ["revision"]
        return Reply()

    monkeypatch.setattr(ai, "call", respond)
    with pytest.raises(ai.Unavailable, match="blocked"):
        list(ai.chunks("gemini", "fixture", "hello", True))


@pytest.mark.parametrize(
    "provider,finish,ok",
    [
        ("gemini", None, False),
        ("gemini", "MAX_TOKENS", False),
        ("gemini", "STOP", True),
        ("groq", None, False),
        ("groq", "length", False),
        ("groq", "stop", True),
    ],
)
def test_only_completed_provider_streams_are_saved(monkeypatch, provider, finish, ok):
    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def iter_lines(self, **kwargs):
            if provider == "groq":
                yield b'data: {"choices":[{"delta":{"content":"Example"}}]}'
                end = {"choices": [{"delta": {}, "finish_reason": finish}]}
            else:
                yield b'data: {"candidates":[{"content":{"parts":[{"text":"Example"}]}}]}'
                end = {"candidates": [{"finishReason": finish}]}
            if finish:
                yield b"data: " + json.dumps(end).encode()
                if provider == "groq":
                    yield b"data: [DONE]"

    monkeypatch.setenv(provider.upper() + "_API_KEY", "fixture")
    monkeypatch.setattr(ai, "models", lambda *_: ["example", "alternate"])
    monkeypatch.setattr(ai, "call", lambda *_args, **_kw: Reply())
    c = login()
    c.post("/api/profile", json={"external": True})
    payload = dict(tool="resume", page="HEM AI", question="Review", save=True)
    rows = events(c.post("/api/ai", json=payload))
    assert [e["token"] for e in rows if "token" in e] == ["Example"]
    assert bool(rows[-1].get("done")) is ok
    assert bool(rows[-1].get("error")) is not ok
    assert len(c.get("/api/state").json["messages"]) == int(ok)


def test_citations_use_only_supplied_sources_and_distinguish_matches():
    from nexhem.citations import normalize

    sources = {
        "Projects L14": "Built a Python deployment pipeline.",
        "Skills": ["Python"],
        "Resume v22": {"estimatedATS": 85},
    }
    text, matches = normalize(
        "Built a Python deployment pipeline [S1, S2]. [L14] [Line 14] [s32] [Projects L88]",
        sources,
    )
    assert text.count("[Projects L14]") == 3 and "[Skills]" in text
    assert "L88" not in text and "s32" not in text and not matches
    text, matches = normalize(
        "The ATS score is 85. Describe the deployment pipeline.", sources
    )
    assert matches == ["Resume v22", "Projects L14"] and "[" not in text
    assert normalize("Improve your resume.", sources) == ("Improve your resume.", [])
    assert normalize("This is missing [S1].", {})[1] == []


def test_voice_citation_stream_matches_saved_response(monkeypatch):
    def answer(prompt):
        assert "live voice call" in prompt
        supplied = json.loads(prompt.split("\n")[-1])["evidence"]
        first = next(
            key for key, item in supplied.items() if item["label"] == "Experience L6"
        )
        yield "Python ["
        yield first + "]."

    monkeypatch.setattr(ai, "stream", answer)
    c = login()
    vid = analyze(c)
    c.post("/api/profile", json={"external": True})
    rows = events(
        c.post(
            "/api/ai",
            json=dict(
                voice=True,
                tool="resume",
                page="HEM AI",
                context=True,
                save=True,
                version=vid,
                question="Python API?",
            ),
        )
    )
    assert rows[-1]["answer"] == "Python [Experience L6]."
    assert rows[-1]["answer"] == c.get("/api/state").json["messages"][0]["answer"]
    assert rows[-1]["version"] == vid


def test_voice_requires_consent_valid_audio_and_does_not_save(monkeypatch):
    c = login()

    def post(data):
        return c.post(
            "/api/ai/transcribe", data=data, content_type="audio/webm;codecs=opus"
        )

    clip = b"\x1aE\xdf\xa3" + b"0" * 300
    assert post(clip).status_code == 403
    c.post("/api/profile", json={"external": True})
    assert post(clip).status_code == 503
    monkeypatch.setenv("GROQ_API_KEY", "test")
    assert post(b"x" * 120).status_code == 400
    assert post(clip + b"a" * (1536 * 1024)).status_code == 400

    class Reply:
        status_code = 200

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def json(self):
            return dict(text="Explain Python", segments=[dict(no_speech_prob=0.02)])

    def handle(url, **kwargs):
        assert url.endswith("/audio/transcriptions")
        assert kwargs["data"]["model"] == "whisper-large-v3-turbo"
        assert kwargs["files"]["file"][1] == clip
        return Reply()

    monkeypatch.setattr(ai.requests, "post", handle)
    assert post(clip).json == {"text": "Explain Python"}
    assert not c.get("/api/state").json["messages"]
    Reply.status_code = 429
    assert "quota" in post(clip).json["error"]


def test_voice_context_stays_within_the_call(monkeypatch):
    prompts = []

    def generate(prompt):
        prompts.append(prompt)
        yield "Understood."

    monkeypatch.setattr(ai, "stream", generate)
    c = login()
    c.post("/api/profile", json={"external": True})
    previous = {"question": "What is Python?", "answer": "A language."}
    req = dict(
        voice=True,
        tool="general",
        page="HEM AI",
        question="How do I use it?",
        context=False,
        save=False,
        recent=[previous],
    )
    assert events(c.post("/api/ai", json=req))[-1]["done"]
    assert "Python" in prompts[-1]
    assert not c.get("/api/state").json["messages"]
    assert c.post("/api/ai", json=dict(req, recent=[previous] * 3)).status_code == 400
    assert events(c.post("/api/ai", json=dict(req, voice=False)))[-1]["done"]
    assert "Python" not in prompts[-1]


def test_role_ideas_match_evidence_and_exclude_generic_skills():
    c = login()

    def analyze(body):
        assert events(c.post("/api/analyze", data={"body": body, "name": "Example"}))[
            -1
        ].get("version")
        return c.get("/api/state").json["active"]

    weak = analyze(
        "Candidate\nEducation\nExample University\nSkills\nGit SQL Python Communication\nProjects\nWorked with people"
    )
    assert all(r["role"] == "Python Developer" for r in weak["recommendations"])
    assert (
        a.recommend_roles(
            [{"key": "Git", "data": [3]}, {"key": "SQL", "data": [3]}], ""
        )
        == []
    )
    strong = analyze(
        "Candidate\nSkills\nJava, SQL, Git, JUnit, Spring Boot\nProjects\nBuilt a Java REST API in Spring Boot for students."
    )
    best = strong["recommendations"][0]
    assert (
        best["role"] == "Java Developer"
        and best["line"] == 4
        and best["demonstrated"] == 3
    )
    assert best["missing"] == []
    assert len(strong["recommendations"]) <= 3
    with app.engine.connect() as conn:
        sources = app.retrieve(
            conn, strong, None, "general", "What roles can I apply to?"
        )
        assert sources["Role ideas"][0]["example"] == best["role"]


def test_voice_pcm_layout_language_and_limits(monkeypatch):
    import wave

    c = login()
    c.post("/api/profile", json={"external": True})
    monkeypatch.setenv("GROQ_API_KEY", "test")
    raw = io.BytesIO()
    with wave.open(raw, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", ""))
        wav.writeframes(b"\x00\x01" * 16000)
    clip = raw.getvalue()

    def post(body, language="en"):
        return c.post(
            "/api/ai/transcribe",
            data=body,
            content_type="audio/wav",
            headers={"X-Speech-Language": language},
        )

    assert post(clip[:-2]).status_code == 400
    assert post(clip, "invalid").status_code == 400
    assert post(clip + b"\0" * 960000).status_code == 400

    class Result:
        status_code = 200

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def json(self):
            return {"text": "Which roles?"}

    def check(url, **kwargs):
        assert kwargs["data"]["language"] == "en"
        assert kwargs["data"]["model"] == "whisper-large-v3"
        assert kwargs["files"]["file"] == ("turn.wav", clip, "audio/wav")
        return Result()

    monkeypatch.setattr(ai.requests, "post", check)
    assert post(clip).json == {"text": "Which roles?"}
    assert not c.get("/api/state").json["messages"]
