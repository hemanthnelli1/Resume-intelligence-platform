import { useState } from "react";
import { GitFork, ArrowRight, Check, RefreshCw } from "lucide-react";
import {
  api,
  Panel,
  Tags,
  Bar,
  FileInput,
  Empty,
  Remove,
  Go,
  percent,
  useOS,
} from "./core";
import { Alignment } from "./Results";
function Evidence({ skills }) {
  const { v } = useOS();
  const lines = new Set<number>();
  v.graph_nodes
    .filter((x) => skills.includes(x.key))
    .forEach((x) => x.data.forEach((i) => lines.add(i)));
  return (
    <>
      {Array.from(lines)
        .slice(0, 12)
        .map((i) => (
          <blockquote key={i}>
            L{i + 1} · {v.body.split("\n")[i]}
          </blockquote>
        ))}
    </>
  );
}
function Jobs() {
  const { s, v, job, reload, run, busy, ask } = useOS();
  const [file, set] = useState<File | null>(null),
    [name, title] = useState(""),
    [body, edit] = useState("");
  const m = job?.match;
  return (
    <>
      {m && <Alignment />}
      <div className="grid">
        <Panel title="Add opportunity">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const d = new FormData();
                d.set("name", name);
                d.set("body", body);
                if (file) d.set("file", file);
                await api("jobs", d);
                title("");
                edit("");
                set(null);
                await reload();
              });
            }}
          >
            <input
              aria-label="Role title"
              placeholder="Role and company"
              required
              maxLength={140}
              value={name}
              onChange={(e) => title(e.target.value)}
            />
            {!file && (
              <textarea
                aria-label="Job description"
                rows={5}
                required
                minLength={20}
                placeholder="Paste job description or choose a file"
                value={body}
                onChange={(e) => edit(e.target.value)}
              />
            )}
            <FileInput file={file} setFile={set} />
            <button disabled={busy} className="solid">
              Save and compare
            </button>
          </form>
        </Panel>
        <Panel
          title="Saved opportunities"
          action={<code>{s.jobs.length}</code>}
        >
          {s.jobs.map((j) => (
            <div className="between" key={j.id}>
              <button
                className={"list grow " + (job?.id === j.id ? "active" : "")}
                onClick={() =>
                  run(async () => {
                    await api("profile", { job: j.id });
                    await reload();
                  })
                }
              >
                {j.name}
                <code>{percent(j.match?.compatibility)}</code>
              </button>
              <Remove kind="jobs" id={j.id} label="Remove job" />
            </div>
          ))}
          {!s.jobs.length && (
            <p>
              Save a job to compare skill requirements. Select a saved
              opportunity to use it throughout the workspace.
            </p>
          )}
          {job && (
            <button
              onClick={() =>
                run(async () => {
                  await api("profile", { job: null });
                  await reload();
                })
              }
            >
              Clear target
            </button>
          )}
          {!v && <Go p={1}>Analyze a resume for matching</Go>}
          {m && (
            <>
              <Bar label="Weighted skill relevance" n={m.compatibility} />
              <Bar label="Keyword coverage" n={m.keyword} />
              <Bar label={m.method} n={m.similarity} tone="green" />
              <Bar label="Explicit years ratio" n={m.experience} />
              <small>
                Required skills count twice, preferred skills once. Text
                similarity and stated years are separate signals. A dash means
                insufficient data.
              </small>
            </>
          )}
        </Panel>
      </div>
      {job && (
        <div className="grid">
          <Panel title={v?.name || "Resume"}>
            <pre>{v?.body || "No resume selected."}</pre>
          </Panel>
          <Panel title={job.name}>
            <pre>{job.body}</pre>
          </Panel>
        </div>
      )}
      {m && (
        <div className="grid">
          <Panel title="Requirement decoder">
            <b>Required or unspecified</b>
            <Tags items={m.required} />
            <b>Preferred</b>
            <Tags items={m.preferred} />
            {Object.entries<string[]>(m.fields).map(([key, lines]) => (
              <div key={key}>
                <h3>{key}</h3>
                {lines.length ? (
                  lines.map((t, i) => <p key={i}>{t}</p>)
                ) : (
                  <small>No explicit match</small>
                )}
              </div>
            ))}
          </Panel>
          <Panel title="Resume evidence">
            <Tags items={m.matched} tone="green" />
            <Evidence skills={m.matched} />
            <h3>Not found in resume</h3>
            <Tags items={m.missing} tone="warn" />
            {Object.entries<string[]>(m.partial).map(([k, x]) => (
              <p key={k}>
                {k} · Related foundations only — {x.join(", ")}
              </p>
            ))}
            <h3>Other keywords to review</h3>
            <Tags items={m.gaps} />
            <p>
              {m.matched.length
                ? "Lead with your evidence for " +
                  m.matched.slice(0, 3).join(", ") +
                  "."
                : "Check the role requirements against your actual work."}{" "}
              {m.missing.length
                ? "Prepare to discuss " + m.missing.slice(0, 3).join(", ") + "."
                : ""}{" "}
              Add only supported claims.
            </p>
            <div className="row">
              <Go p={6}>Practice</Go>
              <Go p={7}>Plan learning</Go>
              <button
                onClick={() =>
                  ask(
                    "Compare my saved opportunities and explain the evidence.",
                  )
                }
              >
                Compare with HEM AI
              </button>
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
function Multiverse() {
  const { s, v, job, run, busy, selectedRole } = useOS();
  const [role, select] = useState(
      selectedRole || v?.recommendations?.[0]?.role || "Backend Engineer",
    ),
    [custom, name] = useState(""),
    [body, text] = useState(""),
    [extra, edit] = useState(""),
    [results, set] = useState<any[]>([]);
  const roles = Object.keys(s.roles);
  if (!v) return <Empty />;
  return (
    <>
      <Panel
        title="Compare career paths"
        action={<small>Hypothetical · no profile changes</small>}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const title = role === "Custom" ? custom : role;
              const r = await api("scenario", {
                role: title,
                version: v.id,
                extra,
                body: role === "Custom" ? body : "",
              });
              set(
                [
                  { ...r, title, extraText: extra },
                  ...results.filter((x) => x.title !== title),
                ].slice(0, 8),
              );
            });
          }}
        >
          <label>
            Choose a role or add your own job description
            <select
              aria-label="Role to explore"
              value={role}
              onChange={(e) => select(e.target.value)}
            >
              {[...roles, "Custom"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          {role === "Custom" ? (
            <>
              <input
                required
                placeholder="Custom role"
                aria-label="Custom role"
                value={custom}
                onChange={(e) => name(e.target.value)}
              />
              <textarea
                required
                aria-label="Role requirements"
                placeholder="Job description and skills"
                value={body}
                onChange={(e) => text(e.target.value)}
              />
              {job && (
                <button
                  type="button"
                  onClick={() => {
                    name(job.name);
                    text(job.body);
                  }}
                >
                  Use {job.name}
                </button>
              )}
            </>
          ) : (
            <p>Example skill profile · {s.roles[role]}</p>
          )}
          <label>
            Skills you plan to learn (optional)
            <input
              value={extra}
              maxLength={1000}
              placeholder="e.g. Built a Redis service and completed AWS training"
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button className="solid" disabled={busy}>
            Run simulation <ArrowRight />
          </button>
          <small>
            See which skills you already mention and how learning new ones could
            change your match. This won’t edit your resume.
          </small>
        </form>
      </Panel>
      <div className="grid">
        {results.map((r) => (
          <Panel
            key={r.title}
            title={r.title}
            action={
              <code>
                {percent(r.base.compatibility)} →{" "}
                {percent(r.whatif.compatibility)}
              </code>
            }
          >
            <Bar label="Current coverage" n={r.base.coverage} />
            <Bar label="What-if coverage" tone="green" n={r.whatif.coverage} />
            <b>Transferable skills</b>
            <Tags items={r.base.matched} tone="green" />
            <Evidence skills={r.base.matched} />
            <b>Hypothetical additions</b>
            <Tags items={r.extra} />
            <b>Remaining priorities</b>
            <Tags items={r.whatif.missing} tone="warn" />
            <Go p={7}>Build a plan</Go>
          </Panel>
        ))}
      </div>
    </>
  );
}
function Proof() {
  const { s, v, run, busy, reload } = useOS();
  const [repo, set] = useState(""),
    [claim, edit] = useState(v?.projects[0]?.body || "");
  return (
    <>
      <Panel title="Check public evidence">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("proof", { repo, claim });
              await reload();
            });
          }}
        >
          <label>
            GitHub repository
            <input
              placeholder="owner/repository"
              required
              value={repo}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {v?.projects.length > 0 && (
            <select
              aria-label="Resume project"
              onChange={(e) => edit(e.target.value)}
            >
              {v.projects.map((x) => (
                <option key={x.id}>{x.body}</option>
              ))}
            </select>
          )}
          <label>
            Project claim
            <textarea
              required
              value={claim}
              maxLength={3000}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button disabled={busy} className="solid">
            <GitFork />
            {busy ? "Inspecting…" : "Inspect repository"}
          </button>
          <small>
            Only the repository path goes to GitHub. Public files can support
            technology use. Authorship and impact remain unverified.
          </small>
        </form>
      </Panel>
      {s.proofs.map(({ id, data: d }) => (
        <Panel
          key={id}
          title={d.repo}
          action={<Remove kind="proofs" id={id} />}
        >
          <p>{d.description}</p>
          <blockquote>{d.claim}</blockquote>
          <div className="grid">
            <div>
              <h3>Claim evidence</h3>
              {Object.keys(d.verdicts).length === 0 && (
                <p>Insufficient information · no recognized skills.</p>
              )}
              {Object.entries<string>(d.verdicts).map(([k, x]) => (
                <div className="between" key={k}>
                  <b>{k}</b>
                  <small>{x}</small>
                </div>
              ))}
              <p>Language and file signals</p>
              <Tags items={d.code} tone="green" />
              <p>README mentions</p>
              <Tags items={d.docs} />
            </div>
            <div>
              <h3>Repository structure</h3>
              {d.structure.length ? (
                <div className="tree">
                  <b>{d.repo}</b>
                  {d.structure.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </div>
              ) : (
                <p>No tree available</p>
              )}
            </div>
          </div>
          <details>
            <summary>
              Inspection details · {d.activity.length} recent commits sampled
            </summary>
            <p>{d.activity.map((x) => x.slice(0, 10)).join(" · ")}</p>
            {Object.entries<string[]>(d.signals).map(([k, x]) => (
              <p key={k}>
                {k} · {x.join(", ") || "No signal"}
              </p>
            ))}
            {d.truncated && <p>Partial repository tree</p>}
          </details>
        </Panel>
      ))}
    </>
  );
}
const resources: Record<string, string> = {
  Python: "https://docs.python.org/3/tutorial/",
  Docker: "https://docs.docker.com/get-started/",
  Kubernetes: "https://kubernetes.io/docs/tutorials/",
  React: "https://react.dev/learn",
  PostgreSQL: "https://www.postgresql.org/docs/current/tutorial.html",
  JavaScript: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
  Redis: "https://redis.io/docs/latest/develop/get-started/",
  AWS: "https://aws.amazon.com/getting-started/",
};
function Learning() {
  const { s, v, job, reload, run, busy } = useOS();
  const [goal, set] = useState(
      job?.name || s.profile.goal || "Backend Engineer",
    ),
    [extra, edit] = useState("");
  const [selected, pick] = useState(0);
  const plan = s.roadmaps.find((x) => x.id === selected) || s.roadmaps[0];
  async function generate() {
    const j = s.jobs.find((j) => j.name === goal);
    const r = await api("scenario", {
      version: v.id,
      role: goal,
      body: extra || j?.body || "",
    });
    const steps = new Set<string>();
    function add(k) {
      if (steps.has(k) || v.skills.some((x) => x.name === k)) return;
      (s.prereqs[k] || []).forEach(add);
      steps.add(k);
    }
    r.base.missing.forEach(add);
    if (!steps.size)
      throw Error("No recognized gaps. Describe additional target skills.");
    await api("records/roadmap", { name: goal, steps: [...steps] });
    pick(0);
    await reload();
  }
  if (!v) return <Empty />;
  return (
    <>
      <Panel title="Learning goal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(generate);
          }}
        >
          <input
            list="goals"
            aria-label="Learning goal"
            value={goal}
            required
            onChange={(e) => set(e.target.value)}
          />
          <datalist id="goals">
            {[...Object.keys(s.roles), ...s.jobs.map((j) => j.name)].map(
              (x, i) => (
                <option key={i}>{x}</option>
              ),
            )}
          </datalist>
          <input
            aria-label="Custom requirements"
            placeholder="Custom goal? Enter target skills"
            value={extra}
            onChange={(e) => edit(e.target.value)}
          />
          <button className="solid" disabled={busy}>
            <RefreshCw />
            {s.roadmaps.some((x) => x.name === goal)
              ? "Regenerate roadmap"
              : "Generate roadmap"}
          </button>
          <small>
            Regeneration keeps progress for matching milestones. Learning is
            self-reported. Update your resume with evidence to change
            compatibility.
          </small>
        </form>
      </Panel>
      {plan && (
        <Panel
          title={plan.name}
          action={
            <Remove kind="roadmaps" id={plan.id} label="Remove roadmap" />
          }
        >
          <div className="row">
            {s.roadmaps.map((x) => (
              <button
                key={x.id}
                onClick={() => pick(x.id)}
                className={plan === x ? "active" : ""}
              >
                {x.name}
              </button>
            ))}
          </div>
          <Bar
            label="Completed"
            n={Math.round(
              (100 * plan.steps.filter((x) => x.done).length) /
                plan.steps.length,
            )}
            tone="green"
          />
          <div className="milestones">
            {plan.steps.map((x, i) => (
              <details key={x.id}>
                <summary>
                  {x.done ? "✓ " : ""}
                  {i + 1} · {x.name}{" "}
                  <small>
                    {i < 2 ? "High priority" : "Next"} · roughly{" "}
                    {s.prereqs[x.name] ? "6–12" : "3–8"} hours of practice
                  </small>
                </summary>
                <p>
                  Foundations ·{" "}
                  {s.prereqs[x.name]?.join(", ") || "Explore the fundamentals"}
                </p>
                {resources[x.name] && (
                  <a
                    className="link"
                    href={resources[x.name]}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Official {x.name} guide ↗
                  </a>
                )}
                <p>
                  Explain a use case and a limitation of {x.name}. Build a small{" "}
                  {plan.name} demo using {x.name}
                  {i ? " with " + plan.steps[i - 1].name : ""}. Document a test
                  and what failed.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    run(async () => {
                      await api("records/milestone", {
                        id: x.id,
                        done: d.has("done"),
                        proof: d.get("proof"),
                      });
                      await reload();
                    });
                  }}
                >
                  <label>
                    <input
                      type="checkbox"
                      defaultChecked={!!x.done}
                      name="done"
                    />{" "}
                    Learned
                  </label>
                  <input
                    aria-label="Supporting evidence"
                    name="proof"
                    placeholder="Link or project notes"
                    defaultValue={x.proof}
                  />
                  <button>
                    <Check />
                    Save progress
                  </button>
                </form>
              </details>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
export default function Career() {
  const { page } = useOS();
  return page === 3 ? (
    <Jobs />
  ) : page === 4 ? (
    <Multiverse />
  ) : page === 5 ? (
    <Proof />
  ) : (
    <Learning />
  );
}
