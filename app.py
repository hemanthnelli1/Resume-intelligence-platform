import json, logging, os, re, secrets, time
from concurrent.futures import ThreadPoolExecutor, wait
from threading import BoundedSemaphore
from collections import defaultdict, deque, Counter
from datetime import datetime, timedelta, timezone
from threading import Lock
from pathlib import Path
from dotenv import load_dotenv
from flask import (
    Flask,
    Response,
    abort,
    request,
    session,
    send_file,
    stream_with_context,
    send_from_directory,
    g,
)
from sqlalchemy import select, delete, update, func
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()
if __name__ == "__main__" and os.getenv("RENDER") == "true":
    # The existing Render service invokes python app.py. Start the WSGI
    # master before initializing any database connections or worker pools.
    import sys

    os.execv(
        sys.executable,
        [
            sys.executable,
            "-m",
            "gunicorn",
            "--bind",
            f"0.0.0.0:{int(os.getenv('PORT', '10000'))}",
            "--config",
            str(Path(__file__).with_name("gunicorn.conf.py")),
            "app:app",
        ],
    )

from nexhem import (
    db as db,
    analysis as a,
    providers as ai,
    proof,
    citations,
    documents as docs,
    interview,
)

app = Flask(__name__, static_folder="dist/assets", static_url_path="/assets")
render_host = os.getenv("RENDER") == "true"
prod = os.getenv("APP_ENV") == "production" or render_host
if prod and len(os.getenv("SECRET_KEY", "")) < 32:
    raise RuntimeError("Set a random SECRET_KEY of at least 32 characters")
app.config.update(
    SECRET_KEY=os.getenv("SECRET_KEY") or secrets.token_hex(32),
    MAX_CONTENT_LENGTH=6 * 1024 * 1024,
    SESSION_COOKIE_NAME="nexhem",
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SECURE=prod,
    SESSION_COOKIE_SAMESITE="Lax",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=24),
    SESSION_REFRESH_EACH_REQUEST=False,
)
engine = db.migrate()


def temporary_storage():
    return (
        render_host
        and engine.dialect.name == "sqlite"
        and os.getenv("SQLITE_PERSISTENT_DISK") != "true"
    )


limits = defaultdict(deque)
lock = Lock()
metrics = Counter()
workers = ThreadPoolExecutor(max_workers=2, thread_name_prefix="documents")
capacity = BoundedSemaphore(6)


def background(fn, *args, **kwargs):
    """Bound CPU work and let the SSE server detect disconnected clients."""
    if not capacity.acquire(blocking=False):
        raise ValueError("Document workers are busy. Retry in a moment.")
    job = workers.submit(fn, *args, **kwargs)
    job.add_done_callback(lambda _: capacity.release())
    try:
        while not wait([job], timeout=2).done:
            yield {"pending": True}
        return job.result()
    finally:
        job.cancel()


logging.basicConfig(level=logging.INFO, format="%(message)s")
logging.getLogger("werkzeug").setLevel(logging.ERROR)


def log(event, **fields):
    logging.info(json.dumps(dict(event=event, request_id=g.rid, **fields)))


def value(obj, key, maximum=180, optional=False):
    v = obj.get(key, "")
    if (
        not isinstance(v, str)
        or "\x00" in v
        or (not optional and not v.strip())
        or len(v) > maximum
    ):
        raise ValueError(f"Check {key} (up to {maximum} characters).")
    return v.strip()


def integer(obj, key):
    n = obj.get(key)
    if type(n) != int or n < 1 or n > 2147483647:
        raise ValueError("Invalid " + key)
    return n


def data():
    obj = request.get_json(silent=True)
    if not isinstance(obj, dict):
        raise ValueError("Send a JSON object.")
    return obj


@app.before_request
def guard():
    g.rid = secrets.token_hex(8)
    g.start = time.monotonic()
    if not request.path.startswith("/api/"):
        return
    if request.method != "GET":
        if not session.get("csrf") or not secrets.compare_digest(
            session["csrf"], request.headers.get("X-CSRF", "")
        ):
            abort(403)
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            abort(403)
    bucket = (
        "login"
        if request.path.startswith("/api/auth")
        else "ai"
        if request.path.startswith(("/api/ai", "/api/proof"))
        else "general"
    )
    with lock:
        if len(limits) > 10000:
            for k in list(limits):
                if limits[k][-1] < g.start - 60:
                    del limits[k]
        q = limits[request.remote_addr, bucket]
        while q and q[0] < g.start - 60:
            q.popleft()
        if len(q) >= {"login": 12, "ai": 15, "general": 300}[bucket]:
            abort(429)
        q.append(g.start)
    if request.endpoint in ("bootstrap", "auth", "example"):
        return
    if not session.get("key"):
        abort(401)
    with engine.connect() as c:
        g.user = (
            c.execute(select(db.users).where(db.users.c.session_key == session["key"]))
            .mappings()
            .first()
        )
        if not g.user:
            abort(401)
        g.uid = g.user["id"]
        g.doc = db.one(c, db.documents, db.documents.c.owner == g.uid)
        g.pref = db.one(c, db.preferences, db.preferences.c.owner == g.uid)["data"]


