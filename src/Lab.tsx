import { useState, useEffect, useRef } from "react";
import { diffWords, diffLines } from "diff";
import {
  ArrowUp,
  ArrowDown,
  Undo2,
  Redo2,
  Save,
  ScanLine,
  Upload,
} from "lucide-react";
import {
  api,
  stream,
  request,
  save,
  Panel,
  Dialog,
  FileInput,
  useOS,
  Empty,
  Go,
  Remove,
  date,
  percent,
  Tags,
} from "./core";
import { Breakdown, Trend } from "./Overview";
function Diff({ a, b }) {
  return (
    <div className="diff">
      {diffWords(a, b).map((p, i) =>
        p.added ? (
          <ins key={i}>{p.value}</ins>
        ) : p.removed ? (
          <del key={i}>{p.value}</del>
        ) : (
          <span key={i}>{p.value}</span>
        ),
      )}
    </div>
  );
}
function Ingest({ close }) {
  const { reload, run, busy } = useOS();
  const [file, setFile] = useState<File | null>(null),
    [text, setText] = useState(""),
    [name, setName] = useState(""),
    [stage, set] = useState<string[]>([]),
    [error, fail] = useState("");
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  function submit(e) {
    e.preventDefault();
    run(async () => {
      try {
        set([]);
        fail("");
        const d = new FormData();
        if (file) d.set("file", file);
        else d.set("body", text);
        d.set("name", name);
        ctrl.current = new AbortController();
        await stream(
          "analyze",
          d,
          (r) => {
            if (r.stage) set((prev) => [...prev, r.stage]);
          },
          ctrl.current.signal,
        );
        await reload(0);
        close();
      } catch (e: any) {
        fail(
          e.name === "AbortError"
            ? "Upload stopped. Check version history before retrying."
            : e.message,
        );
      }
    });
  }
  return (
    <Dialog title="Add resume" close={close}>
      <form onSubmit={submit}>
        <label>
          Version name
          <input
            maxLength={150}
            placeholder="Optional"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <FileInput file={file} setFile={setFile} />
        {!file && (
          <label>
            Or paste resume text
            <textarea
              value={text}
              required
              minLength={20}
              maxLength={50000}
              onChange={(e) => setText(e.target.value)}
              rows={6}
            />
          </label>
        )}
        {stage.length > 0 && (
          <div className={busy ? "scan" : ""} role="status">
            {stage.map((x, i) => (
              <div key={x}>
                {i + 1} · {x}
              </div>
            ))}
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        {busy ? (
          <button type="button" onClick={() => ctrl.current?.abort()}>
            Cancel
          </button>
        ) : (
          <button className="solid">
            <ScanLine />
            {error ? "Retry" : "Analyze resume"}
          </button>
        )}
        <small>
          Local processing. We store extracted text and PDF page previews.
          Scanned PDFs require server OCR.
        </small>
      </form>
    </Dialog>
  );
}
function Exports({ body, modern = true }) {
  const { run } = useOS();
  return (
    <div className="row">
      <button onClick={() => window.print()}>Print / PDF</button>
      <button
        onClick={() =>
          run(async () =>
            save(
              "resume.docx",
              await (await request("docx", { body, modern })).blob(),
            ),
          )
        }
      >
        DOCX
      </button>
      <button onClick={() => save("resume.txt", body)}>TXT</button>
    </div>
  );
}
function Paper({
  body,
  modern = true,
  issues = [],
  selected = undefined,
  onPick = undefined,
}: any) {
  const { s } = useOS();
  return (
    <div className={"paper printable " + (modern ? "modern" : "")}>
      {body.split("\n").map((line, i) => {
        const x = issues.find((t) => t.line === i);
        return (
          <div
            key={i}
            id={"line" + i}
            className={
              i === 0
                ? "name"
                : s.headings[line.trim().replace(/:$/, "").toLowerCase()]
                  ? "section"
                  : ""
            }
          >
            {x ? (
              <button
                onClick={() => onPick(x)}
                className={x.severity + (selected?.line === i ? " picked" : "")}
              >
                {line}
              </button>
            ) : (
              line || " "
            )}
          </div>
        );
      })}
    </div>
  );
}
function Xray({ edit }) {
  const { v, job } = useOS();
  const [filter, set] = useState("All"),
    [index, pick] = useState(0),
    [original, show] = useState(false);
  const all = [
    ...v.data.issues,
    ...(job?.match?.missing || []).map((s) => ({
      line: -1,
      title: "Keyword gap · " + s,
      why: "Listed in the target job but absent from extracted text.",
      fix: "Include only if you have relevant experience.",
      severity: "Review",
      confidence: "Medium",
      text:
        job.body
          .split("\n")
          .find((l) => l.toLowerCase().includes(s.toLowerCase())) || job.name,
    })),
  ];
  const items = all.filter((x) => filter === "All" || filter === x.severity);
  const issue = items[index];
  function choose(i) {
    pick(i);
    document
      .getElementById("line" + items[i]?.line)
      ?.scrollIntoView({ block: "center" });
  }
  useEffect(() => {
    const q = sessionStorage.find;
    delete sessionStorage.find;
    if (q) {
      const i = items.findIndex((x) => x.text === q);
      if (i >= 0) choose(i);
      else
        document
          .getElementById("line" + v.body.split("\n").indexOf(q))
          ?.scrollIntoView({ block: "center" });
    }
  }, []);
  return (
    <div className="split">
      <Panel
        title={original ? "PDF original" : "Extracted original"}
        action={<code>{v.name}</code>}
      >
        {v.data.pages > 0 && (
          <button onClick={() => show(!original)}>
            {original ? "View text highlights" : "View original PDF"}
          </button>
        )}
        <div className="scroll">
          {original ? (
            Array.from({ length: v.data.pages }, (_, i) => (
              <img
                width="100%"
                loading="lazy"
                key={i}
                alt={"Resume page " + (i + 1)}
                src={"/api/version/" + v.id + "/preview/" + (i + 1)}
              />
            ))
          ) : (
            <Paper
              body={v.body}
              issues={items}
              selected={issue}
              onPick={(x) => pick(items.indexOf(x))}
            />
          )}
        </div>
      </Panel>
      <div>
        <Panel
          title="Resume X-Ray"
          action={
            <select
              aria-label="Severity"
              value={filter}
              onChange={(e) => {
                set(e.target.value);
                pick(0);
              }}
            >
              {["All", "High", "Review", "Strength"].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          }
        >
          {issue ? (
            <>
              <div className="between">
                <button disabled={!index} onClick={() => choose(index - 1)}>
                  Previous
                </button>
                <code>
                  {index + 1} / {items.length}
                </code>
                <button
                  disabled={index === items.length - 1}
                  onClick={() => choose(index + 1)}
                >
                  Next
                </button>
              </div>
              <div className="inset">
                <small>
                  {issue.severity} · {issue.confidence} confidence{" "}
                  {issue.line >= 0 ? " · L" + (issue.line + 1) : ""}
                </small>
                <h3>{issue.title}</h3>
                {issue.text && <blockquote>{issue.text}</blockquote>}
                <p>{issue.why}</p>
                <b>{issue.fix}</b>
                {job && <p>Target · {job.name}</p>}
              </div>
              <button className="solid" onClick={() => edit(issue.line)}>
                Edit resume
              </button>
            </>
          ) : (
            <p>No flags in this category.</p>
          )}
        </Panel>
        <Panel title={"ATS estimate · " + v.score + "/100"}>
          <Breakdown />
        </Panel>
      </div>
    </div>
  );
}
function Editor({ initial }) {
  const { v, s, job, run, busy, reload, notify } = useOS();
  const [stack, update] = useState([s.draft ?? v.body]),
    [pos, move] = useState(0),
    [line, pick] = useState(Math.max(0, initial)),
    [name, setName] = useState(""),
    [modern, style] = useState(true),
    [status, setStatus] = useState(""),
    [proposal, suggest] = useState("");
  const text = stack[pos],
    lines = text.split("\n"),
    current = lines[line] || "";
  const pending = useRef(Promise.resolve()),
    timer = useRef<number>(0),
    ref = useRef<HTMLTextAreaElement>(null);
  const dirty = useRef<string | null>(null);
  function flush() {
    const body = dirty.current;
    if (body === null) return;
    dirty.current = null;
    pending.current = pending.current
      .then(() =>
        api(
          "draft",
          { body, version: v.id },
          { keepalive: body.length < 12000 },
        ),
      )
      .then(() => {
        setStatus("Draft saved");
      })
      .catch(() => setStatus("Autosave failed. Save a snapshot."));
  }
  function persist(body) {
    s.draft = dirty.current = body;
    setStatus("Saving…");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 450);
  }
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      clearTimeout(timer.current);
      flush();
    };
  }, []);
  useEffect(() => {
    if (initial >= 0) {
      const start = lines.slice(0, line).join("\n").length + (line ? 1 : 0);
      ref.current?.focus();
      ref.current?.setSelectionRange(start, start + current.length);
    }
  }, []);
  function change(body) {
    const list = [...stack.slice(0, pos + 1), body].slice(-80);
    update(list);
    move(list.length - 1);
    persist(body);
    suggest("");
  }
  function undo(p) {
    move(p);
    persist(stack[p]);
    suggest("");
  }
  const heads = lines
    .map((l, i) =>
      s.headings[l.trim().replace(/:$/, "").toLowerCase()] ? i : -1,
    )
    .filter((i) => i >= 0);
  function reorder(i) {
    const a = heads[i],
      b = heads[i + 1],
      c = heads[i + 2] ?? lines.length;
    change(
      [
        ...lines.slice(0, a),
        ...lines.slice(b, c),
        ...lines.slice(a, b),
        ...lines.slice(c),
      ].join("\n"),
    );
  }
  function rewrite() {
    run(async () => {
      suggest("");
      const r = await api("ai/rewrite", { line: current, role: job?.name });
      const editor = ref.current;
      if (
        editor &&
        editor.value === text &&
        editor.value.slice(0, editor.selectionStart).split("\n").length - 1 ===
          line
      )
        suggest(r.revision);
      else notify("The selected line changed. Request a new suggestion.");
    });
  }
  return (
    <>
      <div className="between">
        <div className="row">
          <button
            disabled={!pos}
            aria-label="Undo"
            onClick={() => undo(pos - 1)}
          >
            <Undo2 />
          </button>
          <button
            disabled={pos >= stack.length - 1}
            aria-label="Redo"
            onClick={() => undo(pos + 1)}
          >
            <Redo2 />
          </button>
          <small>{status}</small>
        </div>
        <div className="row">
          <input
            aria-label="Version name"
            placeholder="Version name"
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            disabled={busy}
            className="solid"
            onClick={() =>
              run(async () => {
                clearTimeout(timer.current);
                await pending.current;
                const d = new FormData();
                d.set("name", name || "Revision " + (s.versions.length + 1));
                d.set("body", text);
                await stream("analyze", d, () => {});
                await reload(0);
                notify("Version saved");
              })
            }
          >
            <Save />
            Save snapshot
          </button>
        </div>
      </div>
      <div className="grid">
        <Panel title="Draft" action={<small>Select a line to revise</small>}>
          <textarea
            aria-label="Resume draft"
            ref={ref}
            className="editor"
            value={text}
            maxLength={50000}
            onChange={(e) => change(e.target.value)}
            onSelect={(e) => {
              const t = e.currentTarget;
              const i =
                t.value.slice(0, t.selectionStart).split("\n").length - 1;
              if (i !== line) {
                pick(i);
                suggest("");
              }
            }}
          />
          <div className="between">
            <code>Line {line + 1}</code>
            <button
              onClick={() =>
                s.preferences.external
                  ? rewrite()
                  : notify("Enable external AI in Settings.")
              }
              disabled={busy || !current.trim()}
            >
              Suggest rewrite
            </button>
          </div>
          {proposal && (
            <>
              <Diff a={current} b={proposal} />
              <textarea
                aria-label="Suggested change"
                value={proposal}
                onChange={(e) => suggest(e.target.value)}
              />
              <small>AI draft · Check every claim before accepting.</small>
              <div className="row">
                <button
                  onClick={() => {
                    lines[line] = proposal;
                    change(lines.join("\n"));
                  }}
                >
                  Accept
                </button>
                <button onClick={() => suggest("")}>Reject</button>
              </div>
            </>
          )}
          {job && (
            <>
              <p>Target gaps · {job.name}</p>
              <Tags items={job.match?.missing} tone="warn" />
            </>
          )}
          {heads.map((n, i) => (
            <div className="between" key={n}>
              {lines[n]}
              <div>
                <button
                  disabled={i === 0}
                  aria-label={"Move up " + lines[n]}
                  onClick={() => reorder(i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  disabled={i === heads.length - 1}
                  aria-label={"Move down " + lines[n]}
                  onClick={() => reorder(i)}
                >
                  <ArrowDown />
                </button>
              </div>
            </div>
          ))}
        </Panel>
        <Panel
          title="Live preview"
          action={
            <select
              aria-label="Template"
              value={modern ? "Modern" : "Classic"}
              onChange={(e) => style(e.target.value === "Modern")}
            >
              <option>Modern</option>
              <option>Classic</option>
            </select>
          }
        >
          <Paper body={text} modern={modern} />
          <Exports body={text} modern={modern} />
        </Panel>
      </div>
    </>
  );
}
function History() {
  const { s, v, job, reload, run, notify } = useOS();
  const [other, set] = useState<any>(null);
  async function compare(n) {
    const x = await api("version/" + n);
    const j =
      job &&
      (await api("state?version=" + n)).jobs.find((t) => t.id === job.id);
    set({ ...x, match: j?.match });
  }
  useEffect(() => {
    if (s.versions.length > 1)
      run(() => compare(s.versions.find((x) => x.id !== v.id).id));
  }, [s.versions.length]);
  const changes = other ? diffLines(other.body, v.body) : [];
  return (
    <>
      <div className="grid">
        <Panel title="Version timeline">
          <Trend />
          {s.versions.map((x) => (
            <div className="between" key={x.id}>
              <button onClick={() => run(() => reload(x.id))}>
                {x.name} · {date(x.created)}
              </button>
              <Remove kind="versions" id={x.id} label="Delete version" />
            </div>
          ))}
        </Panel>
        <Panel title="Selected snapshot">
          <h2>{v.name}</h2>
          <p>
            {v.score}/100 · {date(v.created)}
          </p>
          <Exports body={v.body} />
          <button
            className="solid"
            onClick={() => {
              if (confirm("Restore this text as a new version?"))
                run(async () => {
                  const d = new FormData();
                  d.set("name", ("Restored · " + v.name).slice(0, 150));
                  d.set("body", v.body);
                  await stream("analyze", d, () => {});
                  await reload(0);
                  notify("Version restored");
                });
            }}
          >
            Restore version
          </button>
          <Go p={1}>Edit and save a snapshot</Go>
        </Panel>
      </div>
      {other && (
        <Panel
          title="Compare with"
          action={
            <select
              aria-label="Comparison"
              value={other.id}
              onChange={(e) => run(() => compare(e.target.value))}
            >
              {s.versions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          }
        >
          <div className="grid">
            {[other, { ...v, match: job?.match }].map((x, i) => (
              <div key={i}>
                <b>
                  {x.name} · {x.score}/100
                </b>
                <p>
                  {job?.name || "Job fit"} · {percent(x.match?.compatibility)}
                </p>
                <pre>{x.body}</pre>
              </div>
            ))}
          </div>
          <p>
            {changes.filter((x) => x.added).reduce((n, x) => n + x.count, 0)}{" "}
            lines added ·{" "}
            {changes.filter((x) => x.removed).reduce((n, x) => n + x.count, 0)}{" "}
            removed
          </p>
          <Diff a={other.body} b={v.body} />
        </Panel>
      )}
      <div className="printonly">
        <Paper body={v.body} />
      </div>
    </>
  );
}
export default function Lab() {
  const { v, page, upload, setUpload } = useOS();
  const [mode, change] = useState(-2);
  return (
    <>
      {page === 1 && (
        <div className="between">
          <div className="row">
            {v && (
              <>
                <button
                  className={mode === -2 ? "active" : ""}
                  onClick={() => change(-2)}
                >
                  X-Ray
                </button>
                <button
                  className={mode !== -2 ? "active" : ""}
                  onClick={() => change(-1)}
                >
                  Editor
                </button>
                <Go p={8}>History</Go>
              </>
            )}
          </div>
          <button onClick={() => setUpload(true)}>
            <Upload />
            Add resume
          </button>
        </div>
      )}
      {!v ? (
        <Empty>
          <button className="solid" onClick={() => setUpload(true)}>
            Upload or paste text
          </button>
        </Empty>
      ) : page === 8 ? (
        <History />
      ) : mode === -2 ? (
        <Xray edit={change} />
      ) : (
        <Editor initial={mode} />
      )}
      {upload && page === 1 && <Ingest close={() => setUpload(false)} />}
    </>
  );
}
