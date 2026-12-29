import { useState } from "react";
import {
  ArrowUpRight,
  FileText,
  Target,
  Mic,
  Layers,
  Download,
  Printer,
  Activity,
  ScanLine,
} from "lucide-react";
import { useOS, Bar, Panel, Go, Tags, date, percent, Ring, save } from "./core";
function Radar({ data }) {
  const [hover, set] = useState(0);
  const point = (i, n) => [
    150 + Math.sin((i * Math.PI) / 3) * n,
    108 - Math.cos((i * Math.PI) / 3) * n,
  ];
  const labels = [
    "Structure",
    "Parsing",
    "Evidence",
    "Clarity",
    "Job fit",
    "Practice",
  ];
  return (
    <div className="radar">
      <svg viewBox="0 0 300 222" role="img" aria-label="Profile dimensions">
        {[0.2, 0.4, 0.6, 0.8].map((r) => (
          <polygon
            key={r}
            points={data.map((_, i) => point(i, r * 100).join(",")).join(" ")}
          />
        ))}
        {data.map((x, i) => (
          <line
            key={i}
            x1="150"
            y1="108"
            x2={point(i, 80)[0]}
            y2={point(i, 80)[1]}
          />
        ))}
        <polygon
          className="area"
          points={data
            .map((x, i) => point(i, 0.8 * (x || 0)).join(","))
            .join(" ")}
        />
        {data.map((x, i) => (
          <g
            key={i}
            onMouseEnter={() => set(i)}
            onClick={() => set(i)}
            tabIndex={0}
            onFocus={() => set(i)}
          >
            <circle
              r={i === hover ? 5 : 3}
              cx={point(i, 0.8 * (x || 0))[0]}
              cy={point(i, 0.8 * (x || 0))[1]}
            />
            <text
              x={point(i, 105)[0]}
              y={point(i, 98)[1] + 4}
              textAnchor="middle"
            >
              {labels[i]}
            </text>
          </g>
        ))}
      </svg>
      <code>
        {labels[hover]} · {percent(data[hover])}
      </code>
    </div>
  );
}
export function Breakdown() {
  const { v } = useOS();
  return (
    <>
      {Object.entries<any>(v.data.dimensions).map(([name, x]) => (
        <Bar
          key={name}
          label={name + " · weight " + x.weight}
          n={x.score}
          info={x.evidence}
        />
      ))}
      <small>
        Estimated ATS compatibility uses weighted text checks. Missing evidence
        earns no points. Employers use different rules. This cannot predict
        hiring.
      </small>
    </>
  );
}
export function Trend() {
  const { s, v, reload, run } = useOS();
  const versions = [...s.versions].reverse();
  return (
    <>
      <svg className="trend" viewBox="0 0 300 75">
        <polyline
          points={versions
            .map((x, i) =>
              [
                10 + (280 * i) / Math.max(1, versions.length - 1),
                68 - x.score * 0.6,
              ].join(","),
            )
            .join(" ")}
        />
        {versions.map((x, i) => (
          <circle
            key={i}
            cx={10 + (280 * i) / Math.max(1, versions.length - 1)}
            cy={68 - x.score * 0.6}
            r={x.id === v.id ? 5 : 3}
            onClick={() => run(() => reload(x.id))}
          >
            <title>
              {x.name} · {x.score}
            </title>
          </circle>
        ))}
      </svg>
      {s.versions.slice(0, 3).map((x) => (
        <button
          className="list"
          onClick={() => run(() => reload(x.id))}
          key={x.id}
        >
          {x.name}
          <code>{x.score}/100</code>
        </button>
      ))}
    </>
  );
}
export default function Overview() {
  const { s, v, job, page, issues, ask, go, startUpload } = useOS();
  if (!v)
    return (
      <>
        <Panel cls="welcome">
          <div className="eyebrow">Understand. Evolve. Outperform.</div>
          <h2>Build your career profile</h2>
          <p>
            Start with your resume. See where your skills show up in projects
            and which requirements need evidence.
          </p>
          <button className="solid" onClick={startUpload}>
            Add a resume <ArrowUpRight />
          </button>
        </Panel>
        <div className="grid">
          {[
            [3, "Save a target role"],
            [6, "Start interview practice"],
            [10, "Draft an introduction"],
            [11, "Set your career goal"],
          ].map(([p, t]) => (
            <Panel key={p} title={t}>
              <Go p={+p} />
            </Panel>
          ))}
        </div>
      </>
    );
  const m = job?.match,
    d = v.data.dimensions,
    last = s.interviews[0],
    map = s.roadmaps[0],
    skills = v.skills.map((x) => x.name);
  const events = [
    ...s.versions,
    ...s.jobs,
    ...s.interviews,
    ...s.proofs,
    ...s.journal,
    ...s.roadmaps,
  ].sort((x, y) => y.created.localeCompare(x.created));
  const counts = v.skills.reduce(
    (o, x) => ({ ...o, [x.category]: (o[x.category] || 0) + 1 }),
    {},
  );
  const report = page === 9;
  return (
    <div className={report ? "report printable" : ""}>
      <div className="between subtitle">
        <span>
          <FileText /> {v.name} · {date(v.created)}
        </span>
        <div className="row">
          {report ? (
            <>
              <button
                onClick={() =>
                  save(
                    "NEXHEM-report.json",
                    JSON.stringify(
                      { version: v, job, practice: last, roadmap: map },
                      null,
                      2,
                    ),
                  )
                }
              >
                <Download />
                Export report
              </button>
              <button onClick={() => window.print()}>
                <Printer />
                Print / PDF
              </button>
            </>
          ) : (
            <Go p={9}>View report</Go>
          )}
        </div>
      </div>
      <div className="stats">
        {[
          [ScanLine, "ATS estimate", v.score, 1, "/100"],
          [Target, "Job relevance", m?.compatibility, 3, "%"],
          [Layers, "Skill coverage", m?.coverage, 3, "%"],
          [Mic, "Interview rubric", last?.score, 6, "%"],
        ].map(([Icon, label, n, p, u]: any, i) => (
          <button className="metric" onClick={() => go(p)} key={label}>
            <span>
              <Icon />
              {label}
            </span>
            <strong>
              {n ?? "—"}
              {n != null && <small>{u}</small>}
            </strong>
            <small>
              {
                [
                  issues.length + " review items",
                  job?.name || "Add a job",
                  m ? m.matched.length + " skills matched" : "Select a target",
                  last?.name || "Start practice",
                ][i]
              }
              <ArrowUpRight />
            </small>
          </button>
        ))}
      </div>
      <div className="bento">
        <Panel
          title="Resume readiness"
          action={<Go p={1}>X-Ray</Go>}
          cls="quality"
        >
          <div className="qualitybody">
            <div>
              <Ring n={v.score} size={152} label="OUT OF 100" />
              <small>Local estimate</small>
            </div>
            <div>
              {Object.entries<any>(d).map(([k, x], i) => (
                <Bar
                  key={k}
                  label={k}
                  n={x.score}
                  tone={i % 2 ? "green" : ""}
                />
              ))}
            </div>
          </div>
          <small>
            {d.Evidence.evidence}. Open the report for weights and limitations.
          </small>
        </Panel>
        <Panel title="Profile balance" action={<Activity />}>
          <Radar
            data={[
              d.Structure.score,
              d.Parsing.score,
              d.Evidence.score,
              d.Clarity.score,
              m?.compatibility,
              last?.score,
            ]}
          />
        </Panel>
        <Panel
          title="Recommended actions"
          action={<Go p={1}>All {issues.length}</Go>}
        >
          {issues.slice(0, 2).map((x, i) => (
            <button
              key={i}
              className="list"
              onClick={() => {
                sessionStorage.find = x.text;
                go(1);
              }}
            >
              <span>
                <b>{x.title}</b>
                <small>{x.fix}</small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
          <button className="list" onClick={() => go(job ? 7 : 3)}>
            <span>
              <b>{job ? "Build a learning plan" : "Add a job description"}</b>
              <small>
                {job
                  ? m?.missing.slice(0, 4).join(", ") || "Check the next role"
                  : "Measure role-specific gaps"}
              </small>
            </span>
            <ArrowUpRight />
          </button>
          <button
            className="link"
            onClick={() => ask("Explain the strongest evidence in my resume.")}
          >
            Ask HEMIX about my strengths <ArrowUpRight />
          </button>
        </Panel>
        <Panel title="Career direction" action={<Go p={4}>Simulate</Go>}>
          <h2>{job?.name || s.profile.goal || "Choose a goal"}</h2>
          {m ? (
            <>
              <Bar
                label="Required and preferred skills"
                n={m.coverage}
                tone="green"
              />
              <p>Skills to investigate</p>
              <Tags items={m.missing} tone="warn" />
            </>
          ) : (
            <Go p={3} />
          )}
          <Bar
            label={map ? "Learning · " + map.name : "No learning plan"}
            n={
              map
                ? Math.round(
                    (100 * map.steps.filter((x) => x.done).length) /
                      map.steps.length,
                  )
                : null
            }
          />
        </Panel>
        <Panel title="Skill distribution" action={<Go p={2}>Explore DNA</Go>}>
          <div className="tags">
            {Object.entries(counts).map(([k, n]) => (
              <span key={k}>
                {k} · {String(n)}
              </span>
            ))}
          </div>
          <Tags items={skills} tone="green" />
          <p>
            {v.projects.length} project lines · {s.proofs.length} repository
            checks
          </p>
          <Go p={5}>Review project evidence</Go>
        </Panel>
        <Panel title="Score history" action={<Go p={8}>Versions</Go>}>
          <Trend />
        </Panel>
      </div>
      {report && (
        <div className="grid">
          <Panel title="Scoring method">
            <Breakdown />
          </Panel>
          <Panel title="Candidate evidence">
            <Tags items={v.data.sections} />
            <p>
              Reported experience ·{" "}
              {v.data.years.join(", ") || "No explicit years found"}
            </p>
            {v.projects.map((x) => (
              <p key={x.id}>{x.body}</p>
            ))}
            <h3>Job requirements to review</h3>
            <Tags items={m?.missing || []} />
          </Panel>
          <Panel title="Review notes">
            {issues.map((x, i) => (
              <p key={i}>
                <b>{x.title}</b> · {x.text} {x.fix}
              </p>
            ))}
          </Panel>
          <Panel title="Interview feedback">
            {last?.answers.map((x) => (
              <p key={x.id}>
                {x.question} ·{" "}
                {x.data.topics.join(", ") || "All rubric signals present"}
              </p>
            )) || <p>No completed interview.</p>}
          </Panel>
        </div>
      )}
      <Panel title="Recent activity" action={<Go p={10}>Journal</Go>}>
        <div className="heat">
          {Array.from({ length: 42 }, (_, i) => {
            const day = new Date(Date.now() - (41 - i) * 86400000)
              .toISOString()
              .slice(0, 10);
            const n = events.filter((x) => x.created.startsWith(day)).length;
            return (
              <i
                key={i}
                title={day + " · " + n + " records"}
                style={{ opacity: n ? Math.min(0.4 + n * 0.2, 1) : 0.1 }}
              />
            );
          })}
        </div>
        {events.slice(0, 4).map((x, i) => (
          <div key={i} className="between">
            <span>{x.name}</span>
            <small>{date(x.created)}</small>
          </div>
        ))}
      </Panel>
    </div>
  );
}