@app.after_request
def after(r):
    r.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "X-Request-ID": g.rid,
            "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
        }
    )
    if prod:
        r.headers["Strict-Transport-Security"] = "max-age=31536000"
    if request.path.startswith("/api"):
        r.headers["Cache-Control"] = "no-store"
        ms = round((time.monotonic() - g.start) * 1000)
        metrics["requests"] += 1
        metrics["latency_ms_total"] += ms
        metrics["errors"] += int(r.status_code >= 400)
        log("request", route=request.endpoint, status=r.status_code, ms=ms)
    return r


@app.errorhandler(Exception)
def error(e):
    if isinstance(e, HTTPException):
        if e.code == 401 and request.endpoint == "auth":
            return {"error": "Email or password is incorrect."}, 401
        return {
            "error": {
                401: "Session expired. Reload to sign in.",
                403: "Session check failed. Reload and retry.",
                413: "File too large. Maximum 5 MB.",
                429: "Too many requests. Wait a minute.",
            }.get(e.code, e.name)
        }, e.code
    if isinstance(e, ValueError):
        return {"error": str(e)}, 400
    if isinstance(e, LookupError):
        return {"error": "Record not found."}, 404
    if isinstance(e, IntegrityError):
        return {
            "error": "This record already exists. Check your account or try again."
        }, 409
    if isinstance(e, ai.Unavailable):
        return {"error": str(e)}, 503
    log("error", kind=type(e).__name__)
    return {"error": "Request failed. Reference " + g.rid}, 500


@app.get("/mark.svg")
def favicon():
    return send_from_directory("dist", "mark.svg")


@app.get("/")
def index():
    return send_from_directory("dist", "index.html")


@app.get("/health")
@app.get("/status")
def health():
    return {"status": "active", "ai_engine": ai.status()["state"]}


@app.get("/ready")
def ready():
    base = Path(app.root_path) / "dist"
    if not (base / "index.html").is_file() or not any(
        (base / "assets").glob("index-*.js")
    ):
        return {"status": "frontend unavailable"}, 503
    with engine.connect() as c:
        c.execute(select(db.users.c.id).limit(1))
    return {"status": "ready", "revision": os.getenv("RENDER_GIT_COMMIT", "")[:12]}


@app.get("/api/bootstrap")
def bootstrap():
    with engine.begin() as c:
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
        c.execute(
            delete(db.users).where(
                db.users.c.email == None, db.users.c.created < cutoff
            )
        )
        current = session.get("key") and c.scalar(
            select(db.users.c.id).where(db.users.c.session_key == session["key"])
        )
    return {
        "csrf": session.setdefault("csrf", secrets.token_urlsafe(28)),
        "signed": bool(current),
        "temporaryStorage": temporary_storage(),
    }


@app.post("/api/auth/<action>")
def auth(action):
    body = data()
    if action not in ("guest", "register", "login"):
        abort(404)
    key = secrets.token_urlsafe(36)
    email = password = None
    if action != "guest":
        email = value(body, "email", 254).lower()
        password = value(body, "password", 128)
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(password) < 10:
            raise ValueError("Enter a valid email and a 10–128 character password.")
    with engine.begin() as c:
        if action == "login":
            user = (
                c.execute(select(db.users).where(db.users.c.email == email))
                .mappings()
                .first()
            )
            if not user or not check_password_hash(user["password"], password):
                abort(401, description="Invalid login")
            c.execute(
                update(db.users)
                .where(db.users.c.id == user["id"])
                .values(session_key=key)
            )
        else:
            uid = db.insert(
                c,
                db.users,
                email=email,
                password=generate_password_hash(password) if password else None,
                session_key=key,
            )
            db.insert(
                c,
                db.profiles,
                owner=uid,
                name=value(body, "name", 80) if email else "Guest",
                goal="",
            )
            db.insert(c, db.documents, owner=uid, name="My resume", draft="")
            db.insert(
                c,
                db.preferences,
                owner=uid,
                data={
                    "theme": body.get("theme")
                    if body.get("theme") in ("light", "dark")
                    else "dark",
                    "external": False,
                },
            )
            db.insert(c, db.conversations, owner=uid)
    session.clear()
    session.permanent = True
    session.update(key=key, csrf=secrets.token_urlsafe(28))
    return {"csrf": session["csrf"]}


@app.post("/api/logout")
def logout():
    with engine.begin() as c:
        if g.user["email"]:
            c.execute(
                update(db.users).where(db.users.c.id == g.uid).values(session_key=None)
            )
        else:
            c.execute(delete(db.users).where(db.users.c.id == g.uid))
    session.clear()
    return {"ok": True}


def owned(c, t):
    return db.rows(c, t, t.c.owner == g.uid)


