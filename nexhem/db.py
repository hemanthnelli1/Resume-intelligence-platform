"""Schema revision 1. Child rows inherit ownership through their parent FK."""

import os
from datetime import datetime, timezone
from sqlalchemy import (
    Column as C,
    Integer,
    String,
    Text,
    JSON,
    LargeBinary,
    Table,
    MetaData,
    ForeignKey,
    create_engine,
    event,
    UniqueConstraint,
    select,
)
from sqlalchemy.engine import Engine

schema = MetaData()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def fk(name, table, nullable=False):
    return C(
        name,
        Integer,
        ForeignKey(table + ".id", ondelete="CASCADE"),
        nullable=nullable,
        index=True,
    )


def table(name, *fields):
    return Table(
        name,
        schema,
        C("id", Integer, primary_key=True),
        C("created", String, default=now, nullable=False),
        *fields,
    )


def owned(name, *fields):
    return table(name, fk("owner", "users"), *fields)


def data():
    return C("data", JSON, nullable=False)


def name():
    return C("name", String(180), nullable=False)


users = table(
    "users",
    C("email", String(254), unique=True),
    C("password", String),
    C("session_key", String, unique=True),
)
profiles = owned("profiles", name(), C("goal", String), UniqueConstraint("owner"))
preferences = owned("preferences", data(), UniqueConstraint("owner"))
documents = owned("documents", name(), C("draft", Text), UniqueConstraint("owner"))
versions = table(
    "versions",
    fk("document", "documents"),
    name(),
    C("body", Text),
    C("score", Integer),
    data(),
)


def versioned(label, *fields):
    return table(label, fk("version", "versions"), *fields)


sections = versioned("sections", name(), C("body", Text))
drafts = versioned("drafts", C("body", Text), UniqueConstraint("version"))
previews = versioned(
    "page_previews",
    C("page", Integer),
    C("body", LargeBinary),
    UniqueConstraint("version", "page"),
)
skills = versioned("skills", name(), C("category", String))
projects = versioned("projects", name(), C("body", Text))
evidence = versioned(
    "evidence", C("source", String), C("body", Text), C("embedding", JSON)
)
nodes = versioned(
    "graph_nodes",
    C("key", String),
    name(),
    C("kind", String),
    data(),
    UniqueConstraint("version", "key"),
)
edges = versioned(
    "graph_relationships",
    C("source", String),
    C("target", String),
    C("relation", String),
)
jobs = owned("jobs", name(), C("body", Text))
matches = versioned(
    "matches", fk("job", "jobs"), data(), UniqueConstraint("version", "job")
)
proofs = owned("proofs", name(), data())
interviews = owned(
    "interviews",
    name(),
    C("difficulty", String),
    C("score", Integer),
    C("seconds", Integer),
)
answers = table(
    "answers",
    fk("interview", "interviews"),
    C("question", Text),
    C("answer", Text),
    data(),
)
conversations = owned("conversations", UniqueConstraint("owner"))
messages = table(
    "messages",
    fk("conversation", "conversations"),
    C("question", Text),
    C("answer", Text),
    data(),
)
roadmaps = owned("roadmaps", name(), UniqueConstraint("owner", "name"))
milestones = table(
    "milestones",
    fk("roadmap", "roadmaps"),
    name(),
    C("proof", Text),
    C("done", Integer),
    UniqueConstraint("roadmap", "name"),
)
applications = owned("applications", name(), C("stage", String), C("notes", Text))
journal = owned("journal", name(), C("body", Text))


@event.listens_for(Engine, "connect")
def sqlite_fk(dbapi_connection, record):
    if type(dbapi_connection).__module__ == "sqlite3":
        dbapi_connection.execute("PRAGMA foreign_keys=ON")
        dbapi_connection.execute("PRAGMA busy_timeout=8000")


def migrate(url=None):
    url = url or os.getenv("DATABASE_URL", "sqlite:///nexhem.db")
    engine = create_engine(
        url.replace("postgres://", "postgresql+psycopg://").replace(
            "postgresql://", "postgresql+psycopg://"
        ),
        pool_pre_ping=True,
    )
    schema.create_all(engine)
    return engine


def insert(c, t, **fields):
    return c.execute(t.insert().values(**fields)).inserted_primary_key[0]


def rows(c, t, *conditions):
    return [
        dict(r)
        for r in c.execute(
            select(t).where(*conditions).order_by(t.c.id.desc())
        ).mappings()
    ]


def one(c, t, *conditions):
    r = c.execute(select(t).where(*conditions).limit(1)).mappings().first()
    if not r:
        raise LookupError()
    return dict(r)