def version(c, id):
    return db.one(
        c, db.versions, db.versions.c.document == g.doc["id"], db.versions.c.id == id
    )


def conversation(c):
    return db.one(c, db.conversations, db.conversations.c.owner == g.uid)["id"]


def current(c, v):
    vs = db.versions
    if v:
        return version(c, v)
    latest = c.scalar(select(func.max(vs.c.id)).where(vs.c.document == g.doc["id"]))
    return version(c, latest) if latest else None


def detail(c, v):
    if not v:
        return None
    fields = {}
    for t in [db.skills, db.projects, db.nodes, db.edges, db.sections]:
        fields[t.name] = db.rows(c, t, t.c.version == v["id"])[::-1]
    fields["recommendations"] = a.recommend_roles(fields[db.nodes.name], v["body"])
    return {**v, **fields}


@app.get("/api/state")
def state():
    vs = db.versions
    with engine.connect() as c:
        versions = [
            dict(r)
            for r in c.execute(
                select(vs.c.id, vs.c.name, vs.c.created, vs.c.score)
                .where(vs.c.document == g.doc["id"])
                .order_by(vs.c.id.desc())
            ).mappings()
        ]
        v = current(c, request.args.get("version", type=int))
        jobs = owned(c, db.jobs)
        if v:
            comparisons = {
                row["job"]: row["data"]
                for row in db.rows(c, db.matches, db.matches.c.version == v["id"])
            }
            for j in jobs:
                j["match"] = comparisons.get(j["id"])

        def collection(parent, child, fk, field):
            records = owned(c, parent)
            by_id = {x["id"]: x for x in records}
            for item in records:
                item[field] = []
            if records:
                for row in reversed(db.rows(c, child, child.c[fk].in_(by_id.keys()))):
                    by_id[row[fk]][field].append(row)
            return records

        sessions = collection(db.interviews, db.answers, "interview", "answers")
        maps = collection(db.roadmaps, db.milestones, "roadmap", "steps")
        return dict(
            profile=owned(c, db.profiles)[0],
            email=g.user["email"],
            preferences=g.pref,
            versions=versions,
            active=detail(c, v),
            draft=(
                c.scalar(select(db.drafts.c.body).where(db.drafts.c.version == v["id"]))
                if v
                else None
            ),
            jobs=jobs,
            interviews=sessions,
            roadmaps=maps,
            proofs=owned(c, db.proofs),
            journal=owned(c, db.journal),
            applications=owned(c, db.applications),
            messages=db.rows(
                c, db.messages, db.messages.c.conversation == conversation(c)
            )[::-1],
            ai={
                k: v for k, v in ai.status().items() if k not in ("requests", "tokens")
            },
            roles=a.ROLES,
            prereqs=a.ASSOCIATIONS,
            headings=a.HEADINGS,
        )


@app.get("/api/version/<int:id>")
def revision(id):
    with engine.connect() as c:
        return detail(c, version(c, id))


@app.get("/api/export")
def export():
    result = state()
    with engine.connect() as c:
        result["versions"] = [
            detail(c, version(c, v["id"])) for v in result["versions"]
        ]
        ids = [v["id"] for v in result["versions"]]
        result["drafts"] = db.rows(c, db.drafts, db.drafts.c.version.in_(ids))
        result["matches"] = db.rows(c, db.matches, db.matches.c.version.in_(ids))
    return result


@app.post("/api/profile")
def profile():
    d = data()
    with engine.begin() as c:
        if "name" in d:
            c.execute(
                update(db.profiles)
                .where(db.profiles.c.owner == g.uid)
                .values(name=value(d, "name", 80), goal=value(d, "goal", 140, True))
            )
        settings = dict(g.pref)
        if "external" in d:
            settings["external"] = d["external"] is True
        if d.get("theme") in ("dark", "light"):
            settings["theme"] = d["theme"]
        if "job" in d:
            if d["job"] is not None:
                db.one(
                    c,
                    db.jobs,
                    db.jobs.c.id == integer(d, "job"),
                    db.jobs.c.owner == g.uid,
                )
            settings["job"] = d["job"]
        c.execute(
            update(db.preferences)
            .where(db.preferences.c.owner == g.uid)
            .values(data=settings)
        )
    return {"ok": True}


@app.post("/api/draft")
def draft():
    payload = data()
    body = payload.get("body")
    if not isinstance(body, str) or len(body) > 50000 or "\0" in body:
        raise ValueError("Draft exceeds 50,000 characters or contains invalid text.")
    with engine.begin() as c:
        v = current(c, integer(payload, "version") if "version" in payload else None)
        if not v:
            raise ValueError("Save a version first.")
        c.execute(delete(db.drafts).where(db.drafts.c.version == v["id"]))
        db.insert(c, db.drafts, version=v["id"], body=body)
    return {"ok": True}


def events(generator, event):
    @stream_with_context
    def run():
        start = time.monotonic()
        metrics[event + "_running"] += 1
        try:
            for payload in generator:
                yield "data: " + json.dumps(payload) + "\n\n"
            metrics[event + "_completed"] += 1
        except GeneratorExit:
            metrics[event + "_cancelled"] += 1
            generator.close()
            raise
        except Exception as e:
            metrics[event + "_failed"] += 1
            log(event + "_failed", kind=type(e).__name__)
            message = (
                str(e)
                if isinstance(e, (ValueError, ai.Unavailable))
                else "Processing failed. Retry or check the server configuration."
            )
            yield "data: " + json.dumps({"error": message}) + "\n\n"
        finally:
            metrics[event + "_running"] -= 1
            ms = round((time.monotonic() - start) * 1000)
            metrics[event + "_ms_total"] += ms
            log(event, ms=ms)

    return Response(
        run(), mimetype="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


def batch(c, t, vid, values):
    if values:
        c.execute(t.insert(), [dict(version=vid, **item) for item in values])


@app.post("/api/preview")
def file_preview():
    file = request.files.get("file")
    if not file:
        raise ValueError("Choose a document first.")
    return {"body": docs.clean(docs.extract(*docs.validate(file)))}


@app.post("/api/simulate")
def simulate():
    payload = data()
    text = docs.clean(payload.get("body"))
    with engine.connect() as c:
        original = version(c, integer(payload, "version"))
    entries = a.segment(text)
    if not entries:
        raise ValueError("Add content below the headings.")
    stage = original["data"].get("stage", "auto")
    result = a.diagnose(entries, text, stage)
    baseline = original["data"]
    if baseline.get("rubric") != a.RUBRIC:
        baseline = a.diagnose(
            a.segment(original["body"]), original["body"], result["stage"]
        )
    return {"original": baseline, "preview": result}


@app.post("/api/example")
def example():
    # A bounded read-only demonstration with the same checks as ingestion.
    payload = data()
    body = docs.clean(value(payload, "body", 2400))
    job = docs.clean(value(payload, "job", 1500))
    entries = a.segment(body)
    if not entries:
        raise ValueError("Add resume content.")
    skills = a.detect(body)
    return {
        "result": a.diagnose(entries, body),
        "skills": skills,
        "match": a.match(job, body, skills),
    }


@app.post("/api/analyze")
def analyze():
    file = request.files.get("file")
    # Werkzeug closes uploaded file handles before streaming the first event.
    buffer = file.read(5 * 1024 * 1024 + 1) if file else None
    name = value(request.form, "name", 150, True) or (
        file.filename[:150] if file else "Snapshot"
    )

    stage = value(request.form, "stage", 20, True) or "auto"
    job_text = value(request.form, "jobDescription", 50000, True)
    if job_text:
        job_text = docs.clean(job_text)
    job_title = value(request.form, "jobTitle", 140, True) or "Target role"

    def process():
        yield {"stage": "Validating document"}
        raw = docs.validate(file, buffer) if file else None
        yield {"stage": "Reading resume"}
        previews = []
        text = (
            (yield from background(docs.extract, *raw, previews=previews))
            if raw
            else request.form.get("body", "")
        )
        body = docs.clean(text)
        yield {"stage": "Extracting resume sections"}
        entries = a.segment(body)
        if not entries:
            raise ValueError("Add content below your section headings.")
        yield {"stage": "Checking ATS readability"}
        parsing_flags = a.readability(entries)
        projects = [
            dict(name=e["text"][:130], body=e["text"])
            for e in entries
            if e["section"] == "Projects"
        ]
        yield {"stage": "Identifying skills"}
        for e in entries:
            e["skills"] = a.detect(e["text"])
        skills = list(dict.fromkeys(s for e in entries for s in e["skills"]))
        yield {"stage": "Indexing resume evidence"}
        vectors = yield from background(a.index, entries)
        yield {"stage": "Evaluating content quality and missing information"}
        result = a.diagnose(entries, body, stage, parsing_flags)
        result["pages"] = len(previews)
        yield {"stage": "Connecting skill evidence"}
        nodes, edges = a.graph(entries, skills)
        yield {"stage": "Generating recommendations"}
        result["priorities"] = list(
            dict.fromkeys(
                x["title"] for x in result["issues"] if x["severity"] != "Strength"
            )
        )[:3]
        if job_text:
            yield {"stage": "Matching job requirements"}
        with engine.begin() as c:
            if job_text:
                add_job(c, job_title, job_text)
            elif request.form.get("standalone") == "true":
                c.execute(
                    update(db.preferences)
                    .where(db.preferences.c.owner == g.uid)
                    .values(data={**g.pref, "job": None})
                )
            vid = db.insert(
                c,
                db.versions,
                document=g.doc["id"],
                name=name,
                body=body,
                score=result["score"],
                data=result,
            )
            batch(
                c,
                db.previews,
                vid,
                [dict(page=i + 1, body=b) for i, b in enumerate(previews)],
            )
            batch(
                c,
                db.sections,
                vid,
                [
                    dict(
                        name=s,
                        body="\n".join(e["text"] for e in entries if e["section"] == s),
                    )
                    for s in result["sections"]
                ],
            )
            batch(
                c,
                db.skills,
                vid,
                [dict(name=s, category=a.category(s)) for s in skills],
            )
            for t, items in [
                (db.projects, projects),
                (db.nodes, nodes),
                (db.edges, edges),
                (db.evidence, vectors),
            ]:
                batch(c, t, vid, items)
            for job in owned(c, db.jobs):
                db.insert(
                    c,
                    db.matches,
                    job=job["id"],
                    version=vid,
                    data=a.match(job["body"], body, skills),
                )
        yield {"version": vid}

    return events(process(), "analysis")


@app.get("/api/version/<int:id>/preview/<int:page>")
def preview(id, page):
    with engine.connect() as c:
        version(c, id)
        image = db.one(
            c, db.previews, db.previews.c.version == id, db.previews.c.page == page
        )
        return Response(image["body"], mimetype="image/jpeg")


@app.post("/api/docx")
def docx():
    d = data()
    return send_file(
        docs.docx(docs.clean(d.get("body")), a.HEADINGS, d.get("modern") is True),
        download_name="resume.docx",
        as_attachment=True,
    )


@app.post("/api/jobs")
def jobs():
    file = request.files.get("file")
    body = docs.clean(
        docs.extract(*docs.validate(file)) if file else request.form.get("body", "")
    )
    name = value(request.form, "name", 140)
    with engine.begin() as c:
        return {"id": add_job(c, name, body)}


def add_job(c, name, body):
    if len(owned(c, db.jobs)) >= 20:
        raise ValueError("Remove a job before saving more than 20.")
    job = db.insert(c, db.jobs, owner=g.uid, name=name, body=body)
    for v in db.rows(c, db.versions, db.versions.c.document == g.doc["id"]):
        db.insert(
            c,
            db.matches,
            version=v["id"],
            job=job,
            data=a.match(body, v["body"], a.detect(v["body"])),
        )
    c.execute(
        update(db.preferences)
        .where(db.preferences.c.owner == g.uid)
        .values(data={**g.pref, "job": job})
    )
    return job


@app.post("/api/scenario")
def scenario():
    d = data()
    with engine.connect() as c:
        v = version(c, integer(d, "version"))
        skills = [
            s["name"] for s in db.rows(c, db.skills, db.skills.c.version == v["id"])
        ]
    role = value(d, "role", 140)
    body = value(d, "body", 50000, True) or a.ROLES.get(role)
    if not body:
        raise ValueError("Describe the skills for your custom role.")
    extra = a.detect(value(d, "extra", 1000, True))
    return {
        "base": a.match(body, v["body"], skills),
        "whatif": a.match(body, v["body"], skills, extra),
        "extra": extra,
    }


@app.post("/api/proof")
def verify():
    d = data()
    result = proof.inspect(value(d, "repo"), value(d, "claim", 3000))
    with engine.begin() as c:
        db.insert(c, db.proofs, owner=g.uid, name=result["repo"], data=result)
    return result


@app.post("/api/records/<kind>")
def record(kind):
    d = data()
    with engine.begin() as c:
        if kind == "applications":
            stage = value(d, "stage")
            if stage not in ("Interested", "Applied", "Interview", "Offer", "Closed"):
                raise ValueError("Select a valid stage.")
            fields = dict(
                name=value(d, "name"), stage=stage, notes=value(d, "notes", 2000, True)
            )
            if d.get("id"):
                c.execute(
                    update(db.applications)
                    .where(
                        db.applications.c.owner == g.uid,
                        db.applications.c.id == integer(d, "id"),
                    )
                    .values(**fields)
                )
            else:
                db.insert(c, db.applications, owner=g.uid, **fields)
        elif kind == "journal":
            db.insert(
                c,
                db.journal,
                owner=g.uid,
                name=value(d, "name"),
                body=value(d, "body", 15000),
            )
        elif kind == "roadmap":
            role = value(d, "name")
            steps = d.get("steps")
            if (
                not isinstance(steps, list)
                or not steps
                or len(steps) > 250
                or any(
                    not isinstance(s, str) or not s.strip() or len(s) > 100
                    for s in steps
                )
            ):
                raise ValueError("Choose at least one skill.")
            prev = next((m for m in owned(c, db.roadmaps) if m["name"] == role), None)
            old = {}
            if prev:
                old = {
                    s["name"]: s
                    for s in db.rows(
                        c, db.milestones, db.milestones.c.roadmap == prev["id"]
                    )
                }
                c.execute(delete(db.roadmaps).where(db.roadmaps.c.id == prev["id"]))
            rid = db.insert(c, db.roadmaps, owner=g.uid, name=role)
            for skill in dict.fromkeys(steps):
                prior = old.get(skill, {})
                db.insert(
                    c,
                    db.milestones,
                    roadmap=rid,
                    name=skill,
                    done=prior.get("done", 0),
                    proof=prior.get("proof", ""),
                )
        elif kind == "milestone":
            mid = integer(d, "id")
            row = db.one(c, db.milestones, db.milestones.c.id == mid)
            db.one(
                c,
                db.roadmaps,
                db.roadmaps.c.id == row["roadmap"],
                db.roadmaps.c.owner == g.uid,
            )
            c.execute(
                update(db.milestones)
                .where(db.milestones.c.id == mid)
                .values(
                    done=int(d.get("done") is True), proof=value(d, "proof", 1500, True)
                )
            )
        else:
            abort(404)
    return {"ok": True}


@app.delete("/api/remove/<kind>/<int:id>")
def remove(kind, id):
    with engine.begin() as c:
        if kind == "account":
            if g.user["email"] and not check_password_hash(
                g.user["password"], value(data(), "password", 128)
            ):
                abort(403)
            c.execute(delete(db.users).where(db.users.c.id == g.uid))
            session.clear()
        elif kind == "messages":
            c.execute(
                delete(db.messages).where(db.messages.c.conversation == conversation(c))
            )
        elif kind in ("documents", "versions"):
            vs = db.versions
            statement = delete(vs).where(vs.c.document == g.doc["id"])
            if kind == "versions":
                v = version(c, id)
                statement = statement.where(vs.c.id == id)
            c.execute(statement)
            if kind == "documents" or g.doc["draft"] == v["body"]:
                c.execute(
                    update(db.documents)
                    .where(db.documents.c.owner == g.uid)
                    .values(draft="")
                )
        else:
            t = {
                t.name: t
                for t in (
                    db.jobs,
                    db.proofs,
                    db.roadmaps,
                    db.interviews,
                    db.journal,
                    db.applications,
                )
            }.get(kind)
            if t is None:
                abort(404)
            db.one(c, t, t.c.owner == g.uid, t.c.id == id)
            c.execute(delete(t).where(t.c.owner == g.uid, t.c.id == id))
    return {"ok": True}


def context(c, d):
    v = version(c, integer(d, "version")) if d.get("version") else None
    j = (
        db.one(c, db.jobs, db.jobs.c.owner == g.uid, db.jobs.c.id == integer(d, "job"))
        if d.get("job")
        else None
    )
    return v, j


@app.post("/api/interview")
def practice():
    d = data()
    mode = value(d, "mode")
    level = value(d, "level")
    if mode not in interview.MODES or level not in interview.LEVELS:
        raise ValueError("Select a valid interview.")
    with engine.begin() as c:
        v, j = context(c, d)
        if mode == "Job-description-based" and not j:
            raise ValueError("Select a job first.")
        if mode in ("Resume-based", "Project deep dive") and not v:
            raise ValueError("Add a resume first.")
        skills = a.detect((j or {}).get("body", "")) + a.detect(
            (v or {}).get("body", "")
        )
        project = (
            next(
                (
                    s["text"][:160]
                    for s in a.segment(v["body"])
                    if s["section"] == "Projects"
                ),
                "your last project",
            )
            if v
            else "your last project"
        )
        history = d.get("history", [])
        if (
            not isinstance(history, list)
            or len(history) > 5
            or any(not isinstance(x, dict) for x in history)
        ):
            raise ValueError("Invalid transcript.")
        transcript = []
        for entry in history:
            q = interview.question(
                mode,
                level,
                skills,
                project,
                j["name"] if j else "your target role",
                transcript,
            )
            answer = value(entry, "answer", 5000)
            transcript.append(
                dict(question=q, answer=answer, data=interview.evaluate(q, answer))
            )
        if d.get("end") or len(history) == 5:
            if not transcript:
                raise ValueError("Answer a question first.")
            seconds = d.get("seconds")
            if type(seconds) != int or not 0 <= seconds < 86400:
                raise ValueError("Invalid duration.")
            score = round(sum(e["data"]["score"] for e in transcript) / len(transcript))
            iid = db.insert(
                c,
                db.interviews,
                owner=g.uid,
                name=mode,
                difficulty=level,
                score=score,
                seconds=seconds,
            )
            for e in transcript:
                db.insert(c, db.answers, interview=iid, **e)
            return {"id": iid}
        return dict(
            history=transcript,
            question=interview.question(
                mode,
                level,
                skills,
                project,
                j["name"] if j else "your target role",
                transcript,
            ),
        )


TOOLS = {
    "resume": "Explain the resume dimensions and recommend edits.",
    "skill": "Inspect skill evidence and gaps.",
    "jobs": "Compare opportunities.",
    "projects": "Assess project evidence and limits.",
    "question": "Ask one relevant interview question.",
    "answer": "Review the answer for technical correctness, relevance, clarity and completeness.",
    "roadmap": "Suggest a learning plan with prerequisites.",
    "versions": "Compare saved snapshots.",
    "general": "Help with the request.",
    "rewrite": "Return only the revised text. Preserve facts and numbers. Do not add claims.",
}


def redact(s):
    return re.sub(
        r"[\w.+-]+@[\w.-]+|https?://\S+|\+?\d[\d\s().-]{8,}\d", "[redacted]", s
    )


def retrieve(c, v, j, tool, question):
    sources = {}
    if v:
        items = [
            r
            for r in db.rows(c, db.evidence, db.evidence.c.version == v["id"])
            if not r["source"].startswith("Contact ")
        ]
        query = a.vectors([question])[0]
        top = sorted(
            items, key=lambda r: a.similarity(query, r["embedding"]), reverse=True
        )[:6]
        for r in top:
            sources.setdefault(r["source"], redact(r["body"][:420]))
        sources["Resume v" + str(v["id"])] = {
            "dimensions": v["data"]["dimensions"],
            "estimatedATS": v["score"],
            "rubric": v["data"].get("rubric", "legacy"),
            "stage": v["data"].get("stage", "unknown"),
        }
        sources["Priority checks"] = [
            {
                "finding": x["title"],
                "why": x["why"],
                "fix": x["fix"],
                "line": x["line"] + 1 if x["line"] >= 0 else None,
            }
            for x in v["data"]["issues"]
            if x["severity"] != "Strength"
        ][:5]
        sources["Skills"] = [
            s["name"] for s in db.rows(c, db.skills, db.skills.c.version == v["id"])
        ][:50]
        if tool == "general" and re.search(
            r"\b(role|roles|appl(?:y|ication)|careers?|positions?|jobs?|suitable)\b",
            question,
            re.I,
        ):
            ideas = a.recommend_roles(
                db.rows(c, db.nodes, db.nodes.c.version == v["id"]), v["body"]
            )
            sources["Role ideas"] = [
                {"example": r["role"], "found": r["matched"], "not seen": r["missing"]}
                for r in ideas
            ]
        if tool == "versions":
            sources["Versions"] = [
                (redact(r["name"]), r["score"])
                for r in db.rows(c, db.versions, db.versions.c.document == g.doc["id"])[
                    :8
                ]
            ]
    if j:
        sources["Target role"] = redact(j["name"]) + " " + redact(j["body"][:1200])
        if v:
            match = db.one(
                c,
                db.matches,
                db.matches.c.job == j["id"],
                db.matches.c.version == v["id"],
            )["data"]
            sources["Gaps"] = match["missing"]
            sources["Job fit"] = {
                "weightedSkills": match["compatibility"],
                "matched": match["matched"],
                "partial": match["partial"],
            }
    if tool == "jobs" and v:
        ratings = {
            x["job"]: x["data"]["compatibility"]
            for x in db.rows(c, db.matches, db.matches.c.version == v["id"])
        }
        sources["Opportunities"] = [
            (redact(job["name"]), ratings.get(job["id"]))
            for job in owned(c, db.jobs)[:8]
        ]
    if tool == "roadmap":
        sources["Learning"] = [
            (
                r["name"],
                [
                    m["name"]
                    for m in db.rows(
                        c, db.milestones, db.milestones.c.roadmap == r["id"]
                    )
                    if m["done"]
                ],
            )
            for r in owned(c, db.roadmaps)[:2]
        ]
    if tool == "skill" and v:
        sources["Related evidence"] = [
            (x["source"], x["target"], x["relation"])
            for x in db.rows(c, db.edges, db.edges.c.version == v["id"])
        ][:25]
    if tool == "projects":
        sources["Project Proof"] = [
            (p["name"], p["data"]["verdicts"]) for p in owned(c, db.proofs)[:4]
        ]
    if tool in ("question", "answer") and owned(c, db.interviews):
        latest = owned(c, db.interviews)[0]
        sources["Last practice"] = [
            (r["question"], redact(r["answer"][:500]))
            for r in db.rows(c, db.answers, db.answers.c.interview == latest["id"])[:2]
        ]
    return sources


METRIC = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?%?")


def protect_metrics(line):
    # Let the provider edit the wording without spelling out, rounding or
    # replacing measured values. Restore these tokens only on the server.
    slots = {}

    def remember(match):
        key = f"[[N{len(slots)}]]"
        slots[key] = match.group()
        return key

    return METRIC.sub(remember, line), slots


@app.post("/api/ai/rewrite")
def rewrite():
    if not g.pref.get("external"):
        abort(403)
    d = data()
    original = value(d, "line", 3000)
    role = value(d, "role", 140, True)
    line, slots = protect_metrics(redact(original))
    prompt = (
        "Edit this resume line for clarity. Keep the original language and facts. "
        "Copy each placeholder such as [[N0]] exactly once, unchanged, in its original order. "
        "Never spell out or add numbers. Do not add qualifications, technologies, claims, "
        "metrics, citations or formatting. Return only JSON with one string field named revision.\n"
        + json.dumps(dict(line=line, role=redact(role)))
    )
    raw = (
        "".join(ai.stream(prompt, structured=True))
        .strip()
        .removeprefix("```json")
        .removesuffix("```")
        .strip()
    )
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict) or set(parsed) != {"revision"}:
            raise ValueError()
        revision = value(parsed, "revision", 3500)
        if re.findall(r"\[\[N\d+\]\]", revision) != list(slots):
            raise ValueError()
        revision = re.sub(r"\[\[N\d+\]\]", lambda m: slots[m.group()], revision)
        if (
            "\n" in revision
            or "[redacted]" in revision
            or set(a.detect(revision)) - set(a.detect(original))
        ):
            raise ValueError()
        if METRIC.findall(revision) != METRIC.findall(original):
            raise ValueError()
    except ValueError:
        raise ai.Unavailable(
            "Could not verify the revised line. Edit it manually or retry."
        )
    return {"revision": revision}


@app.post("/api/ai/transcribe")
def voice_input():
    if not g.pref.get("external"):
        abort(403)
    if not request.content_length or request.content_length > 1536 * 1024:
        raise ValueError("Keep voice questions under 30 seconds.")
    return {
        "text": ai.transcribe(
            request.get_data(cache=False),
            request.mimetype,
            request.headers.get("X-Speech-Language", "auto"),
        )
    }


@app.post("/api/ai")
def assistant():
    d = data()
    if not g.pref.get("external"):
        raise ValueError("Enable external AI in Settings before sending text.")
    question = value(d, "question", 6000)
    tool = value(d, "tool", 30)
    page = value(d, "page", 50)
    if tool not in TOOLS:
        raise ValueError("Unknown tool.")
    with engine.connect() as c:
        v, j = context(c, d)
        sources = retrieve(c, v, j, tool, question) if d.get("context") is True else {}
        cid = conversation(c)
        if d.get("context") is True and d.get("save") is True:
            sources["Recent chat"] = [
                (redact(x["question"][:240]), redact(x["answer"][:300]))
                for x in db.rows(c, db.messages, db.messages.c.conversation == cid)[:2]
                if x["data"].get("version") == (v["id"] if v else None)
            ][::-1]
    if (
        d.get("voice") is True
        and d.get("recent") is not None
        and not (d.get("save") is True and d.get("context") is True)
    ):
        recent = d["recent"]
        if (
            not isinstance(recent, list)
            or len(recent) > 2
            or not all(isinstance(r, dict) for r in recent)
        ):
            raise ValueError("Invalid call history.")
        if recent:
            sources["Recent chat"] = [
                (redact(value(r, "question", 240)), redact(value(r, "answer", 300)))
                for r in recent
            ]
    # Preserve the entire question and omit whole low-priority sources when
    # necessary. Never cut serialized JSON or cite evidence that was omitted.
    selected = {}
    budget = 14500 - len(question)
    for label, record in sources.items():
        cost = len(json.dumps({label: record}, ensure_ascii=False))
        if cost <= budget:
            selected[label] = record
            budget -= cost
    sources = selected
    evidence = {
        f"S{i}": {"label": label, "content": content}
        for i, (label, content) in enumerate(sources.items(), 1)
    }
    voice = d.get("voice") is True
    prompt = (
        TOOLS[tool]
        + (
            " This is a live voice call. Answer conversationally in the language of the question, in one or two short sentences, up to 55 words. Write numeric scores as digits. Append evidence IDs in brackets for the screen. Avoid headings and markdown lists."
            if voice
            else ""
        )
        + "\n"
        + json.dumps(
            {"workspace": page, "request": redact(question), "evidence": evidence},
            ensure_ascii=False,
        )
    )

    def process():
        reply = ""
        for token in ai.stream(prompt):
            reply += token
            yield {"token": token}
        reply, related = citations.normalize(reply, sources)
        meta = dict(
            related=related,
            sources=list(sources),
            tool=tool,
            page=page,
            version=v["id"] if sources and v else None,
        )
        if d.get("save") is True:
            with engine.begin() as c:
                db.insert(
                    c,
                    db.messages,
                    conversation=cid,
                    question=question,
                    answer=reply,
                    data=meta,
                )
        yield {"done": True, "answer": reply, **meta}

    return events(process(), "ai")


@app.post("/api/ai/check")
def check():
    if not g.pref.get("external"):
        abort(403)
    "".join(ai.stream("Reply briefly with OK.", refresh=True))
    return ai.status()


@app.get("/api/diagnostics")
def diagnostics():
    if (
        not g.user["email"]
        or g.user["email"] != os.getenv("ADMIN_EMAIL", "").lower()
        or not os.getenv("ADMIN_TOKEN")
        or not secrets.compare_digest(
            request.headers.get("X-Admin", ""), os.environ["ADMIN_TOKEN"]
        )
    ):
        abort(403)
    return {"api": dict(metrics), "cache": proof.stats, "ai": ai.status()}


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5000")), debug=False)
